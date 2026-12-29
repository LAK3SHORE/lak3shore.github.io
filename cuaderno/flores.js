// A bouquet drawn with characters, turning in 3D. The words come from the private notebook.
(() => {
const SPIN = .35, TILT = .3, CAM = 4, PIVOT = .2, STEM = 70;
const YELLOW = [136, 178, 214, 220, 226, 229], RED = [88, 131, 167, 174, 210, 217], BLUE = [67, 74, 110, 117, 153, 195], PINK = [125, 162, 168, 205, 211, 218, 225];
const CENTER = [52, 58, 94, 130, 136], GREEN = [22, 28, 28, 34, 35, 71, 77, 114], PAPER = [101, 144, 187, 223, 230, 231], RIBBON = [88, 125, 161, 197, 204, 211];
const WORDS = [161, 168, 205, 211, 218, 225, 218, 211, 205, 168], SHADE = '.:-=+*%@', PETAL = '+*#%', CARN = '%#&@';
const L = (v => { const n = Math.hypot(...v); return v.map(x => x / n); })([-.45, .6, .66]);
const T = ['tulip', BLUE], P = ['carnation', PINK], R = ['carnation', RED], Y = ['lily', YELLOW];
const HEADS = [T, P, R, Y, R, Y, T, P, P, Y, T, P, Y, R, P, Y, R, P, P, R, R, T, R, P, Y, R];
const BUILD = { base: 4, lead: .9, grow: 1.2, stagger: .92, gap: 1.5, extras: 4, ramp: 2 };

// Same random numbers as Python's random.Random(seed), so the bouquet comes out identical.
function twister(seed) {
  const m = new Uint32Array(624); let i = 624;
  m[0] = 19650218; for (let k = 1; k < 624; k++) m[k] = Math.imul(1812433253, m[k - 1] ^ m[k - 1] >>> 30) + k;
  let a = 1; for (let k = 624; k; k--) { m[a] = (m[a] ^ Math.imul(m[a - 1] ^ m[a - 1] >>> 30, 1664525)) + seed; if (++a > 623) { m[0] = m[623]; a = 1; } }
  for (let k = 623; k; k--) { m[a] = (m[a] ^ Math.imul(m[a - 1] ^ m[a - 1] >>> 30, 1566083941)) - a; if (++a > 623) { m[0] = m[623]; a = 1; } }
  m[0] = 0x80000000;
  const next = () => {
    if (i > 623) { for (let k = 0; k < 624; k++) { const y = m[k] & 0x80000000 | m[(k + 1) % 624] & 0x7fffffff; m[k] = m[(k + 397) % 624] ^ y >>> 1 ^ (y & 1 ? 0x9908b0df : 0); } i = 0; }
    let y = m[i++]; y ^= y >>> 11; y ^= y << 7 & 0x9d2c5680; y ^= y << 15 & 0xefc60000; return (y ^ y >>> 18) >>> 0;
  };
  const random = () => ((next() >>> 5) * 67108864 + (next() >>> 6)) / 9007199254740992;
  return { random, uniform: (a, b) => a + (b - a) * random() };
}
const norm = v => { const n = Math.sqrt(v[0] ** 2 + v[1] ** 2 + v[2] ** 2) || 1; return v.map(x => x / n); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const { sin, cos, abs, trunc, sqrt, min, max, PI, atan2 } = Math, TAU = 2 * PI, mod1 = x => x - Math.floor(x), lim = b => min(.999, max(0, b));

function buildScene() {
  const rnd = twister(21), hr = twister(21), pts = [], N = HEADS.length, golden = PI * (3 - sqrt(5)), neck = [0, -.12, 0];
  const put = (x, y, z, nx, ny, nz, pal, tone, two, ch) => pts.push({ x, y, z, nx, ny, nz, pal, tone, two, ch });
  const heads = HEADS.map((_, i) => { const el = (88 - 60 * sqrt(i / (N - 1))) * PI / 180, az = i * golden, d = [cos(el) * cos(az), sin(el), cos(el) * sin(az)], k = .64 * hr.uniform(.92, 1.05); return [[d[0] * k, .12 + d[1] * k, d[2] * k], norm(d)]; });
  const flowers = heads.map(([p, ax], i) => {
    const b = p.map((v, k) => v - .03 * ax[k]);
    for (let j = 0; j < STEM; j++) { const t = j / (STEM - 1); put(...b.map((v, k) => v + (neck[k] - v) * t), ax[0], 0, ax[2], GREEN, -.15, true); }
    const [kind, pal] = HEADS[i], r = kind === 'tulip' ? .09 : kind === 'lily' ? hr.uniform(.115, .125) : hr.uniform(.1, .11);
    return { p, kind, pal, n: 16, r, seed: hr.uniform(0, 6.28) };
  });
  for (let i = 0; i < 28; i++) rnd.random();
  for (let i = 0; i < 8; i++) {
    const a = (i + .4) / 8 * 2 * PI, c = cos(a), s = sin(a), d = norm([c, .15, s]), side = [-s, 0, c], n = norm(cross(side, d));
    for (let ti = 0; ti < 32; ti++) for (let wi = -5; wi < 6; wi++) { const t = ti / 31, w = wi / 5, q = .025 * w * w, m = .07 * sin(PI * t) * w;
      put(.26 * c + d[0] * .3 * t + side[0] * m + n[0] * q, .3 + d[1] * .3 * t - .1 * t * t + n[1] * q, .26 * s + d[2] * .3 * t + side[2] * m + n[2] * q, ...n, GREEN, wi ? 0 : -.25, true); }
  }
  const y0 = -.2, y1 = .3, r0 = .06, r1 = .36, k = (r1 - r0) / (y1 - y0);
  for (let i = 0; i < 50; i++) { const t = i / 49, r = r0 + (r1 - r0) * t, count = max(8, trunc(170 * r));
    for (let j = 0; j < count; j++) { const ph = (j + rnd.random()) / count * 2 * PI, c = cos(ph), s = sin(ph); put(r * c, y0 + (y1 - y0) * t + (t > .9 ? .03 * sin(9 * ph) : 0), r * s, ...norm([c, -k, s]), PAPER, .3 * (abs(sin(5 * ph)) - .6), false); } }
  for (let i = 0; i < 7; i++) { const a = i / 7 * 2 * PI; for (let j = 0; j < 40; j++) { const t = j / 39, m = 1 + 1.2 * t; put(.025 * cos(a) * m, -.2 - .3 * t, .025 * sin(a) * m, cos(a), 0, sin(a), GREEN, -.1, true); } }
  const by = -.12, br = r0 + k * (by - y0) + .01, kz = br + .01;
  for (let j = 0; j < 90; j++) { const ph = j / 90 * 2 * PI; for (const dy of [-.012, 0, .012]) put(br * cos(ph), by + dy, br * sin(ph), cos(ph), 0, sin(ph), RIBBON, 0, false); }
  for (const sd of [-1, 1]) {
    for (let j = 0; j < 70; j++) { const a = j / 70 * 2 * PI, o = .07 + .07 * cos(a), lx = sd * o, ly = .04 * sin(a) + .02 * o / .14; for (const f of [1, .7]) put(lx * f, by + ly * f, kz + .01, sd * .3, .2, .93, RIBBON, .1, true); }
    for (let j = 0; j < 30; j++) { const t = j / 29; put(sd * .06 * t, by - .15 * t, kz + .015, sd * .2, 0, .98, RIBBON, -.05 + .05 * sin(t * 9), true); }
  }
  for (const dx of [-.01, 0, .01]) put(dx, by, kz + .02, 0, 0, 1, RIBBON, .2, true, '@');
  const babies = Array.from({ length: 90 }, () => { const a = rnd.random() * 2 * PI, el = rnd.uniform(.3, 1.4), r = rnd.uniform(.4, .58); return [r * cos(a) * cos(el), .12 + r * sin(el), r * sin(a) * cos(el), rnd.uniform(0, 6.28)]; });
  const sparks = Array.from({ length: 30 }, () => { const a = rnd.random() * 2 * PI, r = rnd.uniform(.75, .95); return [r * cos(a), rnd.uniform(-.3, 1), r * sin(a), rnd.uniform(0, 6.28), rnd.uniform(1.5, 4)]; });
  return { pts, flowers, babies, sparks };
}

// One frame as two grids: a character and a color for every cell.
function render(sc, t, cols, rows, ang, build) {
  const size = cols * rows, chars = new Array(size).fill(' '), colors = new Uint8Array(size), zb = new Float64Array(size).fill(-1e9), vr = rows - 2;
  const scale = max(1, min((vr - 2) / 1.45, (cols - 2) / 2.7)), sx = scale * 2, cx = cols / 2, cy = 1 + .78 * scale, ca = cos(ang), sa = sin(ang), ct = cos(TILT), st = sin(TILT);
  const proj = (x, y, z) => { const xr = x * ca - z * sa, zr = x * sa + z * ca, yp = y - PIVOT, yt = yp * ct - zr * st, zt = yp * st + zr * ct, f = CAM / (CAM - zt); return [cx + xr * f * sx, cy - yt * f * scale, zt, f]; };
  const plot = (c, r, z, ch, col) => { if (r >= 0 && r < vr && c >= 0 && c < cols) { const i = r * cols + c; if (z > zb[i]) { zb[i] = z; chars[i] = ch; colors[i] = col; } } };
  const tint = (pal, b) => pal[trunc(b * pal.length)], petal = b => PETAL[trunc(b * 4)], stems = sc.flowers.length * STEM, top = build ? -.52 + .95 * build.base : 0;
  sc.pts.forEach((p, i) => {
    if (build) { if (i < stems) { if (i % STEM < (STEM - 1) * (1 - build.heads[trunc(i / STEM)][0])) return; } else if (p.y > top) return; }
    const [c, r, z] = proj(p.x, p.y, p.z), nx = p.nx * ca - p.nz * sa, nz = p.nx * sa + p.nz * ca; let dot = nx * L[0] + (p.ny * ct - nz * st) * L[1] + (p.ny * st + nz * ct) * L[2];
    if (p.two && dot < 0) dot = -dot * .55;
    const b = lim(.25 + .75 * max(0, dot) + p.tone); plot(trunc(c), trunc(r), z, p.ch || SHADE[trunc(b * 8)], tint(p.pal, b));
  });
  sc.flowers.forEach((fl, fi) => {
    const grow = build ? build.heads[fi][1] : 1; if (grow <= 0) return;
    const rad = fl.r * grow, [fx, fy, z, f] = proj(...fl.p), rx = rad * f * sx, ry = rad * f * scale, dim = -.4 * (1 - min(1, max(0, (z + .6) / 1.2))), rot = fl.seed + ang * .7 + 1.2 * (1 - min(1, grow)), { kind, pal } = fl;
    for (let row = trunc(fy - ry) - 1; row < trunc(fy + ry) + 2; row++) { const dy = (row + .5 - fy) / ry;
      for (let col = trunc(fx - rx) - 1; col < trunc(fx + rx) + 2; col++) { const dx = (col + .5 - fx) / rx;
        if (kind === 'tulip') {
          const v = (1 - dy) / 2; if (v < 0 || v > 1) continue; const hw = .62 * sin(PI * .5 * min(1, v * 1.5 + .05)); if (hw <= 0 || abs(dx) > hw) continue;
          const xn = dx / hw; if (v > .72 + .28 * cos(1.5 * PI * xn) ** 2) continue;
          const b = lim(.55 - .3 * xn + .1 * v + (abs(abs(xn) - .33) < .12 && v > .3 ? -.25 : 0) + dim); plot(col, row, z + .03, petal(b), tint(pal, b)); continue;
        }
        const s = sqrt(dx * dx + dy * dy); if (s > 1) continue;
        if (kind === 'carnation') {
          const ph = atan2(dy, dx), reach = .85 + .15 * abs(sin(fl.n * ph + rot)); if (s > reach) continue;
          const edge = s > reach - .14, layer = mod1(2.6 * s + .18 * sin(7 * ph + rot)) < .3 && s > .12, b = lim(.7 - .2 * dx - .25 * dy + dim - (edge ? .32 : layer ? .22 : 0));
          plot(col, row, z + .04 * (1 - s), edge ? (abs(dy) > 1.6 * abs(dx) ? '~' : dx < 0 ? '{' : '}') : CARN[trunc(b * 4)], tint(pal, b)); continue;
        }
        if (s < .2) { const b = lim(.6 - .3 * dx - .3 * dy + dim); plot(col, row, z + .06, ":'."[(((col * 7 + row * 3) % 3) + 3) % 3], tint(CENTER, b)); continue; }
        const a = 3 * (atan2(dy, dx) + rot); if (s > .2 + .8 * abs(cos(a)) ** 1.6) continue;
        const b = lim(.66 - .22 * dx - .28 * dy + .1 * s + (abs(a - Math.round(a / PI) * PI) < .13 && s > .25 ? -.3 : 0) + dim); plot(col, row, z + .04 * (1 - s), petal(b), tint(pal, b));
      } }
  });
  const some = (a, k) => build ? a.slice(0, trunc(a.length * build.extras)) : a;
  for (const [x, y, z, ph] of some(sc.babies)) { const [c, r, d] = proj(x, y, z), star = sin(t * 2 + ph) > .6; plot(trunc(c), trunc(r), d + .02, star ? '*' : '·', star ? 231 : 255); }
  for (const [x, y, z, ph, v] of some(sc.sparks)) { const [c, r, d] = proj(x, y, z), w = sin(t * v + ph); if (w > 0) plot(trunc(c), trunc(r), d, w > .85 ? '*' : w > .4 ? '+' : '·', w > .85 ? 231 : w > .4 ? 225 : 218); }
  return { chars, colors };
}
function plan(flowers) {
  const at = new Array(flowers.length).fill(0); let t = BUILD.base;
  for (const kind of ['carnation', 'lily', 'tulip']) { const g = flowers.map((_, i) => i).filter(i => flowers[i].kind === kind).sort((a, b) => flowers[a].p[1] - flowers[b].p[1]); g.forEach((i, k) => { at[i] = t + k * BUILD.stagger; }); t = at[g.at(-1)] + BUILD.lead + BUILD.grow + BUILD.gap; }
  return { at, end: t + BUILD.extras };
}
const open = x => { x = min(1, max(0, x)); return 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2; };
// t counts from the start of the build.
function stage(sc, pl, t) {
  if (t < pl.end) { const extras = min(1, max(0, (t - (pl.end - BUILD.extras)) / BUILD.extras)); return { ang: 0, words: extras, build: { base: min(1, t / BUILD.base), extras, heads: pl.at.map(s => [min(1, max(0, (t - s) / BUILD.lead)), t > s + BUILD.lead ? open((t - s - BUILD.lead) / BUILD.grow) : 0]) } }; }
  const s = t - pl.end; return { ang: s < BUILD.ramp ? SPIN * s * s / (2 * BUILD.ramp) : SPIN * (s - BUILD.ramp / 2), words: 1, build: null };
}
const CUBE = [0, 95, 135, 175, 215, 255], rgb = n => { if (n > 231) { const g = 8 + (n - 232) * 10; return `rgb(${g},${g},${g})`; } n -= 16; return `rgb(${CUBE[trunc(n / 36)]},${CUBE[trunc(n / 6) % 6]},${CUBE[n % 6]})`; };
const INK = Array.from({ length: 256 }, (_, n) => n < 16 ? '#fff' : rgb(n));

function paint(cv, g, cols, rows, cell) {
  const dpr = min(3, devicePixelRatio || 1), w = Math.round(cols * cell * dpr), hh = Math.round(rows * cell * 2 * dpr), x = cv.getContext('2d');
  if (cv.width !== w || cv.height !== hh) { cv.width = w; cv.height = hh; cv.style.width = cols * cell + 'px'; cv.style.height = rows * cell * 2 + 'px'; }
  x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, cols * cell, rows * cell * 2); x.font = `600 ${cell * 1.78}px ui-monospace, Menlo, Consolas, monospace`; x.textAlign = 'center'; x.textBaseline = 'middle';
  let last = -1; for (let i = 0; i < g.chars.length; i++) { const ch = g.chars[i]; if (ch === ' ') continue; if (g.colors[i] !== last) x.fillStyle = INK[last = g.colors[i]]; x.fillText(ch, (i % cols + .5) * cell, (trunc(i / cols) + .5) * cell * 2); }
}
let scene, thePlan; const ready = () => { scene ??= buildScene(); thePlan ??= plan(scene.flowers); };
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// The small window: the finished bouquet, turning slowly. It rests while it is off screen.
let small, smallAt = 0;
function preview() {
  if (small) return small; ready(); small = document.createElement('canvas'); small.setAttribute('aria-hidden', 'true');
  const loop = now => {
    requestAnimationFrame(loop); if (!small.isConnected || document.hidden || document.querySelector('dialog[open]') || now - smallAt < 80) return;
    const r = small.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return;
    if (still() && small.dataset.on) return; smallAt = now; small.dataset.on = 1; const t = still() ? 0 : now / 1000; paint(small, render(scene, t, 74, 40, t * SPIN), 74, 40, 2.7);
  }; requestAnimationFrame(loop); return small;
}

// Full screen: the typed lines, the bouquet growing flower by flower, then turning.
function show({ intro = [], mensaje = '' }) {
  ready(); const el = (t, c, x = '') => { const e = document.createElement(t); e.className = c; e.textContent = x; return e; };
  const d = el('dialog', 'ramo'), cv = el('canvas', ''), lines = el('div', 'typed'), words = el('p', 'words-r'), bye = el('button', '', 'volver'), skip = el('button', '', 'saltar'), bar = el('div', 'rbar');
  d.setAttribute('aria-label', 'Ramo de flores'); cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Un ramo de flores dibujado con letras, girando'); bar.append(bye, skip); d.append(bar, lines, cv, words); document.body.append(d);
  const ps = intro.map(x => { const p = el('p', ''); p.setAttribute('aria-label', x); lines.append(p); return p; }), spans = []; let t = .4;
  intro.forEach((x, i) => { if (i) t += .9; spans.push([t, t + [...x].length * .06]); t = spans[i][1]; });
  const introEnd = intro.length ? t + 2.8 : 0, letters = [...mensaje].map(c => { const s = el('span', '', c); s.style.visibility = 'hidden'; return s; }); words.setAttribute('aria-label', mensaje); words.append(...letters);
  let t0 = performance.now(), live = true, prev = 0; if (still()) t0 -= (introEnd + thePlan.end) * 1000;
  skip.onclick = () => { const s = (performance.now() - t0) / 1000; t0 -= ((s < introEnd ? introEnd : introEnd + thePlan.end) - s) * 1000; };
  bye.onclick = () => d.close(); d.addEventListener('close', () => { live = false; document.documentElement.classList.remove('dark'); d.remove(); });
  document.documentElement.classList.add('dark'); d.showModal(); skip.focus({ preventScroll: true });
  const loop = now => {
    if (!live) return; requestAnimationFrame(loop); if (document.hidden || now - prev < 40) return; prev = now;
    const s = max(0, (now - t0) / 1000), typing = s < introEnd; lines.hidden = !typing; cv.hidden = words.hidden = typing;
    if (typing) { let cur = -1; ps.forEach((p, i) => { if (s >= spans[i][0]) cur = i; }); ps.forEach((p, i) => { const n = s < spans[i][0] ? 0 : trunc((s - spans[i][0]) / .06); p.textContent = s > introEnd - .6 ? '' : [...intro[i]].slice(0, n).join('') + (i === cur ? (trunc(s * 2.5) % 2 ? '\u00a0' : '_') : ''); }); return; }
    const st = stage(scene, thePlan, s - introEnd), cell = min(d.clientWidth / 88, (d.clientHeight - 170) / 116), cols = trunc(min(d.clientWidth / cell, 130)), rows = 58;
    skip.hidden = !st.build; paint(cv, render(scene, s, cols, rows, still() ? 0 : st.ang, st.build), cols, rows, cell);
    const n = trunc(letters.length * st.words), k = still() ? 0 : trunc(s * 6); letters.forEach((e, i) => { e.style.visibility = i < n ? '' : 'hidden'; e.style.color = INK[WORDS[(i + k) % 10]]; });
  }; requestAnimationFrame(loop);
}
window.Ramo = { preview, show, _: { buildScene, render, plan, stage } };
})();
