'use strict';
// The shark tank. Drawn with characters on a canvas; kept in the private notebook.
/* ---------- things you may want to tweak ---------- */
const PHASE_SECONDS = 8 * 60;      // length of a day, and of a night
const ROOM = [5, 4, 4, 4];            // how many sharks fit in each tank
const GROW_AT = [0, 30, 120];      // growth needed to be: baby, junior, grown-up
const BELLY_MAX = 5;
const HUNGER_SECONDS = 60;         // one belly point lost every minute
const HATCH_RUB = 1500;            // how much rubbing an egg needs, in pixels
const KITTY_EVERY = [150, 330];      // seconds between surprise visits, picked at random
const STICKMAN_ODDS = 1 / 12;         // chance that a pinch of food is... not food
const COLORS = {
  blue:   '#A9DEF9',
  pink:   '#FFB7D5',
  green:  '#B9F3B4',
  yellow: '#FFF1A1',
  purple: '#CDB6F7',
};
const NAMES = { blue: 'azul', pink: 'rosa', green: 'verde', yellow: 'amarillo', purple: 'morado' };
const STAGES = ['bebé', 'joven', 'adulto'];
const REMOTE_EVERY = 90;           // seconds between saves to the notebook while playing

/* ---------- art. everything faces left; it is mirrored in code ----------
   E = near eye, e = far eye, M = mouth. two frames sway the tail.         */
const ART = [
  { mouth: [1, 4], frames: [String.raw`
     .
    / \     .
  .'   '-. /|
 / E ((   ' (
( M    .-'\ |
 '-.__/    '|`, String.raw`
     .
    / \    .
  .'   '-./|
 / E ((    (
( M    .-'\|
 '-.__/    '`] },
  { mouth: [1, 6], frames: [String.raw`
                .
       .       /|
      / \     / |
     /   \_.-'  (
  .-'        .-. \
 /  E  ((  .'   '-'
( MM      /
 '-..__  (
       '-.\ `, String.raw`
               .
       .      /|
      / \    / |
     /   \_.'  (
  .-'       .-. \
 /  E  ((  /   '-'
( MM      /
 '-..__  (
       '-.\ `] },
  { mouth: [1, 8], frames: [String.raw`
                       .
                      /|
         .           / |
        / \         /  |
       /   \  _..--'   (
     .'     ''          \
  .-'             .-''-. \
 /   E   ((    .-'      '-'
( MMM         /
 '-...___    (
         '-. \
            '-'`, String.raw`
                      .
                     /|
         .          / |
        / \        /  |
       /   \  _..-'   (
     .'     ''         \
  .-'            .-''-. \
 /   E   ((    .'      '-'
( MMM         /
 '-...___    (
         '-. \
            '-'`] },
];
const EGG = [String.raw`
   .--.
  /  . \
 / *    \
|    .   |
| .    * |
 \   .  /
  '-..-'`, String.raw`
   .--.
  /  / \
 / * \  \
|    /   |
| .    * |
 \   .  /
  '-..-'`, String.raw`
   .--.
  / \/ \
 /\/ \/\ \
|  \ / \ |
| . '  * |
 \   .  /
  '-..-'`];
const CASTLE = String.raw`
       |>
     _ | _
    | |_| |
 _  |     |  _
| |_|  W  |_| |
|             |
| W   .-.   W |
|    |   |    |
|____|___|____|`;
const JELLY = [String.raw`
 .---.
(     )
 '-.-'
 ( ) (
  ) ( `, String.raw`
 .---.
(     )
 '-.-'
 ) ( )
  ( ) `];
const HELMET = String.raw`
  .---.
 .     .
(       )
 '     '
  '---'`;
const KITTY = [String.raw`

  /\_/\    .
  (E.E)     )
   >^<  ___.'
           )
    UU'-'UU`, String.raw`

  /\_/\     .
  (E.E)    (
   >^<  ___.'
           )
    U U-U U`, String.raw`

  /\_/\
  (E.E)
   >^<  ___
           '.
    '-(___.-'`];
const STICKMAN = [                          // two flailing frames, then what is left after each round of bites
  [['\\o/', ' | ', '/ \\'], [' o ', '/|\\', '/ \\']],
  [['\\o/', ' | ', '   '], [' o ', '/|\\', '   ']],
  [['   ', ' o ', '   '], ['   ', ' o ', '   ']],
];
const lines = s => s.replace(/^\n/, '').split('\n');

/* ---------- state ---------- */
const KEY = 'lak3shore-sharks-v1';
const $ = id => document.getElementById(id);
const cv = $('c'), g = cv.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = a => a[Math.floor(Math.random() * a.length)];

let W = 0, H = 0, DPR = 1, FS = 10, TOP = 60, FLOOR = 500;
let T = 0;                          // seconds since load
let sharks = [], clutch = null, clutchWait = 0;
let night = false, phaseLeft = PHASE_SECONDS, dark = 0;
let tool = 'pet', selected = null, flash = '', flashUntil = 0;
let food = [], bubbles = [], bits = [], air = [], ball = null;
const laser = { on: false, x: 0, y: 0 };
let man = null, pinches = 0;
let scene = null;
let kitty = null, kittyIn = rnd(90, 200), knocks = [];

/* ---------- keeping: one file in the private notebook. only she changes it; he looks and plays ---------- */
const { ls } = Store, FILE = 'data/tanque.json';
const me = ls.get('me'), hers = me === 'ella';
let gh = null, sha = null, all = null, now_ = 0, dirty = false, sending = null, sentAt = 0;
const fits = () => ROOM[now_];

const blank = () => ({ v: 1, at: 0, night: false, phaseLeft: PHASE_SECONDS, tanks: ROOM.map(() => ({ at: Date.now(), sharks: [], clutch: null })) });
function fill(i) {                                          // put one tank on the screen
  now_ = i; const t = all.tanks[i] ||= { at: Date.now(), sharks: [], clutch: null }, away = Math.max(0, (Date.now() - t.at) / 1000);
  sharks = []; for (const s of t.sharks.filter(s => COLORS[s.color]).slice(0, fits())) sharks.push(newShark(s.color, s.name, s.growth, Math.max(0, s.belly - away / HUNGER_SECONDS)));
  clutch = t.clutch ? newClutch(t.clutch.chosen, t.clutch.rub) : !sharks.length && hers ? newClutch() : null;
  clutchWait = 6; kitty = null; kittyIn = rnd(90, 200); man = null; pinches = 0; food = []; bubbles = []; bits = []; laser.on = false; pointer = null; knocks = []; flashUntil = 0;
  selected = hers ? sharks[0] || null : null; $('tools').hidden = !sharks.length;
  [...$('tanks').querySelectorAll('[aria-label^=tanque]')].forEach((b, k) => b.setAttribute('aria-pressed', k === i));
  setTool(hers ? 'pet' : 'laser'); flashUntil = 0; layout();
}
function keep() {                                           // the screen, back into the record
  all.tanks[now_] = { at: Date.now(), sharks: sharks.map(({ color, name, growth, belly }) => ({ color, name, growth, belly: Math.round(belly * 100) / 100 })), clutch: clutch && { chosen: clutch.chosen, rub: Math.round(clutch.rub) } };
  all.night = night; all.phaseLeft = Math.round(phaseLeft); all.at = Date.now();
}
function save(changed = true) {
  if (!hers || !all) return; keep(); if (changed) dirty = true;
  ls.set('tanque', JSON.stringify({ sha, dirty: dirty || !!sending, all }));   // until GitHub answers, it still counts as not sent
}
async function fetchTank() {
  const meta = await (await gh.call(`/contents/${FILE}?ref=${CFG.branch}`)).json();
  return { sha: meta.sha, all: await (await gh.call('/git/blobs/' + meta.sha, {}, 'application/vnd.github.raw+json')).json() };
}
const b64 = s => { let o = ''; for (const c of new TextEncoder().encode(s)) o += String.fromCharCode(c); return btoa(o); };
// Sends her changes to the notebook. If another device saved in between, hers from this one stay.
function send(last = false) {
  if (!hers || !gh || !dirty) return Promise.resolve(); if (sending && !last) return sending;
  save(); dirty = false; sentAt = T; const body = b64(JSON.stringify(all, null, 1));
  const go = async () => {
    for (let i = 0; i < 4; i++) try {
      const r = await gh.call('/contents/' + FILE, { method: 'PUT', keepalive: last && body.length < 5e4, body: JSON.stringify({ branch: CFG.branch, message: 'Tanque', sha, content: body }) }); sha = (await r.json()).content.sha; sending = null; save(false); return;
    } catch (e) { if (e.kind !== 'conflict' || i > 2) { dirty = true; save(false); return; } await new Promise(k => setTimeout(k, 500 * (i + 1))); try { sha = (await fetchTank()).sha; } catch { dirty = true; return; } }
  };
  const p = go().finally(() => { if (sending === p) sending = null; }); return sending = p;
}
async function open_() {
  if (CFG.demo) { if (!me) return location.replace('./'); all = JSON.parse(ls.get('tanque') || 'null')?.all || CFG.demo.tanque(); return start(); }
  const token = ls.get('token'); if (!token || !me) return location.replace('./');
  gh = new Store.GitHub(token); let mine = null; try { mine = JSON.parse(ls.get('tanque')); } catch {}
  try {
    const d = await fetchTank(); sha = d.sha; all = d.all;
    if (hers && mine?.dirty && mine.all.at > (d.all.at || 0)) { all = { ...mine.all, nota: d.all.nota }; dirty = true; }   // the last visit ended before it was sent
    else ls.set('tanque', JSON.stringify({ sha, dirty: false, all }));
  } catch (e) {
    if (e.kind === 'key') return location.replace('./');
    if (!mine?.all) { $('status').textContent = e.kind === 'net' ? 'sin conexión. intenta otra vez en un rato' : 'no se pudo abrir el tanque'; return; }
    all = mine.all; sha = mine.sha; dirty = !!mine.dirty; if (hers) setTimeout(() => say('sin conexión. se guarda en este teléfono'), 300);
  }
  start();
}

