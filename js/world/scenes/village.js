/*
 * Background 4 - a lively village at golden hour, drawn as a cutaway so you
 * can see inside the buildings (bakery + bedroom, smithy + wizard's study)
 * with the market street in between.
 */
(function (NT) {
  'use strict';

  const { Color, PixelBuffer, Props, Critters, Palettes: P, Utils, Lighting } = NT;
  const C = (h) => Color.toInt(h);
  const { rand, pick, chance, noise1, clamp } = Utils;

  const FLOOR = 300;        // ground floor (interiors + street level)
  const UPPER = 212;        // upper floor
  const LANE_A = 322;       // street lanes (feet y)
  const LANE_B = 338;
  const LEFT = { x0: 0, x1: 214 };
  const RIGHT = { x0: 426, x1: 640 };
  const STALL = { x: 222, w: 92 };
  const WELL = { x: 360 };

  const CHATTER = [
    'have you heard about the blackrift?',
    'the what?',
    'apples! two for three!',
    'i\'m saving up for a personality.',
    'the guard\'s name is gary.',
    'is this the main menu?',
    'i heard there\'s a guy under the menu.',
    'nice weather for a menu.',
    'my cat is the mayor.',
  ];

  class VillageScene extends NT.BackgroundScene {
    constructor(game, meta) {
      super(game, Object.assign({ label: 'the village', seed: 3131 }, meta));
      this.ground = { kind: 'cobble' };
      this.stringBulbs = [];
      this.poof = 0;
    }

    // --- static art --------------------------------------------------------------------------

    build() {
      const buf = new PixelBuffer(this.w, this.h);
      this.paintSky(buf);
      this.paintDistance(buf);
      this.paintStreet(buf);
      this.paintBuilding(buf, LEFT, { plaster: '#e6d2ac', upperWall: '#9cc0b0', lowerWall: '#e6d2ac', roof: '#a8483a' });
      this.paintBuilding(buf, RIGHT, { plaster: '#d8ccb4', upperWall: '#4a3a6a', lowerWall: '#7a7480', roof: '#5a4a6a', stone: true });
      this.paintBakery(buf);
      this.paintBedroom(buf);
      this.paintSmithy(buf);
      this.paintStudy(buf);
      this.paintStall(buf);
      this.paintWell(buf);
      this.bg = buf.toCanvas();
      const ctx = this.bg.getContext('2d');
      ctx.drawImage(Props.signBoard('bread', { base: '#c48a3a', ink: '#3d2418' }), 168, 226);
      ctx.drawImage(Props.signBoard('smithy', { base: '#6a6070', ink: '#f4ecd8' }), 434, 226);
      const notice = Props.signBoard('notices', { base: '#8a5a36', padY: 2 });
      ctx.drawImage(notice, 392, 240);
      this.paintNotes(ctx, 392, 254);
      this.flames = Props.candleFlames();
      this.lantern = Props.lantern('#2c2430', '#f6c867');
      this.light = new Lighting.LightLayer(this.w, this.h);
      this.glow = {
        lamp: Lighting.glow(70, '#ffb860', 5),
        bulb: Lighting.glow(20, '#ffd890', 3),
        oven: Lighting.glow(70, '#ff8a3a', 5),
        forge: Lighting.glow(80, '#ff6a2a', 5),
        cauldron: Lighting.glow(44, '#7af08a', 4),
        candle: Lighting.glow(30, '#ffc070', 4),
        window: Lighting.glow(40, '#ffc880', 4),
        sun: Lighting.glow(110, '#ffb070', 5),
        bloom: Lighting.glow(12, '#ff9a3a', 3),
      };
      // string lights between the two buildings
      for (let i = 0; i <= 16; i++) {
        const t = i / 16;
        const x = LEFT.x1 + 4 + t * (RIGHT.x0 - LEFT.x1 - 8);
        const y = 150 + Math.sin(t * Math.PI) * 26;
        this.stringBulbs.push({ x: Math.round(x), y: Math.round(y) + 2, c: ['#ffd25a', '#ff8a4a', '#ff5a6a', '#8ae07a', '#7ab8ff'][i % 5], p: Math.random() * 10 });
      }
    }

    paintSky(buf) {
      buf.gradientV(0, 0, this.w, 224, ['#2c2c5c', '#5a3e78', '#a8587a', '#e88a6a', '#f6c27a', '#ffe2a0'].map(C), [0, 0.2, 0.41, 0.62, 0.8, 1]);
      // the low sun and a few lit clouds
      buf.ellipse(320, 196, 22, 22, C('#ffe8b0'));
      buf.ellipse(320, 196, 18, 18, C('#fff6d8'));
      for (const [cx, cy, w] of [[60, 60, 70], [520, 44, 90], [300, 90, 60], [600, 110, 40]]) {
        buf.rect(cx, cy, w, 3, C('#f0a080'));
        buf.rect(cx + 6, cy - 2, w - 18, 2, C('#ffc8a0'));
        buf.rect(cx + 10, cy + 3, w - 24, 1, C('#c8707a'));
      }
      for (let i = 0; i < 26; i++) buf.set((i * 97) % this.w, (i * 37) % 60, C(i % 3 ? '#e8e0ff' : '#b8b0e0'));
    }

    paintDistance(buf) {
      // far hill with a castle, then a row of rooftops
      buf.poly([[200, 210], [260, 168], [330, 160], [400, 170], [450, 210]], C('#7a5a8a'));
      const castle = C('#5e4a78');
      buf.rect(300, 132, 40, 32, castle);
      buf.rect(294, 120, 10, 44, castle);
      buf.rect(336, 116, 10, 48, castle);
      for (let x = 300; x < 340; x += 6) buf.rect(x, 128, 3, 4, castle);
      buf.poly([[292, 120], [299, 106], [306, 120]], C('#6e4a6e'));
      buf.poly([[334, 116], [341, 100], [348, 116]], C('#6e4a6e'));
      buf.rect(318, 144, 4, 6, C('#ffd890'));
      // background houses (lit windows)
      const houses = [[214, 214, 62, 70, '#8a5a5a'], [272, 226, 52, 60, '#6a5a7a'], [318, 216, 58, 66, '#7a6050'], [370, 230, 56, 54, '#5e5a74']];
      for (const [x, y, w, h, roof] of houses) {
        buf.rect(x, y, w, FLOOR - y, C('#a88a74'));
        buf.dither(x, y, w, FLOOR - y, C('#8a7064'), 0.4, true);
        buf.poly([[x - 4, y + 1], [x + w / 2, y - 22], [x + w + 4, y + 1]], C(roof));
        buf.hline(x - 4, x + w + 3, y, C(Color.shade(roof, -0.1)));
        for (let wx = x + 7; wx < x + w - 10; wx += 16) {
          buf.rect(wx, y + 12, 8, 10, C('#ffd890'));
          buf.rect(wx + 3, y + 12, 1, 10, C('#8a6a54'));
          buf.rect(wx, y + 16, 8, 1, C('#8a6a54'));
        }
      }
    }

    paintStreet(buf) {
      Props.cobbles(buf, 0, FLOOR, this.w, this.h - FLOOR, { base: '#8a8078', mortar: '#4a4038', moss: '#5f7a3a', seed: 41, size: 8 });
      // curb shadow under the buildings
      buf.hline(0, this.w - 1, FLOOR, C('#3a302a'));
      buf.dither(0, FLOOR + 1, this.w, 3, C('#3a302a'), 0.5, true);
    }

    paintBuilding(buf, b, { upperWall, lowerWall, roof, stone }) {
      const x0 = b.x0, x1 = b.x1, w = x1 - x0;
      const beam = Color.ramp('#5a3a24', 2, 1, 0.08).map(C);
      // interior back walls
      if (stone) {
        buf.rect(x0, UPPER + 6, w, FLOOR - UPPER - 6, C(Color.shade(lowerWall, -0.12)));
        for (let y = UPPER + 6; y < FLOOR; y += 6) {
          const off = ((y / 6) % 2) * 7;
          for (let x = x0 - off; x < x1; x += 14) {
            buf.rect(Math.max(x0, x), y, 13, 5, C(Color.shade(lowerWall, (((x + y) * 13) % 7) / 100 - 0.03)));
            buf.hline(Math.max(x0, x), Math.min(x1 - 1, x + 12), y, C(Color.shade(lowerWall, 0.08)));
          }
        }
      } else {
        buf.rect(x0, UPPER + 6, w, FLOOR - UPPER - 6, C(lowerWall));
        buf.dither(x0, UPPER + 6, w, FLOOR - UPPER - 6, C(Color.shade(lowerWall, -0.05)), 0.12, true);
      }
      buf.rect(x0, 132, w, UPPER - 132, C(upperWall));
      for (let x = x0 + 6; x < x1; x += 10) for (let y = 138; y < UPPER; y += 10) buf.set(x + ((y / 10) % 2) * 5, y, C(Color.shade(upperWall, stone ? 0.12 : -0.08)));
      // timber frame
      for (const px of [x0, x1 - 6]) {
        buf.rect(px, 128, 6, FLOOR - 128, beam[2]);
        buf.vline(px, 128, FLOOR - 1, beam[3]);
        buf.vline(px + 5, 128, FLOOR - 1, beam[0]);
      }
      // floor between the stories
      buf.rect(x0, UPPER, w, 6, beam[2]);
      buf.hline(x0, x1 - 1, UPPER, beam[3]);
      buf.hline(x0, x1 - 1, UPPER + 5, beam[0]);
      for (let x = x0 + 12; x < x1 - 8; x += 22) buf.rect(x, UPPER + 1, 4, 4, beam[1]);
      // ground-floor planks
      buf.rect(x0, FLOOR - 4, w, 4, beam[1]);
      buf.hline(x0, x1 - 1, FLOOR - 4, beam[3]);
      // roof: shingles in staggered rows
      const r = Color.ramp(roof, 2, 1, 0.08).map(C);
      const eave = 132, ridge = 66;
      for (let y = ridge; y < eave; y++) {
        const t = (y - ridge) / (eave - ridge);
        const half = Math.round(18 + t * (w / 2 + 6));
        const cx = (x0 + x1) / 2;
        for (let x = Math.round(cx - half); x <= cx + half; x++) {
          const row = Math.floor((y - ridge) / 5);
          const col = Math.floor((x + (row % 2) * 4) / 8);
          let c = r[2];
          if ((y - ridge) % 5 === 4) c = r[0];
          else if ((x + (row % 2) * 4) % 8 === 0) c = r[1];
          else if ((y - ridge) % 5 === 0) c = r[3];
          if ((col * 7 + row * 3) % 11 === 0 && (y - ridge) % 5 < 4) c = r[1];
          buf.set(x, y, c);
        }
      }
      buf.hline(x0 - 8, x1 + 7, eave, r[0]);
      buf.hline(x0 - 8, x1 + 7, eave + 1, C('#2a1a14'));
    }

    paintBakery(buf) {
      // brick oven with an arched mouth
      const brick = Color.ramp('#a85a3a', 2, 1, 0.08).map(C);
      const ox = 14, oy = 236;
      for (let y = oy; y < FLOOR - 4; y++) {
        const t = (y - oy) / 10;
        const inset = y < oy + 10 ? Math.round((1 - t) * 12) : 0;
        for (let x = ox + inset; x < ox + 52 - inset; x++) {
          const row = Math.floor((y - oy) / 4);
          let c = (x + (row % 2) * 4) % 8 === 0 || (y - oy) % 4 === 3 ? brick[0] : brick[2];
          if (x < ox + 4) c = brick[1];
          buf.set(x, y, c);
        }
      }
      buf.ellipse(ox + 26, FLOOR - 16, 13, 12, C('#2a1410'));
      buf.rect(ox + 13, FLOOR - 16, 26, 12, C('#2a1410'));
      buf.rect(ox + 16, FLOOR - 10, 20, 6, C('#5a2a14'));
      this.ovenMouth = { x: ox + 26, y: FLOOR - 12 };
      // flue up through the ceiling
      buf.rect(ox + 18, UPPER + 6, 14, oy - UPPER - 6, brick[1]);
      for (let y = UPPER + 8; y < oy; y += 4) buf.hline(ox + 18, ox + 31, y, brick[0]);
      // shelves of bread
      const wood = Color.ramp('#8a5a36', 1, 1, 0.1).map(C);
      for (const sy of [246, 262]) {
        buf.rect(74, sy, 44, 2, wood[1]);
        buf.hline(74, 117, sy, wood[2]);
        for (let k = 0; k < 4; k++) {
          const bx = 76 + k * 11;
          buf.ellipse(bx + 4, sy - 3, 4.5, 3, C('#c98a3d'));
          buf.hline(bx + 2, bx + 6, sy - 5, C('#ecc276'));
          buf.set(bx + 3, sy - 3, C('#8d5a26'));
          buf.set(bx + 5, sy - 3, C('#8d5a26'));
        }
      }
      // counter
      buf.rect(120, 276, 82, 4, wood[2]);
      buf.hline(120, 201, 276, C('#c69a6a'));
      buf.rect(122, 280, 78, FLOOR - 284, wood[1]);
      for (let x = 126; x < 196; x += 18) buf.rect(x, 283, 14, 10, wood[0]);
      // baguettes on the counter
      for (const [bx, by] of [[128, 272], [150, 271], [178, 272]]) {
        buf.rect(bx, by, 16, 4, C('#c98a3d'));
        buf.hline(bx + 1, bx + 14, by, C('#ecc276'));
        for (let k = 2; k < 15; k += 4) buf.set(bx + k, by + 1, C('#8d5a26'));
      }
    }

    paintBedroom(buf) {
      // window with the sunset
      const wx = 104, wy = 150;
      buf.rect(wx - 2, wy - 2, 44, 38, C('#5a3a24'));
      buf.gradientV(wx, wy, 40, 34, ['#7a4a82', '#e0806a', '#ffd090'].map(C));
      buf.rect(wx + 19, wy, 2, 34, C('#5a3a24'));
      buf.rect(wx, wy + 16, 40, 2, C('#5a3a24'));
      buf.rect(wx - 4, wy + 34, 48, 3, C('#7a5236'));
      // bed with a sleeping lump (the sleeper is drawn live)
      const bed = Color.ramp('#7a4a2c', 1, 1, 0.1).map(C);
      buf.rect(14, 180, 6, UPPER - 180, bed[1]);
      buf.rect(84, 190, 5, UPPER - 190, bed[1]);
      buf.rect(14, 196, 75, 10, bed[1]);
      buf.hline(14, 88, 196, bed[2]);
      this.bed = { x: 20, y: 194 };
      // nightstand + candle, bookshelf
      buf.rect(92, 196, 10, 16, bed[0]);
      buf.rect(96, 190, 2, 6, C('#efe6cf'));
      this.bedCandle = [97, 190];
      buf.rect(160, 146, 40, 66, C('#5a3a24'));
      const books = ['#a9392f', '#3b5ca8', '#4b8946', '#c89a2c', '#6b3e8a', '#2e7c78'];
      for (const sy of [154, 174, 194]) {
        buf.rect(162, sy + 14, 36, 2, C('#7a5236'));
        let bx = 163;
        let i = sy;
        while (bx < 196) {
          const bw = 2 + (i % 3 === 0 ? 1 : 0), bh = 10 + (i % 4);
          buf.rect(bx, sy + 14 - bh, bw, bh, C(books[i % books.length]));
          bx += bw + (i % 5 === 0 ? 1 : 0);
          i += 7;
        }
      }
    }

    paintSmithy(buf) {
      // forge
      const fx = 566;
      const brick = Color.ramp('#6a5a5a', 2, 1, 0.08).map(C);
      buf.rect(fx, 252, 60, FLOOR - 256, brick[2]);
      for (let y = 254; y < FLOOR - 4; y += 4) for (let x = fx + ((y / 4) % 2) * 4; x < fx + 60; x += 8) buf.vline(x, y, y + 2, brick[0]);
      buf.rect(fx + 8, 262, 44, 16, C('#2a1410'));
      buf.rect(fx + 10, 272, 40, 6, C('#a8301a'));
      for (let k = 0; k < 10; k++) buf.set(fx + 12 + k * 4, 271, C('#ff9a3a'));
      this.forgeMouth = { x: fx + 30, y: 272 };
      buf.poly([[fx + 6, 252], [fx + 54, 252], [fx + 42, 226], [fx + 18, 226]], brick[1]);
      buf.rect(fx + 22, 132, 16, 94, brick[1]);
      // weapon rack + shields
      const iron = C('#9aa4b4'), wood = C('#6b4128');
      buf.rect(440, 236, 60, 2, wood);
      for (let k = 0; k < 5; k++) {
        const x = 446 + k * 11;
        buf.vline(x, 222 + (k % 2) * 4, 262, iron);
        buf.vline(x + 1, 222 + (k % 2) * 4, 262, C('#cfd6e0'));
        buf.rect(x - 2, 262, 6, 2, C('#c9983a'));
        buf.vline(x, 264, 270, wood);
      }
      for (const [sx, col] of [[516, '#a9392f'], [540, '#3b5ca8']]) {
        buf.ellipse(sx, 240, 9, 10, C('#c9983a'));
        buf.ellipse(sx, 240, 7, 8, C(col));
        buf.rect(sx - 1, 233, 2, 14, C('#c9983a'));
      }
      // quench barrel
      buf.rect(612, 284, 12, 12, C('#6b4128'));
      buf.hline(612, 623, 286, C('#5a5a66'));
      buf.hline(612, 623, 292, C('#5a5a66'));
      buf.rect(613, 284, 10, 2, C('#4a7a9a'));
    }

    paintStudy(buf) {
      // potion shelves (glow is added by lighting)
      const wood = C('#3a2a3a'), light = C('#5a4a5a');
      for (const sy of [160, 184]) {
        buf.rect(436, sy, 70, 3, wood);
        buf.hline(436, 505, sy, light);
        for (let k = 0; k < 8; k++) {
          const bb = Props.bottleBuffer(k % 3 === 0 ? 'potion' : 'round', ['#7af08a', '#ff6ad0', '#6ab0ff', '#ffd25a', '#b07aff'][(k + sy) % 5], '#f4ecd8');
          buf.blit(bb, 438 + k * 8, sy - bb.h);
        }
      }
      // round window with stars
      buf.ellipse(540, 166, 14, 14, C('#3a2a3a'));
      buf.ellipse(540, 166, 11, 11, C('#2c2c5c'));
      buf.set(536, 162, C('#ffffff'));
      buf.set(544, 168, C('#ffe8b0'));
      buf.set(540, 172, C('#ffffff'));
      buf.rect(539, 155, 2, 22, C('#3a2a3a'));
      // stuffed owl on a perch
      buf.rect(612, 168, 10, 2, C('#6b4128'));
      buf.ellipse(617, 161, 5, 7, C('#8a6a4a'));
      buf.rect(614, 158, 2, 2, C('#ffd25a'));
      buf.rect(619, 158, 2, 2, C('#ffd25a'));
      buf.set(617, 161, C('#c9983a'));
      // the cauldron
      buf.ellipse(586, 202, 15, 9, C('#2a2430'));
      buf.rect(572, 194, 29, 3, C('#3a3442'));
      buf.ellipse(586, 195, 13, 2, C('#4ad06a'));
      buf.rect(574, 208, 3, 4, C('#2a2430'));
      buf.rect(596, 208, 3, 4, C('#2a2430'));
      this.cauldron = { x: 586, y: 194 };
      // a star chart on the wall
      buf.rect(450, 196, 30, 14, C('#d8ccb4'));
      buf.line(454, 206, 462, 199, C('#3b5ca8'));
      buf.line(462, 199, 474, 204, C('#3b5ca8'));
    }

    paintStall(buf) {
      const x = STALL.x, w = STALL.w;
      const wood = Color.ramp('#8a5a36', 1, 1, 0.1).map(C);
      // posts + awning
      buf.rect(x + 2, 236, 3, FLOOR - 236, wood[1]);
      buf.rect(x + w - 5, 236, 3, FLOOR - 236, wood[1]);
      for (let k = 0; k < w + 8; k++) {
        const stripe = Math.floor(k / 8) % 2;
        for (let y = 230; y < 242; y++) buf.set(x - 4 + k, y, C(stripe ? '#f4ecd8' : '#c0392b'));
        const scallop = 242 + ((k % 8) < 4 ? 1 : 2);
        for (let y = 242; y < scallop; y++) buf.set(x - 4 + k, y, C(stripe ? '#d8ccb4' : '#8a2a20'));
      }
      buf.hline(x - 4, x + w + 3, 230, C('#5a1a14'));
      // counter with produce
      buf.rect(x, 278, w, 4, wood[2]);
      buf.rect(x + 2, 282, w - 4, FLOOR - 282, wood[1]);
      for (let k = 0; k < 4; k++) buf.rect(x + 6 + k * 22, 284, 16, 10, wood[0]);
      const produce = [['#c0392b', '#f08070'], ['#f0902a', '#ffc060'], ['#7ab040', '#b0e070'], ['#8a3a8a', '#c070c0']];
      produce.forEach(([c, h], i) => {
        const bx = x + 6 + i * 22;
        buf.rect(bx, 270, 16, 8, wood[0]);
        for (let k = 0; k < 6; k++) {
          const px = bx + 2 + (k % 3) * 5, py = 266 + Math.floor(k / 3) * 3 + 2;
          buf.ellipse(px + 1.5, py + 1.5, 2.2, 2.2, C(c));
          buf.set(px + 1, py + 1, C(h));
        }
      });
      this.applePile = { x: x + 8, y: 268 };
    }

    paintWell(buf) {
      const x = WELL.x;
      const stone = Color.ramp('#8a8478', 1, 1, 0.1).map(C);
      for (let y = 278; y < FLOOR; y++) {
        for (let k = 0; k < 34; k++) {
          const row = Math.floor((y - 278) / 5);
          let c = (k + (row % 2) * 4) % 8 === 0 || (y - 278) % 5 === 4 ? stone[0] : stone[1];
          if (y === 278) c = stone[2];
          buf.set(x + k, y, c);
        }
      }
      buf.rect(x + 2, 246, 3, 32, C('#6b4128'));
      buf.rect(x + 29, 246, 3, 32, C('#6b4128'));
      buf.poly([[x - 4, 248], [x + 17, 234], [x + 38, 248]], C('#8a4a3a'));
      buf.hline(x - 4, x + 37, 248, C('#5a2a20'));
      buf.rect(x + 5, 254, 24, 2, C('#7a5236'));
      buf.vline(x + 17, 256, 266, C('#c8b890'));
      buf.rect(x + 14, 266, 7, 6, C('#7a5236'));
    }

    paintNotes(ctx, x, y) {
      ctx.fillStyle = '#efe6cf';
      ctx.fillRect(x + 2, y, 14, 16);
      ctx.fillRect(x + 18, y + 2, 14, 14);
      ctx.fillStyle = '#a9392f';
      ctx.fillRect(x + 4, y + 2, 10, 2);
      ctx.fillStyle = '#7a6a5a';
      for (let k = 0; k < 4; k++) ctx.fillRect(x + 4, y + 6 + k * 2, 9 - (k % 2) * 3, 1);
      for (let k = 0; k < 4; k++) ctx.fillRect(x + 20, y + 5 + k * 2, 9 - (k % 2) * 2, 1);
    }

    // --- actors & scripts -------------------------------------------------------------------

    setup() {
      const S = P.skin, H = P.hair, Cl = P.cloth, L = P.leather;
      this.baker = this.character({
        build: 'stout', skin: S.fair, hair: H.blonde, hairStyle: 'short', hat: 'chef', hatColor: '#f4f0e8', hatBand: '#d8d0c0',
        top: Cl.white, top2: Cl.cream, topStyle: 'apron', bottom: Cl.gray, shoes: L.dark, facial: 'mustache', blush: true,
      }, { x: 168, y: FLOOR - 2, facing: -1, anim: 'knead', idleAnim: 'knead', z: FLOOR - 26 });
      this.smith = this.character({
        build: 'stout', skin: S.brown, hair: H.black, hairStyle: 'bald', facial: 'beard', facialColor: H.black,
        top: Cl.gray, top2: L.brown, topStyle: 'apron', shortSleeves: true, bottom: Cl.black, shoes: L.black, brows: true,
      }, { x: 518, y: FLOOR - 2, facing: 1, anim: 'hammer', idleAnim: 'hammer', z: FLOOR - 26 });
      this.wizard = this.character({
        skin: S.pale, hair: H.white, hairStyle: 'long', facial: 'beard', facialColor: H.white, hat: 'wizard', hatColor: Cl.purple, hatBand: P.metal.gold,
        top: Cl.purple, topStyle: 'robe', bottom: Cl.purple, shoes: L.dark,
      }, { x: 562, y: UPPER, facing: 1, anim: 'stir', idleAnim: 'stir', z: UPPER });
      this.merchant = this.character({
        skin: S.olive, hair: H.chestnut, hairStyle: 'bun', top: Cl.green, top2: Cl.cream, topStyle: 'apron', bottom: Cl.brown, shoes: L.brown, blush: true,
      }, { x: STALL.x + 46, y: FLOOR - 2, facing: 1, anim: 'idle', z: FLOOR - 30 });
      this.bard = this.character({
        skin: S.tan, hair: H.ginger, hairStyle: 'messy', hat: 'feather', hatColor: Cl.teal, hatBand: Cl.red,
        top: Cl.teal, topStyle: 'tunic', bottom: Cl.mustard, shoes: L.tan, cape: Cl.maroon,
      }, { x: WELL.x + 44, y: LANE_A - 2, facing: -1, anim: 'lute', idleAnim: 'lute' });
      this.guard = this.character({
        skin: S.fair, hair: H.brown, hairStyle: 'short', hat: 'helmet', hatColor: P.metal.steel, hatBand: P.metal.iron,
        top: P.metal.steel, topStyle: 'armor', bottom: Cl.maroon, shoes: L.black, facial: 'mustache',
      }, { x: 120, y: LANE_B, anim: 'guard', idleAnim: 'guard', walkAnim: 'guardWalk', speed: 16 });
      this.cat = this.critter(Critters.cat('#e09a3c'), { x: 118, y: 183, anim: 'sleep', fps: 1, z: 183 });
      this.chickens = [0, 1, 2].map((i) => this.critter(Critters.chicken(), { x: 250 + i * 34, y: LANE_B + 6 + (i % 2) * 6, anim: 'idle', fps: 2, speed: 22 }));
      this.addSleeper();

      this.hotspot(this.cat, () => {
        this.sfx('meow');
        this.cat.play('sit', 1);
        this.say(this.cat, pick(['mrrp.', 'i am the mayor.', '...']), 1.6);
        this.scripts.start(function* () { yield 3; this.cat.play('sleep', 1); }.call(this));
      });
      for (const ch of this.chickens) {
        this.hotspot(ch, () => {
          this.sfx('cluck');
          this.say(ch, 'bawk!', 1);
          ch.walkTo(clamp(ch.x + rand(-60, 60), 230, 410), 60);
        });
      }
      this.hotspot({ x: 570, y: 186, w: 32, h: 24 }, () => {
        this.sfx('poof');
        this.poof = 0.6;
        this.wizard.say('do NOT touch the cauldron.', 2);
      });
      this.hotspot(this.baker, () => this.baker.say(pick(['fresh bread! still warm-ish!', 'no, you can\'t eat the menu.', 'knead i say more?']), 2.2));
      this.hotspot(this.smith, () => this.smith.say(pick(['swords are 50% off. the other 50% is sharp.', 'ever seen a blackrift? i made a sword for that.', 'clang.']), 2.4));
      this.hotspot(this.merchant, () => this.merchant.say(pick(['apples! two for three!', 'these are menu apples. look, don\'t eat.']), 2.2));
      this.hotspot(this.guard, () => this.guard.say(pick(['move along.', 'i\'m gary.', 'nothing to see here. literally.']), 2));
      this.hotspot(this.bard, () => this.bard.say(pick(['\u266a a song for the menu \u266a', 'requests cost one apple.']), 2.2));

      const scene = this;
      // guard patrol
      this.routine(function* () {
        for (;;) {
          yield rand(3, 6);
          if (scene.busyGuard) continue;
          scene.guard.walkTo(pick([60, 200, 420, 560]), { anim: 'guardWalk' });
          yield () => scene.guard.arrived;
          scene.guard.play('guard');
        }
      });
      // villagers wander through
      this.routine(function* () {
        yield 2;
        for (;;) {
          scene.scripts.start(scene.villager());
          yield rand(5, 9);
        }
      });
      // chickens peck around
      this.routine(function* () {
        for (;;) {
          yield rand(1, 3);
          const ch = pick(scene.chickens);
          if (chance(0.5)) {
            ch.walkTo(clamp(ch.x + rand(-30, 30), 230, 410), 14);
            ch.walkAnim = 'walk';
          } else {
            ch.play('peck', 3);
            yield 1;
            ch.play('idle', 2);
          }
        }
      });
      // the blacksmith's sparks
      this.routine(function* () {
        for (;;) {
          yield () => scene.smith.frameIndex === 3;
          for (let i = 0; i < 6; i++) scene.particles.spawn({ x: 532, y: FLOOR - 22, vx: rand(-40, 50), vy: rand(-60, -10), ay: 160, life: 0.5, color: pick(['#ffd25a', '#ff8a3a', '#fff0a0']), floor: FLOOR - 2, bounce: 0.3 });
          yield () => scene.smith.frameIndex !== 3;
        }
      });
      // snoring upstairs
      this.routine(function* () {
        for (;;) {
          yield 1.6;
          scene.particles.spawn({ x: scene.bed.x + 14, y: scene.bed.y - 6, vx: 5, vy: -7, life: 2.2, text: 'z', textColor: '#e6dbc1', force: true });
        }
      });
      this.director([this.eventPoof, this.eventBread, this.eventApple, this.eventLampPost, this.eventFall, this.eventGossip], 8, 14);
    }

    addSleeper() {
      const sleeper = NT.Characters.create({
        skin: P.skin.dark, hair: P.hair.black, hairStyle: 'curly', top: P.cloth.blue, topStyle: 'shirt', bottom: P.cloth.navy, shoes: P.leather.dark,
      });
      const frame = NT.Sprite.rotate90(sleeper.frame('idle', 0, 1, true), -1);
      this.sleeper = { frame, roll: 0 };
      this.drawable(UPPER - 1, (ctx, ox, oy) => {
        if (this.sleeper.out) return;
        const f = this.sleeper.frame;
        ctx.drawImage(f, this.bed.x - 4 + ox, this.bed.y - 13 + oy - (this.sleeper.roll > 0 ? 1 : 0));
        // blanket
        ctx.fillStyle = '#3b5ca8';
        ctx.fillRect(this.bed.x + 12 + ox, this.bed.y - 6 + oy, 56, 8);
        ctx.fillStyle = '#5a7ac8';
        ctx.fillRect(this.bed.x + 12 + ox, this.bed.y - 6 + oy, 56, 2);
        ctx.fillStyle = '#efe6cf';
        ctx.fillRect(this.bed.x - 2 + ox, this.bed.y - 4 + oy, 10, 5);
      });
      this.hotspot({ x: this.bed.x - 4, y: this.bed.y - 14, w: 72, h: 18 }, () => {
        this.say({ x: this.bed.x + 20, y: this.bed.y - 8, headroom: 0 }, pick(['five more minutes...', 'zzz... the menu... zzz', 'mmf.']), 1.8);
      });
    }

    *villager() {
      const fromLeft = chance(0.5);
      const kid = chance(0.2);
      const app = NT.Characters.randomAppearance(null, kid ? { build: 'kid', hat: null } : {});
      const lane = chance(0.5) ? LANE_A : LANE_B;
      const v = this.character(app, { x: fromLeft ? -14 : this.w + 14, y: lane, speed: kid ? 42 : rand(16, 22) });
      if (kid) {
        v.walkTo(fromLeft ? this.w + 20 : -20, { anim: 'run', speed: 42 });
        if (chance(0.5)) {
          yield 1.2;
          v.say(pick(['tag! you\'re it!', 'wheee!', 'can\'t catch me!']), 1.4);
        }
        yield () => v.arrived;
        this.removeActor(v);
        return;
      }
      const stop = rand(180, 460);
      v.walkTo(stop);
      yield () => v.arrived;
      if (chance(0.7)) v.say(pick(CHATTER), 2.6);
      yield rand(2.5, 4.5);
      v.walkTo(fromLeft ? this.w + 20 : -20);
      yield () => v.arrived;
      this.removeActor(v);
    }

    *eventPoof() {
      this.wizard.say('behold! a perfectly safe experi-', 2);
      yield 2.1;
      this.poof = 1.2;
      this.sfx('poof');
      this.game.camera.shake(0.15);
      for (let i = 0; i < 26; i++) {
        this.particles.spawn({ x: 586 + rand(-10, 10), y: 186, vx: rand(-40, 40), vy: rand(-50, -10), drag: 2, life: rand(0.8, 1.6), size: rand(2, 4) | 0, color: pick(['#7af08a', '#4ad06a', '#b0ffc0', '#3a3442']), force: true });
      }
      yield 1.4;
      this.wizard.say('...that wasn\'t supposed to happen.', 2.4);
      yield 2.6;
    }

    *eventBread() {
      const b = this.baker;
      b.walkTo(64, { speed: 20 });
      yield () => b.arrived;
      b.facing = -1;
      b.play('idle');
      for (let i = 0; i < 8; i++) this.particles.spawn({ x: this.ovenMouth.x, y: this.ovenMouth.y, vx: rand(-10, 10), vy: rand(-30, -10), life: 1, color: '#f4ecd8', size: 2, fade: true, force: true });
      yield 1;
      b.play('carry');
      b.walkTo(168, { speed: 18, anim: 'carry' });
      yield () => b.arrived;
      b.play('knead');
      b.facing = -1;
      b.say('fresh bread! still warm-ish!', 2.4);
      yield 2.6;
    }

    *eventApple() {
      const kid = this.character(NT.Characters.randomAppearance(null, { build: 'kid', hat: null }), { x: -12, y: LANE_A, speed: 40 });
      kid.walkTo(STALL.x + 12, { anim: 'run', speed: 40 });
      yield () => kid.arrived;
      kid.play('point');
      this.sfx('pop');
      yield 0.3;
      kid.walkTo(-20, { anim: 'run', speed: 50 });
      this.merchant.say('HEY! that\'s a menu apple!', 2);
      yield 0.6;
      kid.say('worth it!', 1.4);
      yield () => kid.arrived;
      this.removeActor(kid);
    }

    *eventLampPost() {
      const g = this.guard;
      this.busyGuard = true;
      g.walkTo(214, { anim: 'guardWalk', speed: 18 });
      yield () => g.arrived;
      this.sfx('thud');
      this.game.camera.shake(0.12);
      g.play('jump', { restart: true, once: true });
      for (let i = 0; i < 5; i++) this.particles.spawn({ x: g.x + 4, y: g.y - 30, vx: rand(-20, 20), vy: rand(-30, -10), life: 0.7, color: '#ffd25a', force: true });
      g.say('ow. who put that there?', 2);
      yield 2.2;
      g.play('guard');
      this.busyGuard = false;
    }

    *eventFall() {
      this.sfx('thud');
      this.sleeper.roll = 0.4;
      this.say({ x: this.bed.x + 20, y: this.bed.y - 10, headroom: 0 }, 'i\'m up! i\'m up!', 1.6);
      yield 1.8;
      this.say({ x: this.bed.x + 20, y: this.bed.y - 10, headroom: 0 }, '...zzz', 1.4);
    }

    *eventGossip() {
      const a = this.character(NT.Characters.randomAppearance(null), { x: -14, y: LANE_A, speed: 20 });
      const b = this.character(NT.Characters.randomAppearance(null), { x: this.w + 14, y: LANE_A, speed: 20 });
      a.walkTo(280);
      b.walkTo(300);
      yield () => a.arrived && b.arrived;
      a.facing = 1;
      b.facing = -1;
      a.play('talk');
      a.say('have you heard about the blackrifts?', 2.4);
      yield 2.6;
      a.play('idle');
      b.play('talk');
      b.say('the what?', 1.6);
      yield 1.8;
      b.play('shrug');
      a.say('...exactly.', 1.6);
      yield 2;
      a.walkTo(this.w + 20);
      b.walkTo(-20);
      yield () => a.arrived && b.arrived;
      this.removeActor(a);
      this.removeActor(b);
    }

    // --- per-frame ------------------------------------------------------------------------------

    tick(dt) {
      this.poof = Math.max(0, this.poof - dt);
      if (this.sleeper.roll > 0) this.sleeper.roll -= dt;
      const ambient = this.quality.ambient;
      // chimney smoke
      if (ambient && Math.random() < dt * 4) {
        this.particles.spawn({ x: 39 + rand(-2, 2), y: 64, vx: rand(4, 10), vy: -rand(8, 14), drag: 0.2, life: rand(2.5, 4), size: rand(2, 3) | 0, colors: ['#d8ccc0', '#b8acb0', '#8a8090'], wobble: 2, wobbleSpeed: 1.5 });
      }
      if (ambient && Math.random() < dt * 2) {
        this.particles.spawn({ x: 596 + rand(-2, 2), y: 132, vx: rand(4, 8), vy: -rand(8, 12), life: rand(2, 3), size: 2, colors: ['#9a9098', '#7a7080'], wobble: 1.5 });
      }
      // cauldron bubbles
      if (Math.random() < dt * 3) this.particles.spawn({ x: 580 + rand(0, 12), y: 194, vy: -rand(6, 12), life: rand(0.6, 1.2), color: pick(['#7af08a', '#b0ffc0']) });
      // fireflies over the street at dusk
      if (ambient && this.quality.effects && Math.random() < dt * 1.5) {
        this.particles.spawn({ x: rand(220, 420), y: rand(180, 300), vx: rand(-4, 4), vy: rand(-4, 2), life: rand(3, 5), color: '#fff0a0', wobble: 3, wobbleSpeed: 2, fade: true });
      }
    }

    renderBack(ctx, ox, oy) {
      ctx.drawImage(this.bg, ox, oy);
      const t = this.time;
      // live fire in the oven and forge
      const fire = (x, y, w, seed) => {
        for (let k = 0; k < w; k += 2) {
          const h = 2 + Math.round(noise1(t * 8 + k * 0.7, seed) * 6);
          ctx.fillStyle = '#ff6a2a';
          ctx.fillRect(x + k + ox, y - h + oy, 2, h);
          ctx.fillStyle = '#ffd25a';
          ctx.fillRect(x + k + ox, y - Math.max(1, h - 3) + oy, 2, Math.max(1, h - 3));
        }
      };
      fire(this.ovenMouth.x - 9, this.ovenMouth.y + 3, 18, 1);
      fire(this.forgeMouth.x - 18, this.forgeMouth.y, 36, 2);
      // bedside candle
      const f = this.flames[Math.floor(t * 8) % this.flames.length];
      ctx.drawImage(f, this.bedCandle[0] - 1 + ox, this.bedCandle[1] - 4 + oy);
      // string lights (rope + bulbs)
      ctx.fillStyle = '#2a2026';
      for (let i = 0; i < this.stringBulbs.length - 1; i++) {
        const a = this.stringBulbs[i], b = this.stringBulbs[i + 1];
        for (let k = 0; k < 6; k++) ctx.fillRect(Math.round(a.x + (b.x - a.x) * k / 6) + ox, Math.round(a.y - 2 + (b.y - a.y) * k / 6) + oy, 1, 1);
      }
      for (const b of this.stringBulbs) {
        const on = !this.quality.effects || noise1(t * 2 + b.p, 5) > 0.15;
        ctx.fillStyle = on ? b.c : '#5a4a50';
        ctx.fillRect(b.x - 1 + ox, b.y - 1 + oy, 3, 3);
        ctx.fillStyle = on ? '#fffbe8' : '#7a6a70';
        ctx.fillRect(b.x + ox, b.y - 1 + oy, 1, 1);
      }
      // lamp posts
      for (const lx of [216, 424]) {
        ctx.fillStyle = '#2a2430';
        ctx.fillRect(lx - 1 + ox, 246 + oy, 3, FLOOR - 246 + 20);
        ctx.fillRect(lx - 3 + ox, FLOOR + 18 + oy, 7, 3);
        ctx.drawImage(this.lantern, lx - 4 + ox, 234 + oy);
        const fl = this.flames[Math.floor(t * 9 + lx) % this.flames.length];
        ctx.drawImage(fl, lx - 1 + ox, 238 + oy);
      }
    }

    renderFront(ctx, ox, oy) {
      if (this.poof > 0) {
        ctx.fillStyle = 'rgba(122, 240, 138,' + Math.min(0.5, this.poof * 0.5) + ')';
        ctx.fillRect(560 + ox, 150 + oy, 60, 60);
      }
      this.renderLighting(ctx, ox, oy);
      // foreground props framing the bottom corners
      ctx.drawImage(Props.barrel('#6b4128', 3), 4 + ox, 338 + oy);
      ctx.drawImage(Props.crate('#8a5a36', 18, 14), 18 + ox, 344 + oy);
      ctx.drawImage(Props.sack('#c4a87a'), 600 + ox, 344 + oy);
      ctx.drawImage(Props.crate('#7a4a2c', 16, 12), 616 + ox, 346 + oy);
    }

    renderLighting(ctx, ox, oy) {
      const t = this.time;
      const fx = this.quality.effects;
      const flick = (seed, amt = 0.12) => (fx ? 1 - amt + noise1(t * 6 + seed, seed) * amt * 2 : 1);
      const L = this.light;
      L.begin('#b49cbc');
      L.add(this.glow.sun, 320 + ox, 200 + oy, 0.55);
      L.add(this.glow.oven, this.ovenMouth.x + ox, this.ovenMouth.y + oy, 0.9 * flick(1, 0.2));
      L.add(this.glow.forge, this.forgeMouth.x + ox, this.forgeMouth.y + oy, flick(2, 0.2));
      L.add(this.glow.cauldron, this.cauldron.x + ox, this.cauldron.y + oy, 0.8 * flick(3) + this.poof);
      L.add(this.glow.candle, this.bedCandle[0] + ox, this.bedCandle[1] + oy, flick(4, 0.2));
      L.add(this.glow.window, 124 + ox, 166 + oy, 0.5);
      for (const lx of [216, 424]) L.add(this.glow.lamp, lx + ox, 240 + oy, 0.85 * flick(lx));
      for (const b of this.stringBulbs) L.add(this.glow.bulb, b.x + ox, b.y + oy, 0.55);
      L.add(this.glow.window, 470 + ox, 176 + oy, 0.6);
      L.apply(ctx);
      if (fx) {
        Lighting.bloom(ctx, this.glow.bloom, this.ovenMouth.x + ox, this.ovenMouth.y + oy, 0.3 * flick(1));
        Lighting.bloom(ctx, this.glow.bloom, this.forgeMouth.x + ox, this.forgeMouth.y + oy, 0.35 * flick(2));
        for (const lx of [216, 424]) Lighting.bloom(ctx, this.glow.bloom, lx + ox, 240 + oy, 0.3);
      }
    }
  }

  NT.Backgrounds.register('village', VillageScene, { label: 'the village' });
})(window.NT);