const DEPTH = [1, .84, .92, .8, .96];
function newShark(color, name, growth, belly) {
  return {
    color, name: name || '', growth: +growth || 0, belly, i: sharks.length,
    x: rnd(.25, .75), y: rnd(.25, .7), placed: false, vx: 0, vy: 0, dir: Math.random() < .5 ? -1 : 1, flip: 1,
    gx: 0, gy: 0, nextGoal: 0, ph: rnd(0, 9), blink: rnd(1, 4), happy: 0, chew: 0, awake: 0,
    petting: 0, bite: 0, rub: 0, petCool: 0, playCool: 0, ballRest: 0, zz: rnd(0, 2), asleep: false,
  };
}
function newClutch(chosen = -1, rub = 0) {
  return { chosen, rub, drop: chosen < 0 ? 1 : 0, gone: chosen < 0 ? 0 : 1, wob: 0 };
}
const stageOf = s => s.growth >= GROW_AT[2] ? 2 : s.growth >= GROW_AT[1] ? 1 : 0;

/* ---------- drawing text ---------- */
const SWAP = { '(': ')', ')': '(', '/': '\\', '\\': '/', '<': '>', '>': '<' };
const mirror = (rows, w) => rows.map(r => [...r.padEnd(w)].reverse().map(c => SWAP[c] || c).join(''));
const cache = new Map();
const FONT = "'Intel One Mono', ui-monospace, SFMono-Regular, Menlo, monospace";

// draw rows once to an off-screen canvas; enclosed space is painted black so sharks are solid
function sprite(key, make, fs, color, dir) {
  fs = Math.round(fs * 4) / 4;
  const id = key + '|' + fs + '|' + color + '|' + dir;
  if (cache.has(id)) return cache.get(id);
  let rows = make();
  const w = Math.max(...rows.map(r => r.length)), h = rows.length;
  rows = rows.map(r => r.padEnd(w));
  if (dir > 0) rows = mirror(rows, w);
  const cw = fs * .6, ch = fs * 1.02, c = document.createElement('canvas');
  c.width = Math.ceil((w + 1) * cw * DPR); c.height = Math.ceil((h + .5) * ch * DPR);
  const k = c.getContext('2d'); k.scale(DPR, DPR);
  const out = new Set(), q = [];
  const visit = (x, y) => {
    if (x < -1 || y < -1 || x > w || y > h || out.has(x + ',' + y)) return;
    if (rows[y] && rows[y][x] && rows[y][x] !== ' ') return;
    out.add(x + ',' + y); q.push([x, y]);
  };
  visit(-1, -1);
  while (q.length) { const [x, y] = q.pop(); visit(x + 1, y); visit(x - 1, y); visit(x, y + 1); visit(x, y - 1); }
  k.fillStyle = '#000';
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
    if (!out.has(x + ',' + y)) k.fillRect(x * cw + cw * .5 - 1, y * ch + ch * .25 - 1, cw + 2, ch + 2);
  k.font = '500 ' + fs + 'px ' + FONT; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillStyle = color;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
    if (rows[y][x] !== ' ') k.fillText(rows[y][x], (x + 1) * cw, (y + .75) * ch);
  const o = { c, w: c.width / DPR, h: c.height / DPR };
  cache.set(id, o);
  return o;
}
function blit(o, x, y, sx = 1) {
  if (sx === 1) { g.drawImage(o.c, x - o.w / 2, y - o.h / 2, o.w, o.h); return; }
  g.save(); g.translate(x, y); g.scale(sx, 1); g.drawImage(o.c, -o.w / 2, -o.h / 2, o.w, o.h); g.restore();
}
function text(s, x, y, color, alpha = 1, size = FS) {
  if (alpha <= .01) return;
  g.globalAlpha = alpha; g.fillStyle = color; g.font = size + 'px ' + FONT;
  g.fillText(s, x, y); g.globalAlpha = 1;
}

/* ---------- layout ---------- */
function layout() {
  const w = innerWidth, h = innerHeight;
  DPR = Math.min(3, devicePixelRatio || 1);
  W = w; H = h; cv.width = W * DPR; cv.height = H * DPR;
  FS = clamp(Math.min(W / 40, H / 48), 7, 14);
  TOP = $('top').offsetHeight + 14;
  FLOOR = H - $('bottom').offsetHeight - FS * 3.2;
  cache.clear();
  const seeded = (() => { let s = 7; return () => (s = s * 16807 % 2147483647) / 2147483647; })();
  const sand = [], cw = FS * .62;
  for (let r = 0; r < 4; r++) for (let x = 0; x < W; x += cw)
    if (seeded() < .3 + r * .16) sand.push([x, FLOOR + 6 + r * FS * .8, '.,:.°,.'[Math.floor(seeded() * 7)], r]);
  const weeds = [.05, .1, .17, .56, .9, .96].map((x, i) => ({
    x: x * W, n: Math.round((6 + seeded() * 8) * clamp((FLOOR - TOP) / 480, .5, 1.3)), p: i * 1.3, front: i % 2,
  }));
  const plankton = Array.from({ length: 26 }, () => [seeded() * W, TOP + 30 + seeded() * (FLOOR - TOP - 60), seeded() * 6]);
  scene = {
    sand, weeds, plankton,
    jelly: [.22, .5, .8].map((x, i) => ({ x: x * W, y: TOP + (FLOOR - TOP) * (.22 + i * .16), p: i * 2 })),
    fish: [0, 1, 2].map(i => ({ x: seeded() * W, y: TOP + (FLOOR - TOP) * (.16 + i * .17), v: (i % 2 ? -1 : 1) * (12 + i * 5) })),
  };
  for (const s of sharks) if (s.placed) { const b = box(s); s.x = clamp(s.x, b.hw, W - b.hw); s.y = clamp(s.y, TOP + b.hh, FLOOR - b.hh + 8); }
  if (man) { man.x = clamp(man.x, 40, W - 40); man.y = Math.min(man.y, FLOOR - FS * 2); }
  if (kitty) kitty.y = Math.min(kitty.y, FLOOR);
  if (ball) { ball.x = clamp(ball.x, 20, W - 20); ball.y = clamp(ball.y, TOP + 20, FLOOR - 14); }
}

/* ---------- sharks ---------- */
const fsOf = s => FS * DEPTH[s.i % 5];
function box(s) {
  const a = ART[stageOf(s)];
  if (!a.w) { a.rows = a.frames.map(lines); a.w = Math.max(...a.rows.flat().map(r => r.length)); a.h = a.rows[0].length; }
  const fs = fsOf(s), cw = fs * .6, ch = fs * 1.02;
  return { hw: a.w * cw / 2, hh: a.h * ch / 2, mx: (a.w / 2 - a.mouth[0]) * cw, my: (a.mouth[1] - a.h / 2 + .5) * ch };
}
const mouthOf = (s, b = box(s)) => [s.x + s.dir * b.mx, s.y + b.my];
const hits = (s, x, y, pad = 8) => { const b = box(s); return Math.abs(x - s.x) < b.hw + pad && Math.abs(y - s.y) < b.hh + pad; };
const sharkAt = (x, y) => [...sharks].filter(s => hits(s, x, y)).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];

function grow(s, n) {
  if (!hers) return;                                        // his games never change them
  const before = stageOf(s);
  s.growth = Math.min(GROW_AT[2], s.growth + n);
  if (stageOf(s) > before) {
    burst(s.x, s.y, COLORS[s.color], 22); s.happy = 3;
    say('¡' + nameOf(s) + ' creció! ahora es ' + STAGES[stageOf(s)]);
  }
  save();
}
const nameOf = s => s.name || 'el ' + NAMES[s.color];
function played(s) { s.happy = 1.6; if (s.playCool <= 0) { s.playCool = 5; grow(s, 1); } }
function wakeAll(sec = 12) { for (const s of sharks) s.awake = Math.max(s.awake, sec); }

// swim so the mouth lands on (x, y); returns how far the mouth still is
function aim(s, b, x, y, speed, dt) {
  if (Math.abs(x - s.x) > b.hw * .55) s.dir = x > s.x ? 1 : -1;
  const cx = x - s.dir * b.mx;                                         // no room on this side: turn around
  if (cx < b.hw - 6 && s.dir > 0) s.dir = -1; else if (cx > W - b.hw + 6 && s.dir < 0) s.dir = 1;
  steer(s, x - s.dir * b.mx, y - b.my, speed, dt, 5);
  const [mx, my] = mouthOf(s, b);
  return Math.hypot(mx - x, my - y);
}
function steer(s, x, y, speed, dt, snap) {
  const dx = x - s.x, dy = y - s.y, d = Math.hypot(dx, dy) || 1, v = Math.min(speed, d * 3), k = Math.min(1, dt * snap);
  s.vx += (dx / d * v - s.vx) * k; s.vy += (dy / d * v - s.vy) * k;
}

function moveShark(s, dt) {
  const b = box(s);
  if (!s.placed) { s.x = b.hw + s.x * Math.max(0, W - 2 * b.hw); s.y = TOP + s.y * (FLOOR - TOP); s.placed = true; }
  for (const k of ['happy', 'chew', 'awake', 'petCool', 'playCool', 'ballRest', 'petting', 'bite']) s[k] = Math.max(0, s[k] - dt);
  s.belly = Math.max(0, s.belly - dt / HUNGER_SECONDS);
  s.ph += dt * (1 + Math.hypot(s.vx, s.vy) / 40);
  s.blink -= dt; if (s.blink < -.14) s.blink = rnd(2, 6);
  const run = 150 + stageOf(s) * 20;
  let busy = true; s.asleep = false;
  const rider = kitty && kitty.mode === 'riding' && kitty.pal === s, roof = TOP + b.hh + (rider ? kittySize().h * .5 : 0);

  const snack = s.belly <= BELLY_MAX - 1 && nearest(food, s);
  const toy = nearest(bubbles, s);
  if (s.petting > 0) steer(s, s.x, s.y, 0, dt, 6);
  else if (laser.on) {
    const a = s.i * 2.4 + T * .8, r = sharks.length > 1 ? 26 : 4;
    if (aim(s, b, laser.x + Math.cos(a) * r, laser.y + Math.sin(a) * r, run * 1.25, dt) < 22) played(s);
  } else if (man && s.bite <= 0) {                          // everyone comes, even the full ones
    if (aim(s, b, man.x, man.y, run * .8, dt) < 24 && man.age > man.ready) bite(s);
  } else if (snack) {
    if (aim(s, b, snack.x, snack.y, run, dt) < 15) {
      food.splice(food.indexOf(snack), 1);
      s.belly = Math.min(BELLY_MAX, s.belly + 1); s.chew = .7; s.happy = 1.2;
      bit('ñam', s.x, s.y - b.hh, COLORS[s.color], -18, 1); grow(s, 2);
    }
  } else if (toy) {
    if (aim(s, b, toy.x, toy.y, run * .85, dt) < 20 && toy.age > 2.4) { pop(toy); played(s); }
  } else if (ball && ball.chaser === s) {
    const near = aim(s, b, ball.x, ball.y, run, dt) < 24;
    if (near && !ball.held) {
      ball.vx = s.dir * rnd(170, 300); ball.vy = -rnd(110, 260); s.ballRest = 1.7; played(s);
      bit('*', ball.x, ball.y, '#DADADA', -20, .5);
    }
  } else if (kitty && kitty.pal === s && (kitty.mode === 'greet' || kitty.mode === 'ride')) {
    if (kitty.met) steer(s, s.x, s.y, 0, dt, 4); else meetKitty(s, b, dt);
  } else if (night && s.awake <= 0) {
    s.asleep = true;
    const rest = Math.max(TOP + b.hh, FLOOR - b.hh - [0, 0, 1, 2, 2][s.i % 5] * b.hh * 1.6);
    const home = b.hw + (W - 2 * b.hw) * [.05, .95, .5, .1, .9][s.i % 5];
    steer(s, home, rest + 4, 16, dt, 1.5);
    s.zz -= dt; if (s.zz < 0 && Math.abs(s.y - rest) < 26) { s.zz = 1.7; bit('z', s.x + s.dir * b.hw * .5, s.y - b.hh * .6, COLORS[s.color], -13, 2.6); }
  } else busy = false;

  if (!busy) {
    if (T > s.nextGoal || Math.hypot(s.gx - s.x, s.gy - s.y) < 14) {
      s.nextGoal = T + rnd(5, 10); s.gx = rnd(b.hw, W - b.hw); s.gy = rnd(roof, Math.max(roof, FLOOR - b.hh));
    }
    steer(s, s.gx, s.gy, rider ? 62 : 24 + (s.i % 3) * 5, dt, 1.4);
    if (Math.abs(s.vx) > 5) s.dir = Math.sign(s.vx);
  } else if (s.asleep && Math.abs(s.vx) > 6) s.dir = Math.sign(s.vx);

  if (s.petting <= 0) for (const o of sharks) if (o !== s) {          // keep a little room
    const dx = s.x - o.x, dy = s.y - o.y, r = (b.hw + box(o).hw) * .55, d = Math.hypot(dx, dy * 1.6) || 1;
    if (d < r) { const f = (1 - d / r) * 90 * dt; s.vx += dx / d * f; s.vy += (dy || s.i - o.i) / d * f; }
  }
  s.x = clamp(s.x + s.vx * dt, b.hw, W - b.hw);
  s.y = clamp(s.y + s.vy * dt, Math.min(roof, FLOOR - b.hh), FLOOR - b.hh + 8);
  s.flip += (s.dir - s.flip) * Math.min(1, dt * (calm ? 99 : 11));
}
const nearest = (list, s) => list.reduce((m, o) => !m || Math.hypot(o.x - s.x, o.y - s.y) < Math.hypot(m.x - s.x, m.y - s.y) ? o : m, null);

function drawShark(s) {
  const st = stageOf(s), a = ART[st], frame = calm ? 0 : Math.floor(s.ph * (s.asleep ? .5 : 2.2)) % 2;
  box(s);
  const eye = s.asleep ? '-' : s.happy > 0 || s.petting > 0 ? '^' : s.blink < 0 ? '-' : 'o';
  const mouth = s.chew > 0 && Math.floor(s.chew * 9) % 2 ? 'o' : s.happy > 0 || s.petting > 0 ? 'v' : '_';
  const o = sprite('s' + st + frame + eye + mouth,
    () => a.rows[frame].map(r => r.replace(/E/g, eye).replace(/M/g, mouth)), fsOf(s), COLORS[s.color], s.flip < 0 ? -1 : 1);
  g.globalAlpha = s.asleep ? .72 : 1;
  const sx = Math.max(.22, Math.abs(s.flip));
  blit(o, s.x, s.y + (calm ? 0 : Math.sin(s.ph * 1.3) * 2.5), sx > .97 ? 1 : sx);
  g.globalAlpha = 1;
}

/* ---------- not food ---------- */
function dropMan(x, y) {
  if (man) return;
  const n = Math.max(3, sharks.length);
  man = { x: clamp(x, 40, W - 40), y: Math.min(y, FLOOR - 90), age: 0, ready: 2.2, left: n, all: n, who: new Set() };
  pinches = 0; food = []; wakeAll(25);
  bit('oh no', man.x, man.y - FS * 3, '#FFFFFF', -12, 1.8);
  if (kitty) bit('!?', kitty.x + kitty.dir * FS * 1.4, kitty.y - FS * 4, '#FFFFFF', -8, 2);
}
function moveMan(dt) {
  if (!man) return;
  man.age += dt; wakeAll(3);
  man.x = clamp(man.x + Math.sin(man.age * 2.2) * 14 * dt, 30, W - 30); man.y = Math.min(man.y + 15 * dt, FLOOR - FS * 2);
}
function bite(s) {
  man.left--; man.who.add(s); man.ready = man.age + .85;       // one bite at a time
  s.bite = man.who.size < sharks.length ? 5 : .9;           // back off so everyone gets a turn
  s.chew = .7; s.happy = 1.4; s.belly = Math.min(BELLY_MAX, s.belly + 1); s.nextGoal = 0;
  for (let i = 0; i < 8; i++) bit(pick(['.', '.', '°', ',']), man.x + rnd(-6, 6), man.y + rnd(-8, 8), '#E5484D', rnd(-16, 22), rnd(1.2, 2.6), rnd(-26, 26));
  bit('chomp', s.x, s.y - box(s).hh, COLORS[s.color], -18, .9);
  if (man.left <= 0) { man = null; bit('burp', s.x + s.dir * box(s).hw * .6, s.y - box(s).hh * .7, '#FFFFFF', -14, 2); }
  grow(s, 1);
}
function drawMan() {
  if (!man) return;
  const lvl = clamp(Math.floor((1 - man.left / man.all) * 3), 0, 2), f = calm ? 0 : Math.floor(man.age * 5) % 2;
  blit(sprite('man' + lvl + f, () => STICKMAN[lvl][f], FS * 1.25, '#DADADA', -1), man.x, man.y);
}

/* ---------- a visitor ---------- */
const kittySize = () => ({ w: FS * 6.6, h: FS * 5.4 });
const isUp = s => !(night && s.awake <= 0);
function kittyCome() {
  if (kitty || !sharks.length) return;
  const side = Math.random() < .5 ? -1 : 1, acts = ['greet', 'bubble', 'ride', 'mew'].sort(() => Math.random() - .5);
  kitty = { x: side < 0 ? -45 : W + 45, y: FLOOR + 8 - kittySize().h / 2, vy: 0, dir: -side, mode: 'walk', gx: W * rnd(.3, .7),
    t: 0, acts: ['greet', ...acts], pal: null, met: false, happy: 0, cool: 0, ph: 0, blink: 3, moving: false, nap: false };
}
function kittyNext(k) {
  k.pal = null; k.met = false; k.nap = false; k.mode = 'walk';
  if (!k.acts.length) { k.mode = 'leave'; k.gx = k.x < W / 2 ? -50 : W + 50; }
  else k.gx = clamp(k.x + (Math.random() < .5 ? -1 : 1) * rnd(50, 130), W * .2, W * .8);
}
function mew(k) { k.happy = 2; bit('¡miau!', k.x + k.dir * FS * 1.4, k.y - kittySize().h * .7, '#FFFFFF', -12, 1.8); }
function kittyAct(k) {                                     // reached a spot: do the next thing
  const act = k.acts.shift(), up = sharks.filter(isUp);
  k.t = 8; k.mode = act;
  if (act === 'mew') { mew(k); k.t = 2.5; }
  else if (!up.length) { k.pal = nearest(sharks, k); k.mode = 'tuck'; k.gx = clamp(k.pal.x, 45, W - 45); k.t = 22; }
  else if (act === 'bubble') { mew(k); bubbles.push({ x: k.x + k.dir * FS * 2, y: k.y - kittySize().h * .8, age: 0, p: rnd(0, 6) }); k.t = 5; }
  else if (act === 'greet') k.pal = nearest(up, k);
  else { k.pal = nearest(up.filter(s => stageOf(s) > 0), k); if (!k.pal) { k.mode = 'greet'; k.pal = nearest(up, k); } }
}
function walkTo(k, x, v, dt) {
  const d = x - k.x; k.moving = Math.abs(d) > 3;
  if (k.moving) { k.dir = Math.sign(d); k.x += k.dir * Math.min(Math.abs(d), v * dt); k.ph += dt * v / 8; }
  return !k.moving;
}
function moveKitty(dt) {
  if (!kitty) { if (sharks.length && !clutch) { kittyIn -= dt; if (kittyIn <= 0) kittyCome(); } return; }
  const k = kitty, { h } = kittySize(), ground = FLOOR + 8 - h / 2;
  k.happy = Math.max(0, k.happy - dt); k.cool -= dt; k.blink -= dt; if (k.blink < -.14) k.blink = rnd(2, 5);
  k.moving = false;
  if (k.mode === 'riding') {                              // hold on tight
    const s = k.pal, b = box(s); k.t -= dt; s.awake = Math.max(s.awake, 1); s.happy = k.happy = .5; k.dir = s.dir;
    const e = Math.min(1, dt * 9), ty = s.y - b.hh * .45 - h * .32;
    k.x += (s.x - k.x) * e; k.y += (ty - k.y) * e; k.vy = 0;
    if (Math.random() < dt * 1.3) bit(pick(['<3', '*', '°']), k.x, k.y - h * .5, COLORS[s.color], -22, 1.2, rnd(-15, 15));
    if (k.t <= 0) { played(s); kittyNext(k); }
    return;
  }
  k.vy = Math.min(48, k.vy + 170 * dt); k.y += k.vy * dt;  // it floats down slowly, like an astronaut
  const down = k.y >= ground; if (down) { k.y = ground; k.vy = 0; }
  if (ball && !ball.held && k.cool <= 0 && Math.abs(ball.x - k.x) < 40 && Math.abs(ball.y - k.y) < h * .7) {
    ball.vx = (ball.x > k.x ? 1 : -1) * rnd(150, 240); ball.vy = -rnd(120, 200); k.cool = 1.2; k.happy = 1.2;
  }
  if (laser.on && k.mode !== 'leave') {                   // of course it chases the laser
    walkTo(k, clamp(laser.x, 40, W - 40), 95, dt); k.nap = false;
    if (down && k.cool <= 0 && Math.abs(laser.x - k.x) < 34) { k.vy = -135; k.cool = 1.1; k.happy = 1; }
    return;
  }
  if (k.mode === 'walk') { if (walkTo(k, k.gx, 26, dt) && down) kittyAct(k); return; }
  if (k.mode === 'leave') { if (walkTo(k, k.gx, 30, dt)) { kitty = null; kittyIn = rnd(...KITTY_EVERY); } return; }
  k.t -= dt;
  if (k.mode === 'tuck') {                                // everyone is asleep: a quiet pat, then a nap next to them
    if (walkTo(k, k.gx, 26, dt)) {
      if (!k.met) { k.met = true; k.t = 9; k.happy = 2; bit('<3', k.x, k.y - h * .6, COLORS[k.pal.color], -18, 1.8); }
      else if (k.happy <= 0) { k.nap = true; if (k.cool <= 0) { k.cool = 1.8; bit('z', k.x + k.dir * FS * 1.4, k.y - h * .55, '#FFFFFF', -13, 2.4); } }
    }
  } else if (k.pal) { if (!k.met) k.dir = k.pal.x > k.x ? 1 : -1; }
  if (k.t <= 0) kittyNext(k);
}
function meetKitty(s, b, dt) {                            // the shark's side of a greeting
  const k = kitty, { w, h } = kittySize(), side = s.x > k.x ? 1 : -1;
  const near = aim(s, b, k.x + side * w * .55, k.y - h * .12, 95, dt) < 20;
  if (!near || k.met) return;
  k.met = true; k.happy = 3; played(s); s.happy = 3;
  for (let i = 0; i < 4; i++) bit('<3', k.x + side * w * .5 + rnd(-14, 14), k.y - h * .4, i % 2 ? '#FFFFFF' : COLORS[s.color], rnd(-40, -18), 1.6, rnd(-14, 14));
  if (k.mode === 'ride') { k.mode = 'riding'; k.t = 11; s.nextGoal = 0; } else k.t = 3;
}
function drawKitty() {
  if (!kitty) return;
  const k = kitty, d = k.dir > 0 ? 1 : -1, fs = FS * .85, eye = k.nap ? '-' : k.happy > 0 ? '^' : k.blink < 0 ? '-' : 'o';
  const f = k.nap ? 2 : calm ? 0 : k.moving ? Math.floor(k.ph) % 2 : T % 2.4 < .35 ? 1 : 0;      // walk, or swish the tail
  const pad = rows => rows.map(r => r.padEnd(13));
  g.fillStyle = '#000'; g.fillRect(k.x - d * fs * .7 - fs * 2.1, k.y + fs * .7, fs * 4.2, fs * 1.9);   // solid body
  blit(sprite('helmet', () => pad(lines(HELMET).concat([''])), fs, '#8FABD4', d), k.x, k.y);
  blit(sprite('kitty' + f + eye, () => pad(lines(KITTY[f]).map(r => r.replace(/E/g, eye))), fs, '#FFFFFF', d), k.x, k.y);
}
const kittyHit = (x, y) => kitty && Math.abs(x - kitty.x) < kittySize().w * .7 && Math.abs(y - kitty.y) < kittySize().h * .75;
const onCastle = (x, y) => Math.abs(x - W * .75) < FS * 5 && y > FLOOR - FS * 9;
function knock(x, y, open) {                               // three knocks on the castle bring a surprise
  knocks = knocks.filter(t => T - t < 2.5); knocks.push(T); bit('toc', x, y - 16, '#8FABD4', -16, .9);
  if (knocks.length < 3) return false;
  knocks = []; open(); return true;
}

/* ---------- eggs ---------- */
const eggFs = () => clamp(W / 29, 11, 15);
function eggPos(i) {
  const fs = eggFs(), gap = fs * 7.6, spread = clutch.chosen < 0 ? 1 : 1 - clutch.gone;
  const mid = clutch.chosen < 0 ? 1 : clutch.chosen;
  const x = clutch.chosen === i ? W / 2 + (i - 1) * gap * spread : W / 2 + (i - 1) * gap;
  return [x, FLOOR - fs * 2.9 - clutch.drop * (FLOOR - TOP) * .8 - (i !== clutch.chosen && clutch.chosen >= 0 ? clutch.gone * 160 : 0), mid];
}
function eggAt(x, y) {
  if (!clutch || clutch.drop > .05) return -1;
  const fs = eggFs();
  for (let i = 0; i < 3; i++) {
    if (clutch.chosen >= 0 && i !== clutch.chosen) continue;
    const [ex, ey] = eggPos(i);
    if (Math.abs(x - ex) < fs * 3.4 && Math.abs(y - ey) < fs * 4.4) return i;
  }
  return -1;
}
function rubEgg(d) {
  const c = clutch, before = crack(); c.rub += d; c.wob = 1;
  if (crack() > before) { const [x, y] = eggPos(c.chosen); burst(x, y, '#DADADA', 6); save(); }
  if (c.rub >= HATCH_RUB) hatch();
}
const crack = () => clutch.rub < HATCH_RUB * .35 ? 0 : clutch.rub < HATCH_RUB * .7 ? 1 : 2;
function hatch() {
  const [x, y] = eggPos(clutch.chosen);
  const left = Object.keys(COLORS).filter(c => !sharks.some(s => s.color === c));   // no repeats, so the five end up all different
  const s = newShark(pick(left), '', 0, 2), home = now_;
  s.x = x; s.y = y; s.placed = true; s.happy = 4; s.awake = 25; s.nextGoal = T + 4; s.gx = W / 2; s.gy = (TOP + FLOOR) / 2;
  sharks.push(s); clutch = null; clutchWait = 6; selected = s; pointer = null;
  burst(x, y, COLORS[s.color], 34); for (const c of ['/', '\\', '(', ')', "'"]) bit(c, x, y, '#DADADA', rnd(-60, 10), 1.4, rnd(-70, 70));
  setTool('pet'); $('tools').hidden = false; layout(); save();
  say('¡un tiburón bebé ' + NAMES[s.color] + '!'); send();
  setTimeout(() => { if (home === now_) askName(s); }, 2200);
}
function drawEggs() {
  if (!clutch) return;
  for (let i = 0; i < 3; i++) {
    const mine = clutch.chosen === i, a = clutch.chosen < 0 || mine ? 1 : 1 - clutch.gone;
    if (a <= .01) continue;
    const [x, y] = eggPos(i), lvl = mine ? crack() : 0;
    const wob = calm ? 0 : mine ? Math.sin(T * 38) * 3 * clutch.wob + Math.sin(T * 3) * lvl : Math.sin(T * 1.6 + i) * .8;
    g.globalAlpha = a; blit(sprite('egg' + lvl, () => lines(EGG[lvl]), eggFs(), '#DADADA', -1), x + wob, y); g.globalAlpha = 1;
  }
}

/* ---------- bottles with a message. he sends them, she opens them ---------- */
const MAIL = 'data/botellas.json';
const GLASS = String.raw`
   _
  |#|
  / \
 /   \
|     |
|     |
|     |
 '---'`, PAPER = `


   .
  ~~~
  ~~~
  ~~
`;
let mail = [], bottle = null;                               // every bottle, and the one floating now
const readHere = () => { try { return JSON.parse(ls.get('botellas-leidas')) || {}; } catch { return {}; } };
async function getMail() {                                  // a bottle opened without signal is told later
  if (!gh) return showMail(CFG.demo?.botellas?.() || []);
  try {
    let d; try { const m = await (await gh.call(`/contents/${MAIL}?ref=${CFG.branch}`)).json(); d = await (await gh.call('/git/blobs/' + m.sha, {}, 'application/vnd.github.raw+json')).json(); } catch (e) { if (e.kind !== 'missing') throw e; }
    showMail(d?.botellas || []); if (hers && mail.some(b => !b.abierta && readHere()[b.id])) tellRead();
  } catch { try { showMail(JSON.parse(ls.get('botellas')) || []); } catch {} }
}
function showMail(list) {
  mail = list; if (gh) ls.set('botellas', JSON.stringify(mail)); const seen = hers ? readHere() : {};
  for (const b of mail) if (!b.abierta && seen[b.id]) b.leida = seen[b.id];
  const next = mail.filter(b => !b.abierta && !b.leida).sort((a, b) => a.t - b.t)[0];
  if (next?.id !== bottle?.id) bottle = next ? { id: next.id, b: next, age: 0, p: rnd(0, 6) } : null;
  $('mail').hidden = !hers || !mail.some(b => b.abierta || b.leida);
}
const tellRead = () => gh?.edit(MAIL, 'Botella abierta', d => { const seen = readHere(); for (const b of d.botellas || []) if (!b.abierta && seen[b.id]) b.abierta = seen[b.id]; })
  .then(d => { ls.set('botellas-leidas'); showMail(d.botellas || []); }).catch(() => {});
const bottleAt = () => ({ x: W * .36 + (calm ? 0 : Math.sin(T * .23 + bottle.p) * W * .16), y: TOP + FS * 9.5 + (calm ? 0 : Math.sin(T * 1.1 + bottle.p) * 5) - (1 - Math.min(1, bottle.age / 2)) * FS * 3 });
const onBottle = (x, y) => { if (!bottle || bottle.age < .5) return false; const p = bottleAt(); return Math.abs(x - p.x) < Math.max(34, FS * 4) && y > p.y - FS * 8 && y < p.y + FS * 5.5; };
function drawBottle() {
  if (!bottle) return; bottle.age += DT;
  const { x, y } = bottleAt(), fs = FS * 1.1, tilt = calm ? 0 : Math.sin(T * .9 + bottle.p) * .16, show = Math.min(1, bottle.age);
  const pad = s => lines(s).map(r => r.padEnd(7));
  g.save(); g.translate(x, y); g.rotate(tilt); g.globalAlpha = show;
  blit(sprite('glass', () => pad(GLASS), fs, '#A9DEF9', -1), 0, 0); blit(sprite('paper', () => pad(PAPER), fs, '#FFF1A1', -1), 0, 0);
  g.restore(); g.globalAlpha = 1;
  text(hers ? 'ábreme' : 'sin abrir', x, y - FS * 6.2, hers ? '#FFB7D5' : '#8FABD4', show * (calm || !hers ? 1 : .78 + .22 * Math.sin(T * 2.6)), Math.max(13, FS * 1.4));
}
const day = t => new Date(t).toLocaleDateString('es-MX', { day: 'numeric', month: 'long' });
const el = (tag, o = {}, ...kids) => { const n = Object.assign(document.createElement(tag), o); n.append(...kids); return n; };
let typing = 0;
function readBottle(b) {                                    // types the message, letter by letter. a tap shows it all
  const box = $('letterText'), done = $('closeLetter'), all_ = globalThis.Intl?.Segmenter ? [...new Intl.Segmenter('es').segment(b.texto)].map(s => s.segment) : [...b.texto];
  clearTimeout(typing); $('letterDay').textContent = day(b.t); box.textContent = ''; box.className = 'typing'; box.setAttribute('aria-label', b.texto); done.textContent = 'cerrar';
  const end = () => { clearTimeout(typing); i = all_.length; box.textContent = b.texto; box.className = ''; }; let i = 0;
  const pace = clamp(14000 / all_.length, 18, 65);
  const next = () => {
    if (i >= all_.length) return end(); const c = all_[i++], low = box.scrollHeight - box.scrollTop - box.clientHeight < 30; box.append(c); if (low) box.scrollTop = box.scrollHeight;
    typing = setTimeout(next, pace * (c === '\n' ? 7 : /[.!?…]/.test(c) ? 6 : /[,;:]/.test(c) ? 3 : rnd(.6, 1.4)));
  };
  box.onclick = end; $('letterBox').onclose = () => clearTimeout(typing); $('letterBox').showModal(); box.focus(); calm ? end() : typing = setTimeout(next, 500);
}
function openBottle() {
  const { b } = bottle, p = bottleAt(); burst(p.x, p.y - FS * 3, '#A9DEF9', 16);
  if (gh) { ls.set('botellas-leidas', JSON.stringify({ ...readHere(), [b.id]: Date.now() })); showMail(mail); tellRead(); } else { b.abierta = Date.now(); showMail(mail); }
  readBottle(b);
}
function archive() {                                        // hers: every bottle she has opened, newest first
  $('mailList').replaceChildren(...mail.filter(b => b.abierta || b.leida).sort((a, b) => b.t - a.t).map(b => el('button', { onclick: () => { $('mailBox').close(); readBottle(b); } }, el('small', { textContent: day(b.t) }), el('span', { textContent: b.texto }))));
  $('mailBox').showModal();
}
function sentList() {                                       // his: what he has sent, and whether she opened it
  $('sentList').replaceChildren(...[...mail].sort((a, b) => b.t - a.t).map(b => {
    const drop = el('button', { textContent: 'quitar', className: 'drop' });
    drop.onclick = async () => {
      if (drop.textContent !== '¿seguro?') { drop.textContent = '¿seguro?'; setTimeout(() => { if (drop.isConnected && !drop.disabled) drop.textContent = 'quitar'; }, 3000); return; }
      drop.disabled = true;
      try { showMail((await gh.edit(MAIL, 'Quita una botella', d => { d.botellas = (d.botellas || []).filter(x => x.id !== b.id || x.abierta); })).botellas); sentList(); }
      catch (e) { drop.disabled = false; drop.textContent = 'no se pudo'; }
    };
    return el('div', {}, el('small', {}, day(b.t) + (b.abierta ? ', ya la abrió' : ', sin abrir '), ...(b.abierta ? [] : [drop])), el('span', { textContent: b.texto }));
  }));
}
function writeBottle() {
  laser.on = false; const t = $('writeIn'); t.value = ls.get('borrador-botella') || ''; $('writeNote').textContent = ''; sentList(); $('writeBox').showModal(); getMail().then(sentList);
}
$('writeIn').oninput = () => ls.set('borrador-botella', $('writeIn').value || null);
$('closeWrite').onclick = () => $('writeBox').close();
$('sendBottle').onclick = async () => {
  const texto = $('writeIn').value.trim(), go = $('sendBottle'); if (!texto) { $('writeNote').textContent = 'falta el mensaje'; return; } if (go.disabled) return;
  go.disabled = true; go.textContent = 'mandando…'; $('writeNote').textContent = ''; const b = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), t: Date.now(), texto };
  try {
    const d = await gh.edit(MAIL, 'Manda una botella', d => { d.botellas ??= []; if (!d.botellas.some(x => x.id === b.id)) d.botellas.push(b); });
    ls.set('borrador-botella'); showMail(d.botellas); $('writeBox').close(); say('listo. la ve la próxima vez que entre');
  } catch (e) { $('writeNote').textContent = e.kind === 'net' ? 'sin conexión. no se mandó, tu texto sigue aquí' : 'no se pudo mandar. tu texto sigue aquí'; }
  go.disabled = false; go.textContent = 'mandar';
};
$('mail').onclick = archive; $('closeMail').onclick = () => $('mailBox').close(); $('closeLetter').onclick = () => $('letterBox').close();

/* ---------- toys and bits ---------- */
function bit(s, x, y, color, vy = -20, life = 1, vx = 0) { if (bits.length < 140) bits.push({ s, x, y, color, vx, vy, life, max: life }); }
function burst(x, y, color, n) { for (let i = 0; i < n; i++) { const a = rnd(0, 6.28), v = rnd(20, 95); bit(pick(['*', '.', '+', '°', "'"]), x, y, color, Math.sin(a) * v, rnd(.5, 1.3), Math.cos(a) * v); } }
function pop(b) { const i = bubbles.indexOf(b); if (i < 0) return; bubbles.splice(i, 1); burst(b.x, b.y, '#8FABD4', 9); }

function moveToys(dt) {
  for (const f of food) { f.t += dt; if (f.y < FLOOR - 3) { f.y += 24 * dt; f.x = clamp(f.x + Math.sin(f.t * 2 + f.p) * 9 * dt, 6, W - 6); } else f.rest += dt; }
  food = food.filter(f => f.rest < 25);
  for (const b of [...bubbles]) {
    b.age += dt; b.y -= 17 * dt; b.x = clamp(b.x + Math.sin(b.age * 1.7 + b.p) * 20 * dt, 16, W - 16);
    if (b.y < TOP + 14) pop(b);
  }
  if (ball) {
    const r = FS * 1.5;
    if (!ball.held) {
      ball.vy += 95 * dt; const drag = Math.exp(-dt * .75); ball.vx *= drag; ball.vy *= drag;
      ball.x += ball.vx * dt; ball.y += ball.vy * dt;
      if (ball.x < r || ball.x > W - r) { ball.x = clamp(ball.x, r, W - r); ball.vx *= -.82; }
      if (ball.y < TOP + r) { ball.y = TOP + r; ball.vy = Math.abs(ball.vy) * .7; }
      if (ball.y > FLOOR - r + 6) { ball.y = FLOOR - r + 6; ball.vy = Math.abs(ball.vy) < 25 ? 0 : -Math.abs(ball.vy) * .66; ball.vx *= .96; }
    }
    ball.spin += (Math.abs(ball.vx) + Math.abs(ball.vy)) * dt / 22;
    const up = sharks.filter(s => s.ballRest <= 0 && !(night && s.awake <= 0));
    const c = nearest(up, ball);                                      // whoever is closest goes for it
    if (!up.includes(ball.chaser) || (c && Math.hypot(c.x - ball.x, c.y - ball.y) < .7 * Math.hypot(ball.chaser.x - ball.x, ball.chaser.y - ball.y))) ball.chaser = c;
  }
  for (const p of bits) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - dt; }
  bits = bits.filter(p => p.life > 0);
  if (!calm && Math.random() < dt * 1.1) air.push({ x: Math.random() < .5 ? W * .75 : rnd(0, W), y: FLOOR, s: pick(['.', 'o', '°', '°']), p: rnd(0, 6) });
  for (const b of air) { b.y -= 28 * dt; b.x += Math.sin(T * 2 + b.p) * 8 * dt; }
  air = air.filter(b => b.y > TOP + 8);
  if (clutch) {
    clutch.drop = Math.max(0, clutch.drop - dt * .45); clutch.wob = Math.max(0, clutch.wob - dt * 3);
    if (clutch.chosen >= 0) clutch.gone = Math.min(1, clutch.gone + dt * 1.2);
  } else if (hers && sharks.length < fits() && sharks.every(s => stageOf(s) > 0)) {
    clutchWait -= dt; if (clutchWait <= 0) { clutch = newClutch(); save(); }
  }
}

/* ---------- scenery ---------- */
function drawWeed(w) {
  for (let i = 0; i < w.n; i++) {
    const sway = calm ? 0 : Math.sin(T * .9 + w.p + i * .35) * i * .75;
    text((i + (w.p > 3)) % 2 ? '(' : ')', w.x + sway, FLOOR + 6 - i * FS * .86, w.front ? '#4A70A9' : '#2F4C78', 1 - dark * .35, FS * 1.1);
  }
}
function drawBack() {
  const lit = 1 - dark, span = FLOOR - TOP;
  // light rays by day
  if (lit > .02) for (let k = 0; k < 4; k++) {
    const x0 = W * (.2 + k * .26);
    for (let i = 0; i < span * .55 / (FS * 1.2); i++)
      text('/', x0 - i * FS * .62, TOP + 22 + i * FS * 1.2, '#4A70A9', lit * (.42 + .16 * Math.sin(T * .5 + k * 2)) * (1 - i * FS * 1.2 / (span * .55)));
  }
  // surface
  const cw = FS * .62;
  for (let r = 0; r < 2; r++) for (let i = 0; i * cw < W; i++) {
    const h = Math.sin(i * .42 + T * (r ? -.7 : .9) + r * 2);
    text(h > .25 ? '~' : h > -.35 ? '-' : '.', i * cw, TOP + r * FS * .8 + h * 2, r ? '#4A70A9' : '#8FABD4', .85 - dark * .4);
  }
  // glowing specks and jellyfish by night
  if (dark > .02) {
    for (const [x, y, p] of scene.plankton) text('.', x, y, '#8FABD4', dark * (.35 + .35 * Math.sin(T * .9 + p)));
    for (const j of scene.jelly) {
      const o = sprite('j' + (Math.floor(T * 1.2 + j.p) % 2), () => lines(JELLY[Math.floor(T * 1.2 + j.p) % 2]), FS, '#8FABD4', -1);
      g.globalAlpha = dark * (.62 + .3 * Math.sin(T * 1.4 + j.p));
      blit(o, j.x + Math.sin(T * .17 + j.p) * W * .1, j.y + Math.sin(T * .55 + j.p) * 16); g.globalAlpha = 1;
    }
  }
  if (lit > .02) for (const f of scene.fish) {
    f.x += f.v * DT; if (f.x > W + 30) f.x = -30; if (f.x < -30) f.x = W + 30;
    text(f.v > 0 ? '><>' : '<><', f.x, f.y + Math.sin(T + f.v) * 5, '#4A70A9', lit * .9);
  }
  // castle; its windows light up at night
  const win = dark > .5 ? '#' : '.';
  const o = sprite('castle' + win, () => lines(CASTLE).map(r => r.replace(/W/g, win)), FS, '#3A5A8C', -1);
  g.globalAlpha = 1 - dark * .15; blit(o, W * .75, FLOOR + 6 - o.h / 2); g.globalAlpha = 1;
  for (const w of scene.weeds) if (!w.front) drawWeed(w);
  for (const b of air) text(b.s, b.x, b.y, '#4A70A9', .8);
}

function draw() {
  g.setTransform(DPR, 0, 0, DPR, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  drawBack();
  [...sharks].sort((a, b) => DEPTH[a.i % 5] - DEPTH[b.i % 5]).forEach(drawShark);
  drawKitty();
  for (const w of scene.weeds) if (w.front) drawWeed(w);
  drawEggs();
  for (const [x, y, c, r] of scene.sand) text(c, x, y, r ? '#4A70A9' : '#8FABD4', .95 - dark * .35);
  drawMan();
  for (const f of food) text(f.s, f.x, f.y, '#FFF1A1', f.rest > 22 ? (25 - f.rest) / 3 : 1, FS * 1.5);
  for (const b of bubbles) blit(sprite('bub', () => [" .-. ", "( ' )", " '-' "], FS * 1.15, '#8FABD4', -1), b.x, b.y);
  if (ball) blit(sprite('ball' + Math.floor(ball.spin) % 4, () => [' .-. ', '( ' + '|/-\\'[Math.floor(ball.spin) % 4] + ' )', " '-' "], FS * 1.2, '#FFFFFF', -1), ball.x, ball.y);
  if (laser.on) {
    text('+', laser.x, laser.y, '#FF6F9F', 1, FS * 2.4);
    for (let i = 0; i < 4; i++) text('.', laser.x + Math.cos(T * 5 + i * 1.57) * 15, laser.y + Math.sin(T * 5 + i * 1.57) * 15, '#FF6F9F', .8);
  }
  drawBottle();
  for (const p of bits) text(p.s, p.x, p.y, p.color, Math.min(1, p.life / p.max * 1.6), FS * 1.25);
}

/* ---------- words ---------- */
function say(s, sec = 3.5) { flash = s; flashUntil = T + sec; }
const HINT = {
  pet: 'frota un tiburón para acariciarlo', feed: 'toca el agua para darles comida', laser: 'mantén y arrastra, lo van a perseguir',
  bubble: 'toca para soplar una burbuja', ball: 'agarra la pelota y lánzala',
};
const bar = (v, max) => '[' + '#'.repeat(Math.round(clamp(v / max, 0, 1) * 5)).padEnd(5, '.') + ']';
const about = x => { const st = stageOf(x), a = GROW_AT[st], b = GROW_AT[st + 1]; return nameOf(x) + ', ' + STAGES[st] + '\npanza ' + bar(x.belly, BELLY_MAX) + (b ? '  crece ' + bar(x.growth - a, b - a) : '  ya creció'); };
let shown = '';
function words() {
  let s, named = false;
  if (T < flashUntil) s = flash;
  else if (clutch && clutch.chosen >= 0) s = ['frota el huevo para darle calor', 'algo se movió. sigue frotando', '¡ya casi!'][crack()];
  else if (!hers && !sharks.length) s = 'todavía no hay tiburones en este tanque';
  else if (clutch && !sharks.length) s = 'tres huevos. elige uno';
  else if (clutch && tool === 'pet') s = '¡llegaron huevos! elige uno';
  else if (selected && tool === 'pet') {
    named = true; s = about(selected);
  } else s = HINT[tool];
  if (s !== shown) { $('status').textContent = shown = s; }
  $('status').className = named ? 'named' : ''; $('status').tabIndex = named ? 0 : -1;
  const m = Math.ceil(phaseLeft), c = Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0');
  const n = sharks.length + '/' + fits(); if ($('count').textContent !== n) $('count').textContent = n;
  if ($('clock').textContent !== c) $('clock').textContent = c;
}
function askName(s) {
  if (document.querySelector('dialog[open]')) return;
  const d = $('nameBox'); $('nameIn').value = s.name; $('nameIn').placeholder = NAMES[s.color]; d.returnValue = 'skip';
  d.onclose = () => { if (d.returnValue === 'ok') { s.name = $('nameIn').value.trim().slice(0, 12); save(); if (s.name) say('¡hola, ' + s.name + '!'); send(); } };
  d.showModal();
}

/* ---------- input ---------- */
function setTool(t) {
  if (!hers && t !== 'laser' && t !== 'ball') return;
  tool = t; laser.on = false; if (pointer) pointer = null;
  document.querySelectorAll('#tools button').forEach(b => b.setAttribute('aria-pressed', b.dataset.tool === t));
  ball = t === 'ball' ? { x: W / 2, y: TOP + 40, vx: rnd(-60, 60), vy: 0, spin: 0, held: false, chaser: null } : null;
  if (t === 'ball') wakeAll(20);
  if (sharks.length) say(HINT[t], 2.5);
}
let pointer = null;
cv.addEventListener('pointerdown', e => {
  if (pointer) return;
  const x = e.clientX, y = e.clientY;
  if (y > H - $('bottom').offsetHeight) return;
  const p = pointer = { id: e.pointerId, x, y, kind: '', t: performance.now() };
  try { cv.setPointerCapture(e.pointerId); } catch (_) {}
  if (onBottle(x, y)) { if (hers) p.kind = 'bottle'; else say('todavía no la abre'); return; }      // hers opens when the finger lifts
  const egg = hers ? eggAt(x, y) : -1;
  if (egg >= 0) {
    if (clutch.chosen < 0) { clutch.chosen = egg; clutch.gone = 0; clutch.wob = 1; flashUntil = 0; save(); }
    p.kind = 'egg'; return;
  }
  if (!sharks.length) return;
  const py = clamp(y, TOP + 12, FLOOR);
  if (tool === 'pet' && kittyHit(x, y)) { kitty.nap = false; mew(kitty); bit('<3', x, y - 20, '#FFFFFF', -30, 1.3); if (kitty.mode !== 'riding' && kitty.vy === 0) kitty.vy = -75; }
  else if (tool === 'pet') { const s = sharkAt(x, y); if (!s && onCastle(x, y)) knock(x, y, kittyCome); if (s) { p.kind = 'pet'; p.shark = s; selected = s; flashUntil = 0; s.petting = .5; } }
  else if (tool === 'feed') {
    wakeAll();
    const castle = !man && onCastle(x, y) && knock(x, y, () => dropMan(W / 2, TOP + 70));
    if (castle || man) { /* busy */ }
    else if (++pinches > 3 && Math.random() < STICKMAN_ODDS) dropMan(x, py);
    else if (sharks.every(s => s.belly > BELLY_MAX - 1)) say('ya están llenos por ahora');
    else for (let i = 0; i < 2 && food.length < 14; i++) food.push({ x: x + rnd(-9, 9), y: py + rnd(-5, 5), s: pick(['*', '.', ',']), t: 0, p: rnd(0, 6), rest: 0 });
  } else if (tool === 'laser') { const s = !hers && sharkAt(x, y); if (s) say(about(s), 4); p.kind = 'laser'; laser.on = true; laser.x = x; laser.y = py; }
  else if (tool === 'bubble') {
    wakeAll();
    const b = bubbles.find(b => Math.hypot(b.x - x, b.y - y) < 26);
    if (b) pop(b); else if (bubbles.length < 6) bubbles.push({ x: clamp(x, 16, W - 16), y: Math.max(py, TOP + 60), age: 0, p: rnd(0, 6) });
  } else if (tool === 'ball' && Math.hypot(ball.x - x, ball.y - y) < 42) { p.kind = 'ball'; ball.held = true; ball.vx = ball.vy = 0; wakeAll(); }
});
cv.addEventListener('pointermove', e => {
  if (!pointer) { if (tool === 'laser' && e.pointerType === 'mouse' && sharks.length) { laser.on = true; laser.x = e.clientX; laser.y = clamp(e.clientY, TOP + 12, FLOOR); } return; }
  const p = pointer; if (e.pointerId !== p.id) return;
  const x = e.clientX, y = e.clientY, d = Math.hypot(x - p.x, y - p.y), now = performance.now(), dt = Math.max(8, now - p.t) / 1000;
  if (p.kind === 'egg' && clutch) { if (eggAt(x, y) === clutch.chosen) rubEgg(Math.min(d, 60)); }
  else if (p.kind === 'pet') {
    const s = p.shark;
    if (hits(s, x, y, 22)) {
      s.petting = .6; s.rub += d;
      if (s.rub > 55) { s.rub = 0; bit('<3', x + rnd(-10, 10), y - 14, COLORS[s.color], -32, 1.3, rnd(-10, 10)); }
      if (s.petCool <= 0 && d > 2) { s.petCool = 5; grow(s, 1); }
    }
  } else if (p.kind === 'laser') { laser.x = x; laser.y = clamp(y, TOP + 12, FLOOR); }
  else if (p.kind === 'ball' && ball) {
    ball.x = clamp(x, 16, W - 16); ball.y = clamp(y, TOP + 16, FLOOR - 10);
    ball.vx = ball.vx * .5 + clamp((x - p.x) / dt, -750, 750) * .5; ball.vy = ball.vy * .5 + clamp((y - p.y) / dt, -750, 750) * .5;
  }
  p.x = x; p.y = y; p.t = now;
});
function lift(e) {
  if (e.type === 'pointerleave') { if (!pointer) laser.on = false; return; }
  if (!pointer || e.pointerId !== pointer.id) return;
  if (pointer.kind === 'laser') laser.on = false;
  if (pointer.kind === 'ball' && ball) { ball.held = false; if (performance.now() - pointer.t > 120) ball.vx = ball.vy = 0; }
  if (pointer.kind === 'egg') save();
  if (pointer.kind === 'bottle' && e.type === 'pointerup' && onBottle(e.clientX, e.clientY)) { pointer = null; return setTimeout(openBottle, 0); }
  pointer = null;
}
for (const t of ['pointerup', 'pointercancel', 'pointerleave']) cv.addEventListener(t, lift);
document.querySelectorAll('#tools button').forEach(b => b.onclick = () => setTool(b.dataset.tool));
function setNight(n, auto) {
  night = n; phaseLeft = PHASE_SECONDS;
  for (const s of sharks) s.awake = 0;
  showPhase(); save(!auto);
}
function showPhase() { $('day').setAttribute('aria-pressed', !night); $('night').setAttribute('aria-pressed', night); }
$('day').onclick = () => { if (night) setNight(false); };
$('night').onclick = () => { if (!night) setNight(true); };
$('status').onclick = () => { if ($('status').className === 'named' && selected) askName(selected); };
$('help').onclick = () => {
  const own = ['acariciar: frota un tiburón', 'comida: toca el agua', 'láser: mantén y arrastra', 'burbuja: toca para soplar una, tócala para poncharla', 'pelota: agárrala y lánzala', 'la comida, las caricias y los juegos los hacen crecer. cuando todos crecen un poco, llegan huevos nuevos.', 'en el tanque 1 caben 5. en los otros, 4.', 'toca su nombre para cambiarlo.', 'las botellas que ya abriste se guardan en "botellas".', ...(all?.nota || [])];
  const his = ['láser: mantén y arrastra', 'pelota: agárrala y lánzala', 'toca un tiburón para ver quién es.', 'botella: escribe un mensaje y lo encuentro flotando la próxima vez que entre.', 'aquí yo los cuido. tú solo juegas con ellos.'];
  $('helpText').replaceChildren(...(hers ? own : his).map(t => Object.assign(document.createElement('p'), { textContent: t }))); $('helpBox').showModal();
};
$('closeHelp').onclick = () => $('helpBox').close();
[...$('tanks').querySelectorAll('[aria-label^=tanque]')].forEach((b, i) => { b.onclick = () => { if (!all || i === now_) return; if (hers) save(false); fill(i); }; });
$('home').onclick = async () => { if (dirty || sending) { $('home').textContent = 'guardando…'; await Promise.race([Promise.resolve(sending).then(() => send()), new Promise(k => setTimeout(k, 4000))]); } location.href = './'; };

/* ---------- loop ---------- */
let last = 0, DT = 0, saveIn = 10;
function step(dt) {
  DT = dt; T += dt;
  phaseLeft -= dt; if (phaseLeft <= 0) setNight(!night, true);
  dark += ((night ? 1 : 0) - dark) * Math.min(1, dt * 1.6);
  if (laser.on) wakeAll();
  moveToys(dt); moveMan(dt); for (const s of sharks) moveShark(s, dt); moveKitty(dt);
  saveIn -= dt; if (saveIn < 0) { saveIn = 10; save(false); if (dirty && T - sentAt > REMOTE_EVERY) send(); }
}
function loop(now) {
  step(clamp((now - last) / 1000, 0, .05)); last = now;
  draw(); words(); requestAnimationFrame(loop);
}
function start() {
  night = !!all.night; phaseLeft = clamp(+all.phaseLeft || PHASE_SECONDS, 1, PHASE_SECONDS); dark = night ? 1 : 0; sentAt = 0;
  if (!hers) {
    for (const b of [...$('tools').children]) if (!['laser', 'ball'].includes(b.dataset.tool)) b.remove();
    if (gh) $('tools').append(el('button', { onclick: writeBottle }, el('b', { textContent: '[~]=' }), 'botella'));
  }
  getMail();
  showPhase(); fill(0); if (!hers) say('yo los cuido. tú juega con ellos', 4);
  addEventListener('resize', layout); document.fonts?.ready.then(() => cache.clear());
  requestAnimationFrame(t => { last = t; loop(t); });
}
const leave = () => { if (!hers || !all) return; save(false); if (!sending) send(true); };
addEventListener('pagehide', leave);
document.addEventListener('visibilitychange', async () => {
  if (document.hidden) return leave(); if (!all || !gh) return; getMail(); if (dirty || sending) return;
  try { const d = await fetchTank(); if (d.sha !== sha && !dirty) { sha = d.sha; all = d.all; fill(now_); } } catch {}   // someone else, or another device of hers, saved meanwhile
});
addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
open_();
if (!CFG.demo) Store.keepFresh(() => all && !pointer && !sending && !document.querySelector('dialog[open]'), () => location.reload());
