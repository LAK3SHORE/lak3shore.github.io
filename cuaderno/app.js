{
const { ls, Fail } = Store;
const $ = s => document.querySelector(s);
const app = $('#app'), nav = $('#nav'), fab = $('#fab'), sheet = $('#sheet'), toastBox = $('#toast');
let store, db, me = ls.get('me'), page = 'inicio', tab = 'deseos', photo = null, busy = false, asleep = false, postId = null, month = null, moodDay = null, blogTop = 0;
const other = () => me === 'ella' ? 'el' : 'ella';
const name = w => db.nombres[w];
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// Builds elements. Text always goes in as text, never as HTML.
function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'c') e.style.setProperty('--c', v);
    else if (k === 'style') e.style.cssText += ';' + v;
    else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...kids.flat(9).filter(k => k != null && k !== false)); return e;
}
const ICON = {
  mix: 'M2 5h4l8 10h4M2 15h4l2-2.500M12 7.500 14 5h4M15.500 2.500 18 5l-2.500 2.500M15.500 12.500 18 15l-2.500 2.500', plus: 'M10 4v12M4 10h12',
  go: 'M7 13l6-6M8 7h5v5', x: 'M5 5l10 10M15 5 5 15', back: 'M12 5l-5 5 5 5', next: 'M8 5l5 5-5 5', minus: 'M5 10h10', size: 'M12 4h4v4M16 4l-5 5M8 16H4v-4M4 16l5-5', board: 'M4 4h5v5H4zM11 4h5v5h-5zM4 11h5v5H4zM13.500 11v5M11 13.500h5', bell: 'M4 14h12l-1.500-2.500V9a4.500 4.500 0 0 0-9 0v2.500zM8.500 16.800h3', cal: 'M3 5h14v12H3zM3 9h14M7 3v4M13 3v4', note: 'M7.500 15.500V5l8-1.500v10M7.500 15.500a2.200 2.200 0 1 1-4.400 0 2.200 2.200 0 0 1 4.400 0zM15.500 13.500a2.200 2.200 0 1 1-4.400 0 2.200 2.200 0 0 1 4.400 0z', gear: 'M3 6h8M15 6h2M3 14h2M9 14h8M13 4v4M7 12v4',
};
function icon(n) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path');
  for (const [k, v] of Object.entries({ viewBox: '0 0 20 20', width: 20, height: 20, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, v);
  p.setAttribute('d', ICON[n]); s.append(p); return s;
}
function img(path, props = {}) {
  const e = h('img', { alt: '', decoding: 'async', ...props });
  if (path) store.url(path).then(u => { e.src = u; }, () => { if (e.classList.contains('stk')) e.remove(); else e.alt = 'No se pudo abrir la foto'; });
  return e;
}
const stk = (slot, props) => db.stickers[slot] && img('stickers/' + db.stickers[slot], { className: 'stk', ...props });

// Dates are plain local days, "2026-12-28".
const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const num = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
const since = s => num(day()) - num(s);
const nice = (s, long) => new Date(num(s) * 864e5).toLocaleDateString('es-MX', { timeZone: 'UTC', day: 'numeric', month: 'long', ...(long || s.slice(0, 4) !== day().slice(0, 4) ? { year: 'numeric' } : {}) });
const isDay = s => /^\d{4}-\d{2}-\d{2}$/.test(s);
function ago(t) {
  const m = Math.max(0, Math.round((Date.now() - t) / 6e4)); if (m < 2) return 'ahorita';
  if (m < 60) return `hace ${m} min`; const n = since(day(new Date(t))); if (n === 0 || m < 720) return `hace ${Math.round(m / 60)} h`;
  return n === 1 ? 'ayer' : n < 7 ? `hace ${n} días` : nice(day(new Date(t)));
}

let toastT;
function toast(t) { toastBox.textContent = t; toastBox.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => toastBox.classList.remove('on'), 2600); (sheet.open ? sheet : document.body).append(toastBox); }
const WHY = { net: 'Sin conexión. No se guardó nada.', key: 'La llave ya no funciona. Hay que renovarla.', limit: 'GitHub pidió una pausa. Intenta en unos minutos.', conflict: 'Guardamos al mismo tiempo. Intenta otra vez.', missing: 'No encontré el cuaderno.' };
const why = e => WHY[e.kind] || 'Algo falló. Intenta otra vez.';
async function save(what, fn, ok = 'Guardado') {
  if (busy) return false; busy = true;
  try { db = await store.change(what, fn); draw(); if (ok) toast(ok); return true; }
  catch (e) { if (!e.kind) console.error(e); toast(why(e)); return false; } finally { busy = false; }
}
const add = (list, item) => d => { d[list] ??= []; if (!d[list].some(x => x.id === item.id)) d[list].unshift(item); };
const drop = (list, id) => d => { d[list] = d[list].filter(x => x.id !== id); };

// Bottom sheet
function open(title, ...body) {
  sheet.replaceChildren(h('div', { className: 'shead' }, h('h2', { id: 'sheet-t' }, title), h('button', { className: 'x', ariaLabel: 'Cerrar', onclick: () => sheet.close() }, icon('x'))), ...body.flat(9).filter(Boolean));
  if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0;
}
sheet.addEventListener('close', () => { document.body.append(toastBox); sheet.replaceChildren(); });
sheet.addEventListener('click', e => { if (e.target === sheet && !sheet.querySelector('form')) sheet.close(); });
const field = (label, el, hint) => h('label', { className: 'f' }, label && h('span', {}, label), el, hint && h('small', {}, hint));
// Remembers unsent text on this phone in case the app closes.
function draft(key, el) { el.value = ls.get('d:' + key) || ''; el.addEventListener('input', () => ls.set('d:' + key, el.value || null)); return el; }
function form(button, run, ...body) {
  const err = h('p', { className: 'err', role: 'alert' }), b = h('button', { className: 'pri', type: 'submit' }, button);
  return h('form', { noValidate: true, onsubmit: async e => {
    e.preventDefault(); if (b.disabled) return; err.textContent = ''; b.disabled = true; b.textContent = 'Guardando…';
    try { const r = await run(); if (r === true) sheet.close(); else if (typeof r === 'string') err.textContent = r; }
    catch (x) { if (!x.kind) console.error(x); err.textContent = why(x); } finally { b.disabled = false; b.textContent = button; }
  } }, ...body, err, b);
}
// Deleting takes two taps.
function del(what, run) {
  const b = h('button', { type: 'button', onclick: () => { if (b.dataset.on) return run(); b.dataset.on = 1; b.textContent = '¿Seguro? Toca otra vez'; setTimeout(() => { delete b.dataset.on; b.textContent = what; }, 3000); } }, what); return b;
}

// The "···" menu: a small list next to the button that opened it.
let pop = null;
const closePop = () => { pop?.remove(); pop = null; };
document.addEventListener('pointerdown', e => { if (pop && !pop.contains(e.target) && !e.target.closest('.more')) closePop(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closePop(); });
function more(what, ...items) {
  const dots = h('span', { className: 'dots', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'));
  const b = h('button', { className: 'more', ariaLabel: `Opciones de ${what}`, onclick: () => {
    const was = pop?.owner === b; closePop(); if (was) return;
    pop = h('div', { className: 'pop' }, items.filter(Boolean)); pop.owner = b; document.body.append(pop);
    const r = b.getBoundingClientRect(), up = r.bottom + pop.offsetHeight + 90 > innerHeight;
    pop.style.left = Math.max(10, Math.min(innerWidth - pop.offsetWidth - 10, r.right - pop.offsetWidth)) + 'px';
    pop.style.top = scrollY + (up ? r.top - pop.offsetHeight + 4 : r.bottom - 4) + 'px'; pop.firstChild.focus({ preventScroll: true });
  } }, dots); return b;
}
const item = (t, run) => h('button', { type: 'button', onclick: () => { closePop(); run(); } }, t);
const kill = (what, list, id, after) => del('Borrar', async () => { closePop(); if (await save('Borra ' + what, drop(list, id), 'Borrado')) after?.(); });
const look = (path, alt) => open('Foto', img(path, { alt, className: 'big' }));

// Photos are made smaller and lose their location data before they leave the phone.
async function shrink(file, top = 1600) {
  const url = URL.createObjectURL(file);
  try {
    const i = new Image(); i.src = url; await i.decode();
    const s = Math.min(1, top / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(i.naturalWidth * s); c.height = Math.round(i.naturalHeight * s);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height);
    return await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('blob')), 'image/jpeg', .84));
  } finally { URL.revokeObjectURL(url); }
}
function picker(many, hint) {
  const files = [], thumbs = h('div', { className: 'thumbs' }), id = 'f' + newId(); let job = Promise.resolve();
  const input = h('input', { type: 'file', accept: 'image/*', multiple: many, id, className: 'file', onchange: () => {
    const picked = [...input.files].slice(0, 12); input.value = '';
    job = job.then(async () => {
      for (const f of picked) try { const blob = await shrink(f); if (!many) files.length = 0; files.push({ blob, src: URL.createObjectURL(blob) }); show(); } catch { toast('Una de las fotos no se pudo abrir'); }
    });
  } }), btn = h('label', { htmlFor: id, className: 'pick' });
  function show() {
    btn.replaceChildren(icon('plus'), many ? (files.length ? 'Agregar más' : 'Agregar fotos') : (files.length ? 'Cambiar foto' : 'Agregar foto'));
    thumbs.hidden = !files.length;
    thumbs.replaceChildren(...files.map((f, i) => h('span', {}, h('img', { src: f.src, alt: 'Foto elegida' }), h('button', { type: 'button', className: 'x', ariaLabel: 'Quitar esta foto', onclick: () => { files.splice(i, 1); show(); } }, icon('x')))));
  }
  const el = h('div', { className: 'stack', style: 'gap:8px' }, thumbs, h('div', {}, input, btn), hint && h('small', {}, hint)); show();
  // A photo that already went up is not sent again if a later step fails.
  el.send = async dir => { for (const f of files) f.path ??= await store.upload(`${dir}/${Date.now()}-${Math.random().toString(36).slice(2, 6)}.jpg`, f.blob); return files.map(f => f.path); };
  el.ready = () => job; el.count = () => files.length; return el;
}

const PAGES = { inicio: ['Inicio', home], blog: ['Blog', blog], notitas: ['Notitas', notes], listas: ['Listas', lists], agenda: ['Agenda', agenda], daily: ['Daily post', daily], post: ['Post', post], animo: ['Ánimo', moods] };
const HOME = { daily: 'inicio', animo: 'inicio', post: 'blog' };   // the tab that each inner page belongs to
const THEME = { blog: 'azul', agenda: 'azul', notitas: 'morado', listas: 'verde' };
const WATCH = { blog: 'blog', notitas: 'notas', listas: 'listas', agenda: 'agenda' };
const newest = k => Math.max(0, ...(db[k] || []).filter(x => x.de === other()).map(x => x.t));
function draw() {
  if (!db || !me) return; closePop();
  if (page === 'post' && !db.blog.some(x => x.id === postId)) page = 'blog';
  const own = HOME[page] || page; document.documentElement.dataset.tema = THEME[own] || 'rosa';
  $('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--page').trim());
  if (WATCH[page]) ls.set('seen:' + page, String(newest(WATCH[page])));
  app.replaceChildren(...PAGES[page][1]().flat(9).filter(Boolean));
  nav.hidden = !!edit;
  nav.replaceChildren(...['inicio', 'blog', 'notitas', 'listas', 'agenda'].map(p => {
    const fresh = WATCH[p] && p !== page && newest(WATCH[p]) > Number(ls.get('seen:' + p) || 0);
    return h('button', { 'aria-current': p === own ? 'page' : null, onclick: () => go(p) }, h('span', {}, PAGES[p][0]), fresh && h('i', { title: 'Hay algo nuevo', role: 'img', ariaLabel: 'Hay algo nuevo' }));
  }));
  const f = { blog: ['Nuevo post', () => writePost()], notitas: ['Nueva notita', () => writeNote()], listas: ['Agregar', () => writeWish()], agenda: me === 'ella' && ['Agregar', () => writeTask()], animo: me === 'ella' && ['¿Cómo te sientes?', moodSheet], daily: ['Nuevo daily post', writeDaily] }[page];
  fab.replaceChildren(...(f ? [h('button', { className: 'pri plus', ariaLabel: f[0], onclick: f[1] }, icon('plus'))] : []));
}
function go(p) { edit = null; page = p; draw(); scrollTo(0, 0); }
const top_ = (title, slot, sub) => h('header', { className: 'top' }, h('div', {}, h('h1', {}, title), sub && h('p', { className: 'meta', style: 'margin-top:8px' }, sub)), stk(slot));
const empty = (slot, text) => h('div', { className: 'empty' }, stk(slot), h('p', {}, text));
const back = (p, t) => h('button', { className: 'link', onclick: () => go(p) }, icon('back'), t);

// ---- Inicio: a board of cards. Each person keeps their own order, sizes and choice of cards.
const SIZE = { c: 'pequeña', a: 'grande' };
const empty2 = t => h('span', { className: 'meta' }, t), mark = (t, c) => h('b', { className: 'hl ttl', c: `var(--${c})` }, t);
const daysLeft = () => { const n = db.proxima; return n.ver && n.fecha ? -since(n.fecha) : -1; };
const turn = (what, run) => h('button', { className: 'x turn', ariaLabel: what, onclick: run }, icon('next'));
const mine = () => db.inicio?.[me] || {};
const CARDS = {
  foto: ['Fotos', 'morado', z => {
    const ps = store.photos(); if (!photo || !ps.includes(photo)) photo = ps[Math.floor(Math.random() * ps.length)];
    const pic = img(photo, { className: 'pic', alt: photo ? 'Una foto de nosotros, elegida al azar' : '' });
    const shuffle = () => { const p = store.photos().filter(x => x !== photo); if (!p.length) return toast('Agrega más fotos para cambiarla'); photo = p[Math.floor(Math.random() * p.length)]; store.url(photo).then(u => { pic.src = u; }, e => toast(why(e))); };
    return z === 'c' ? h('button', { className: 'card snapc', ariaLabel: 'Otra foto', onclick: shuffle }, pic)
      : h('div', { className: 'card pola' }, pic, h('div', { className: 'row' }, h('button', { onclick: shuffle, ariaLabel: 'Otra foto' }, icon('mix')), h('button', { onclick: addPhotos, ariaLabel: 'Agregar fotos' }, icon('plus'))));
  }],
  fija: ['Foto fija', 'morado', z => {
    const p = store.photos().includes(mine().foto) && mine().foto;
    return p ? h('button', { className: 'card snapc', ariaLabel: 'Ver mi foto fija', onclick: () => open('Foto fija', img(p, { alt: 'Mi foto fija', className: 'big' }), h('button', { className: 'link', onclick: choosePhoto }, 'Cambiar foto')) }, img(p, { className: 'pic', alt: 'Mi foto fija' }))
      : h('button', { className: 'card pickc', onclick: choosePhoto }, icon('plus'), 'Elegir foto');
  }],
  proxima: ['Próxima fecha', 'azul', () => {
    const left = daysLeft(); if (left < 0) return null;
    return h('button', { className: 'card next', onclick: nextVisit }, left ? ['Nos vemos en', h('b', {}, String(left)), h('span', { className: 'hl' }, left === 1 ? 'día' : 'días'), h('small', {}, nice(db.proxima.fecha).replace(/ de \d{4}$/, ''))] : ['Por fin', h('span', { className: 'pen', style: 'display:block;font-size:38px;line-height:.9;margin-top:6px' }, '¡hoy nos vemos!')]);
  }],
  tiburones: ['Tiburones', 'azul', () => h('button', { className: 'shark', onclick: tank }, stk('principal'), h('span', {}, 'tiburones'))],
  daily: ['Daily post', 'rosa', () => {
    const dp = db.daily[0];
    return h('button', { className: 'card daily', onclick: () => go('daily') }, dp?.foto ? img(dp.foto, { className: 'cap' }) : h('span', { className: 'cap' }, stk('daily')), h('span', {}, h('b', {}, 'Daily post'), h('span', { className: 'pen clip' }, dp ? dp.texto || dp.sitio || 'Una captura' : 'Todavía no hay ninguno.'), dp && h('small', {}, `${name(dp.de)}, ${ago(dp.t)}`)), icon('go'));
  }],
  animo: ['Estado de ánimo', 'rosa', () => {
    const mood = db.animo[0];
    return h('div', { className: 'card mood' }, h('button', { onclick: () => me === 'ella' ? moodSheet() : calendar() }, mood && face(mood.texto),
      h('span', {}, h('span', { className: 'meta' }, me === 'ella' ? (mood ? `Te sientes, ${ago(mood.t)}` : 'Tu estado de ánimo') : 'Me siento' + (mood ? `, ${ago(mood.t)}` : '')), h('span', { className: 'pen', style: 'display:block' }, mood ? mood.texto : me === 'ella' ? '¿Cómo te sientes?' : 'Todavía no te digo'))),
      h('button', { className: 'x', ariaLabel: 'Ver el calendario', onclick: calendar }, icon('cal')));
  }],
  cancion: ['Canción', 'morado', () => songCard()],
  agenda: ['Agenda', 'azul', z => {
    const x = (db.agenda || []).filter(y => !y.hecho && since(y.dia) <= 0).sort(byDay).slice(0, z === 'c' ? 1 : 4); if (!x.length && !mine().w && !edit) return null;
    return h('button', { className: 'card soon', onclick: () => go('agenda') }, mark(me === 'ella' ? 'Agenda' : 'Mi agenda', 'azul'), x.length ? x.map(y => h('span', { className: 'when' }, h('b', { className: 'hl', c: `var(--${KINDS[y.tipo][1]})` }, when(y)), h('span', {}, y.texto))) : empty2('Nada por ahora.'));
  }],
  listas: ['Listas', 'verde', z => {
    const k = TABS[ls.get('lista')] ? ls.get('lista') : 'deseos', all = db.listas.filter(x => x.lista === k && !x.hecho).sort((a, b) => b.t - a.t), top = all.slice(0, z === 'c' ? 2 : 4), ks = Object.keys(TABS);
    const to = n => { ls.set('lista', n); draw(); }, see = () => { tab = k; go('listas'); };
    return h('div', { className: 'card mini' }, z === 'c' ? [h('button', { className: 'ttlb', onclick: see }, mark(TABS[k][0], 'verde')), turn('Ver otra lista', () => to(ks[(ks.indexOf(k) + 1) % 3]))] : h('div', { className: 'tabs' }, ks.map(n => h('button', { 'aria-pressed': String(n === k), onclick: () => to(n) }, h('span', {}, TABS[n][0])))),
      top.length ? top.map(x => h('div', { className: 'chk' }, h('input', { type: 'checkbox', id: 'h' + x.id, onchange: async e => { if (!await save('Lista', d => { const y = d.listas.find(q => q.id === x.id); if (y) y.hecho = Date.now(); }, '¡Una menos!')) e.target.checked = false; } }), h('label', { htmlFor: 'h' + x.id }, x.texto))) : h('p', { className: 'meta none' }, 'Nada por ahora.'),
      all.length > top.length && h('button', { className: 'meta rest', onclick: see }, `y ${all.length - top.length} más`));
  }],
  blog: ['Blog', 'azul', () => {
    const p = [...db.blog].sort((a, b) => b.dia.localeCompare(a.dia) || b.t - a.t)[0], f = p?.fotos?.[0];
    return h('button', { className: 'card daily', onclick: () => { if (!p) return go('blog'); postId = p.id; go('post'); } }, f ? img(f, { className: 'cap' }) : h('span', { className: 'cap' }, stk('blog')), h('span', {}, h('b', {}, 'Blog'), h('span', { className: 'pen clip' }, p ? p.titulo || p.texto : 'Todavía no hay nada.'), p && h('small', {}, `${name(p.de)}, ${nice(p.dia)}`)), icon('go'));
  }],
  contadores: ['Contadores', 'rosa', z => {
    const count = c => { const f = [...c.fechas].sort().pop(); return f ? String(since(f)) : '?'; }, one = c => h('button', { onclick: () => counter(c.id) }, h('b', { className: 'hl', c: `var(--${c.c})` }, count(c)), c.texto);
    if (z !== 'c') return h('section', { className: 'card count' }, db.contadores.map(one));
    const i = Math.max(0, db.contadores.findIndex(c => c.id === ls.get('contador')));
    return h('div', { className: 'card mini uno' }, one(db.contadores[i]), turn('Ver otro contador', () => { ls.set('contador', db.contadores[(i + 1) % db.contadores.length].id); draw(); }));
  }],
  ramo: ['Ramo de flores', 'morado', () => db.ramo && h('button', { className: 'flores', ariaLabel: 'Ver el ramo de flores', onclick: () => Ramo.show(db.ramo) }, Ramo.preview())],
  notita: ['Notitas', 'rosa', z => {
    const n = db.notas.find(x => !x.cuando);
    return h('button', { className: z === 'c' ? 'card notec ' + (n?.de || '') : 'note', onclick: () => go('notitas') }, h('span', {}, h('span', { className: 'pen clip' }, n ? n.texto || (n.de === me ? 'Me dejaste una foto.' : 'Te dejé una foto.') : 'Todavía no hay notitas.'), h('small', {}, n ? `${name(n.de)}, ${ago(n.t)}` : 'Escribir una')), z !== 'c' && stk('nota'));
  }],
};
const ALWAYS = { ella: ['foto', 'animo'], el: [] };            // cards that she cannot remove
const usual = () => [['foto', 'a'], ...(daysLeft() >= 0 ? [['proxima', 'c'], ['tiburones', 'c']] : [['tiburones', 'a']]), ['daily', 'a'], ['animo', 'a'], ['cancion', 'a'], ['agenda', 'a'], ['contadores', 'a'], ['ramo', 'a'], ['notita', 'a']];
function layout() {
  const w = mine().w; if (!Array.isArray(w)) return usual();
  const seen = new Set(), ok = w.filter(x => CARDS[x?.[0]] && SIZE[x[1]] && !seen.has(x[0]) && seen.add(x[0])).map(x => [x[0], x[1]]);
  return [...ALWAYS[me].filter(k => !seen.has(k)).map(k => [k, 'a']), ...ok];
}
function home() {
  if (edit) return arrange();
  const nx = db.proxima;
  return [
    h('header', { className: 'home' }, stk('titulo'), h('h1', {}, db.titulo)), bellCard(),
    h('div', { className: 'board' }, layout().map(([k, z]) => { const n = CARDS[k][2](z); return n && h('div', { className: `w ${z} w-${k}` }, n); })),
    h('div', { className: 'row tools' }, h('button', { onclick: () => { edit = layout(); before = null; draw(); scrollTo(0, 0); } }, icon('board'), 'Acomodar'), bellReady() && h('button', { onclick: bell }, icon('bell'), 'Avisos'), h('button', { onclick: nextVisit }, icon('cal'), nx.fecha && daysLeft() >= 0 ? 'Cambiar fecha' : 'Próxima fecha'), me === 'el' && h('button', { onclick: settings }, icon('gear'), 'Ajustes')),
  ];
}
const choosePhoto = () => open('Elegir foto', h('div', { className: 'choose' }, store.photos().map((p, i) => h('button', { ariaLabel: `Foto ${i + 1}`, 'aria-pressed': String(p === mine().foto), onclick: async e => { e.currentTarget.parentNode.inert = true; if (await save('Inicio', d => { d.inicio ??= {}; d.inicio[me] = { ...d.inicio[me], foto: p }; }, 'Listo')) sheet.close(); else if (sheet.open) sheet.querySelector('.choose').inert = false; } }, img(p)))));

// Arranging: hold a card and drag it, change its size, remove it or add another one. Nothing is kept until "Listo".
let edit = null, before = null;
function arrange() {
  const again = () => { const y = scrollY; draw(); scrollTo(0, y); };
  const done = h('button', { className: 'pri', onclick: async () => {
    const w = edit, same = JSON.stringify(w) === JSON.stringify(usual()); if (JSON.stringify(w) === JSON.stringify(layout())) { edit = null; draw(); return scrollTo(0, 0); }
    done.disabled = true; edit = null;
    if (await save('Inicio', d => { d.inicio ??= {}; d.inicio[me] = { ...d.inicio[me], w: same ? undefined : w }; }, 'Listo')) scrollTo(0, 0); else { edit = w; draw(); }
  } }, 'Listo');
  const board = h('div', { className: 'board editing' }, edit.map(x => {
    const [k, z] = x, n = CARDS[k][2](z), name_ = CARDS[k][0];
    const box = h('div', { className: `w ${z} w-${k}`, tabIndex: 0, role: 'group', ariaLabel: `${name_}, ${SIZE[z]}. Flechas para moverla` }, h('div', { className: 'in', inert: true }, n || h('div', { className: 'card soonc' }, mark(name_, CARDS[k][1]), empty2(k === 'proxima' ? 'Aparece cuando pongas una fecha.' : 'Nada por ahora.'))),
      !ALWAYS[me].includes(k) && h('button', { className: 'off', ariaLabel: `Quitar ${name_}`, onclick: () => { edit = edit.filter(y => y !== x); again(); } }, h('span', {}, icon('minus'))),
      h('button', { className: 'size', ariaLabel: `Tamaño de ${name_}: ${SIZE[z]}. Cambiar`, onclick: () => { x[1] = z === 'c' ? 'a' : 'c'; again(); } }, h('span', {}, icon('size'), SIZE[z])));
    box.dataset.k = k; box.addEventListener('keydown', e => {
      const s = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key], i = edit.indexOf(x); if (!s || e.target !== box || !edit[i + s]) return; e.preventDefault(); [edit[i], edit[i + s]] = [edit[i + s], edit[i]]; again(); app.querySelector(`[data-k=${k}]`).focus();
    }); return box;
  })); drag(board);
  return [h('header', { className: 'arr' }, h('h1', {}, 'Acomoda tu inicio'), done), h('p', { className: 'meta', style: 'margin-top:6px' }, 'Mantén una tarjeta y arrástrala.'), board, h('button', { className: 'addw', onclick: addCard }, icon('plus'), 'Agregar tarjeta')];
}
function addCard() {
  const list = h('div', { className: 'cards' }, Object.entries(CARDS).filter(([k]) => k !== 'ramo' || db.ramo).map(([k, c]) => {
    const on = edit.some(x => x[0] === k); return h('div', {}, mark(c[0], c[1]), on ? h('small', {}, 'ya está') : h('button', { className: 'pri', ariaLabel: `Agregar ${c[0]}`, onclick: () => { edit.push([k, 'c']); draw(); k === 'fija' && !mine().foto ? choosePhoto() : addCard(); } }, icon('plus')));
  }));
  const at = sheet.open && sheet.querySelector('.cards') ? sheet.scrollTop : 0;
  open('Agregar tarjeta', list, h('button', { className: 'reset', ariaLabel: before ? 'Deshacer' : 'Volver al acomodo original', onclick: () => {
    if (before) { edit = before; before = null; } else { before = edit; edit = usual(); } draw(); sheet.close(); toast(before ? 'Como al principio. Tócalo otra vez para deshacer' : 'Como lo tenías');
  } }, '↺')); sheet.scrollTop = at;
}
function drag(board) {
  let box = null, hold = 0, on = false, x = 0, y = 0, x0 = 0, y0 = 0, gx = 0, gy = 0, last = null, calmAt = 0;
  const cards = () => [...board.children], place = () => { box.style.transform = ''; const r = box.getBoundingClientRect(); box.style.transform = `translate(${x - gx - r.left}px,${y - gy - r.top}px) rotate(-1.5deg)`; };
  const swap = to => {
    const was = new Map(cards().map(c => [c, c.getBoundingClientRect()])), all = cards();
    // The held card stays where it is in the page and the others go around it: otherwise the phone loses the finger.
    const i = all.indexOf(box), j = all.indexOf(to); if (j > i) box.before(...all.slice(i + 1, j + 1)); else box.after(...all.slice(j, i));
    for (const c of cards()) if (c !== box) { const a = was.get(c), b = c.getBoundingClientRect(); if (a.left !== b.left || a.top !== b.top) c.animate?.([{ transform: `translate(${a.left - b.left}px,${a.top - b.top}px)` }, { transform: 'none' }], { duration: matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 170, easing: 'ease-out' }); }
  };
  const step = () => {
    if (!on) return; const edge = 90, v = y < edge ? y - edge : y > innerHeight - edge ? y - innerHeight + edge : 0; if (v) scrollBy(0, v / 7);
    const to = document.elementsFromPoint(x, y).map(e => e.closest?.('.editing > .w')).find(e => e && e !== box) || null;
    if (to !== last) last = null;                                   // it left the last one, so that one counts again
    if (to && !last && Date.now() > calmAt) { swap(to); last = to; calmAt = Date.now() + 190; }
    place(); requestAnimationFrame(step);
  };
  const end = () => {
    clearTimeout(hold); if (!box) return; const b = box; box = null; if (!on) return; on = false; b.classList.remove('up'); b.style.transform = '';
    const o = cards().map(c => c.dataset.k); edit.sort((p, q) => o.indexOf(p[0]) - o.indexOf(q[0]));
  };
  board.addEventListener('pointerdown', e => {
    const b = e.target.closest('.w'); if (!b || box || e.button || e.target.closest('.off,.size')) return; box = b; x = x0 = e.clientX; y = y0 = e.clientY;
    hold = setTimeout(() => { const r = b.getBoundingClientRect(); gx = x - r.left; gy = y - r.top; on = true; last = null; b.classList.add('up'); try { b.setPointerCapture(e.pointerId); } catch {} navigator.vibrate?.(10); step(); }, e.pointerType === 'mouse' ? 60 : 230);
  });
  board.addEventListener('pointermove', e => { if (!box) return; x = e.clientX; y = e.clientY; if (!on && Math.hypot(x - x0, y - y0) > 9) { clearTimeout(hold); box = null; } });
  for (const t of ['pointerup', 'pointercancel']) board.addEventListener(t, end);
  board.addEventListener('touchmove', e => { if (on) e.preventDefault(); }, { passive: false }); board.addEventListener('contextmenu', e => e.preventDefault());
}
function tank() { location.href = 'tanque.html'; }
const face = t => { const a = db.animos.find(x => x.t === t); return a && img('stickers/' + a.s, { className: 'stk' }); };
function moodSheet() {
  open('¿Cómo te sientes?', h('div', { className: 'moods' }, db.animos.map(a => h('button', { onclick: async () => { moodDay = day(); month = day().slice(0, 7); if (await save('Estado de ánimo', add('animo', { id: newId(), t: Date.now(), de: me, texto: a.t }), 'Anotado')) sheet.close(); } }, img('stickers/' + a.s, { className: 'stk' }), a.t))));
}
function calendar() { const m = db.animo[0]; moodDay = m ? day(new Date(m.t)) : day(); month = moodDay.slice(0, 7); go('animo'); }
function moods() {
  month ??= day().slice(0, 7); moodDay ??= day();
  const by = {}; for (const m of db.animo) (by[day(new Date(m.t))] ??= []).push(m);   // newest first, so [0] is the day's last mood
  const [y, mo] = month.split('-').map(Number), n = new Date(y, mo, 0).getDate(), first = (new Date(y, mo - 1, 1).getDay() + 6) % 7;
  const step = k => { const d = new Date(y, mo - 1 + k, 1); month = day(d).slice(0, 7); draw(); }, oldest = Object.keys(by).sort()[0]?.slice(0, 7) || month;
  const title = new Date(y, mo - 1, 1).toLocaleDateString('es-MX', { month: 'long' }) + (y === new Date().getFullYear() ? '' : ` ${y}`);
  const cells = Array.from({ length: n }, (_, i) => { const d = `${month}-${String(i + 1).padStart(2, '0')}`, x = by[d];
    return h('button', { className: d === day() ? 'now' : '', disabled: !x, 'aria-pressed': String(d === moodDay), ariaLabel: `${i + 1}, ${x ? x[0].texto : 'sin registro'}`, onclick: () => { moodDay = d; draw(); } }, h('span', {}, String(i + 1)), x ? face(x[0].texto) : null); });
  const list = by[moodDay] || [], label = new Date(num(moodDay) * 864e5).toLocaleDateString('es-MX', { timeZone: 'UTC', weekday: 'long', day: 'numeric' });
  return [back('inicio', 'Inicio'), h('h1', { style: 'margin:6px 0 14px' }, me === 'ella' ? 'Cómo te sientes' : 'Cómo me siento'),
    h('section', { className: 'card cal' }, h('div', { className: 'calh' }, h('button', { className: 'x', ariaLabel: 'Mes anterior', style: month > oldest ? '' : 'visibility:hidden', onclick: () => step(-1) }, icon('back')), h('h2', {}, title), h('button', { className: 'x', ariaLabel: 'Mes siguiente', style: month < day().slice(0, 7) ? '' : 'visibility:hidden', onclick: () => step(1) }, icon('next'))),
      h('div', { className: 'week', 'aria-hidden': 'true' }, ['lu', 'ma', 'mi', 'ju', 'vi', 'sá', 'do'].map(d => h('span', {}, d))), h('div', { className: 'days' }, Array.from({ length: first }, () => h('span')), cells)),
    moodDay.startsWith(month) && list.length ? h('section', { className: 'card daylog' }, h('h3', {}, label[0].toUpperCase() + label.slice(1)), list.map(m => h('div', {}, face(m.texto), h('span', { className: 'pen' }, m.texto), h('span', { className: 'meta' }, new Date(m.t).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })), me === 'ella' && more(m.texto, kill('un ánimo', 'animo', m.id))))) : db.animo.length ? null : h('p', { className: 'empty' }, 'Todavía no hay nada.')];
}
function counter(id) {
  const c = db.contadores.find(x => x.id === id), d = h('input', { type: 'date', max: day(), value: day() });
  const put = (f, ok) => save('Contador', n => { const k = n.contadores.find(x => x.id === id); if (!k.fechas.includes(f)) k.fechas.push(f); }, ok);
  open(c.titulo, h('div', { className: 'stack' }, h('button', { className: 'pri', onclick: async () => { if (await put(day(), 'El contador vuelve a cero')) sheet.close(); } }, 'Fue hoy')),
    h('div', { style: 'height:16px' }), form('Guardar esta fecha', async () => !isDay(d.value) ? 'Elige una fecha.' : d.value > day() ? 'Esa fecha todavía no llega.' : put(d.value, 'Fecha guardada'), field('O fue otro día', d)),
    c.fechas.length > 0 && [h('h3', { style: 'margin:22px 0 0' }, 'Fechas guardadas'), h('div', { className: 'hist' }, [...c.fechas].sort().reverse().slice(0, 40).map(f => h('div', {}, nice(f, true), h('span', { className: 'meta link' }, del('Quitar', async () => { if (await save('Contador', n => { const k = n.contadores.find(x => x.id === id); k.fechas = k.fechas.filter(y => y !== f); }, 'Fecha quitada')) counter(id); })))))]);
}
function nextVisit() {
  const n = db.proxima, d = h('input', { type: 'date', ariaLabel: 'Fecha', min: day(), value: n.fecha && since(n.fecha) <= 0 ? n.fecha : '' });
  open('¿Cuándo nos vemos?', form('Guardar', async () => !isDay(d.value) ? 'Elige una fecha.' : d.value < day() ? 'Esa fecha ya pasó.' : save('Próxima vez', x => { x.proxima = { fecha: d.value, ver: true }; }), field('', d)),
    n.ver && n.fecha && h('button', { className: 'link quiet', onclick: async () => { if (await save('Próxima vez', x => { x.proxima.ver = false; }, 'Oculta')) sheet.close(); } }, 'Ocultar'));
}
function addPhotos() {
  const p = picker(true, 'Hasta 12 a la vez. Se hacen más chicas y pierden la ubicación.');
  open('Agregar fotos', form('Agregar', async () => { await p.ready(); if (!p.count()) return 'Elige al menos una foto.'; const s = await p.send('photos'); photo = s[0]; draw(); toast(s.length > 1 ? 'Fotos agregadas' : 'Foto agregada'); return true; }, p));
}

// ---- Music: each one sees the song that the other one chose
function songCard() {
  const c = db.canciones?.[other()], fresh = c && Date.now() - c.t < 432e5;
  return h('div', { className: 'card song' }, c?.foto ? img(c.foto, { className: 'cover' }) : h('span', { className: 'cover' }, icon('note')),
    h('div', {}, h('span', { className: 'meta' }, 'para ti'), h('b', {}, c ? c.titulo : 'Todavía no elijo una'), c?.artista && h('small', {}, c.artista)),
    fresh && h('span', { className: 'bars', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i')), h('button', { className: 'x', ariaLabel: 'Elegir mi canción', onclick: pickSong }, icon('plus')));
}
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const getJSON = async u => { const c = new AbortController(), t = setTimeout(() => c.abort(), 9000); try { const r = await fetch(u, { signal: c.signal, credentials: 'omit' }); if (!r.ok) throw new Error(r.status); return await r.json(); } finally { clearTimeout(t); } };
// Apple's song search first. MusicBrainz, the open database, if that one does not answer.
async function findSongs(q) {
  let xs;
  try { xs = (await getJSON('https://itunes.apple.com/search?media=music&entity=song&country=MX&limit=50&term=' + encodeURIComponent(q))).results.map(x => ({ titulo: x.trackName, artista: x.artistName, mini: x.artworkUrl100, foto: x.artworkUrl100?.replace('100x100', '300x300') })); }
  catch {
    const u = 'https://musicbrainz.org/ws/2/recording?fmt=json&dismax=true&limit=30&query=' + encodeURIComponent(q); let j;
    for (let i = 0; !j; i++) try { j = await getJSON(u); } catch (e) { if (i > 1) throw e; await new Promise(k => setTimeout(k, 1500)); }
    xs = j.recordings.map(x => { const g = x.releases?.[0]?.['release-group']?.id, p = g && `https://coverartarchive.org/release-group/${g}/front-250`; return { titulo: x.title, artista: (x['artist-credit'] || []).map(a => a.name + (a.joinphrase || '')).join(''), mini: p, foto: p }; });
  }
  const words = plain(q).split(/\s+/).filter(Boolean), seen = new Set(), score = x => { const t = plain(`${x.titulo} ${x.artista}`); return words.filter(w => t.includes(w)).length; };
  return xs.filter(x => { const k = plain(`${x.titulo}|${x.artista}`); return x.titulo && !seen.has(k) && seen.add(k); }).map((x, i) => [score(x), i, x]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, 12).map(x => x[2]);
}
function pickSong() {
  const q = h('input', { type: 'search', placeholder: 'Canción o artista', ariaLabel: 'Canción o artista', autocomplete: 'off', enterKeyHint: 'search' }), out = h('div', { className: 'found', 'aria-live': 'polite' }), mine = db.canciones?.[me]; let turn = 0, wait, going = false;
  const choose = async x => {
    if (going) return; going = true; out.classList.add('off'); let foto = null;
    try { if (x.foto) { const r = await fetch(x.foto, { credentials: 'omit' }); if (r.ok) foto = await store.upload(`data/img/${Date.now()}-${Math.random().toString(36).slice(2, 6)}.jpg`, await shrink(await r.blob(), 300)); } } catch (e) { if (e.kind) { toast(why(e)); going = false; return out.classList.remove('off'); } }
    if (await save('Canción', d => { (d.canciones ??= {})[me] = { titulo: x.titulo, artista: x.artista || '', foto, t: Date.now() }; }, 'Ya la puedo ver')) sheet.close(); going = false; out.classList.remove('off');
  };
  const manual = t => { const a = h('input', { value: t, maxLength: 120 }), b = h('input', { maxLength: 120 }), p = picker(false); open('Tu canción', form('Guardar', async () => { await p.ready(); if (!a.value.trim()) return 'Escribe la canción.'; const [foto] = await p.send('data/img'); return save('Canción', d => { (d.canciones ??= {})[me] = { titulo: a.value.trim(), artista: b.value.trim(), foto: foto || null, t: Date.now() }; }, 'Ya la puedo ver'); }, field('Canción', a), field('Artista', b), p)); };
  const byHand = () => h('button', { className: 'link quiet', type: 'button', onclick: () => manual(q.value.trim()) }, 'Escribirla a mano');
  const look = async () => {
    const t = q.value.trim(), k = ++turn; if (t.length < 2) return out.replaceChildren(); out.replaceChildren(h('p', { className: 'meta' }, 'Buscando…'));
    try { const xs = await findSongs(t); if (k !== turn) return; out.replaceChildren(...xs.map(x => h('button', { type: 'button', onclick: () => choose(x) }, x.mini ? h('img', { src: x.mini, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer', onerror: e => e.target.replaceWith(h('span', { className: 'cover' }, icon('note'))) }) : h('span', { className: 'cover' }, icon('note')), h('span', {}, h('b', {}, x.titulo), h('small', {}, x.artista)))), !xs.length ? h('p', { className: 'meta' }, 'No la encontré.') : '', byHand()); }
    catch { if (k === turn) out.replaceChildren(h('p', { className: 'meta' }, 'La búsqueda no respondió.'), byHand()); }
  };
  q.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(look, 650); });
  open('¿Qué estás escuchando?', h('form', { onsubmit: e => { e.preventDefault(); clearTimeout(wait); look(); } }, h('div', { className: 'f' }, q)),
    mine && h('div', { className: 'mine' }, h('small', {}, `Tu canción: ${mine.titulo}`), del('Quitar', async () => { if (await save('Canción', d => { if (d.canciones) delete d.canciones[me]; }, 'Quitada')) sheet.close(); })), out); q.focus();
}

// ---- Blog: an album
const posts = () => [...db.blog].sort((a, b) => b.dia.localeCompare(a.dia) || b.t - a.t);
const short = s => new Date(num(s) * 864e5).toLocaleDateString('es-MX', { timeZone: 'UTC', day: 'numeric', month: 'short' }).replace('.', '');
const heading = x => x.titulo || short(x.dia);
const TAPE = ['rosa', 'verde', 'morado', 'rosa', 'morado', 'verde'], TILT = [-1.5, 1.2, 1, -1.3, 1.4, -1.1];
function blog() {
  const all = posts(), months = []; if (!all.length) return [top_('Blog', 'blog'), empty('blog', 'Todavía no hay posts.')];
  all.forEach((x, i) => { const k = x.dia.slice(0, 7); if (months.at(-1)?.k !== k) months.push({ k, xs: [] }); months.at(-1).xs.push([x, all.length - 1 - i]); });
  return [top_('Blog', 'blog'), months.map(({ k, xs }) => { const t = new Date(num(k + '-01') * 864e5).toLocaleDateString('es-MX', { timeZone: 'UTC', month: 'long' });
    return h('section', {}, h('h2', { className: 'mes' }, h('span', { className: 'hl', c: 'var(--azul)' }, t[0].toUpperCase() + t.slice(1) + (k.startsWith(day().slice(0, 4)) ? '' : ' ' + k.slice(0, 4)))),
      h('div', { className: 'album' }, xs.map(([x, i]) => h('button', { className: 'card print', c: `var(--${TAPE[i % 6]})`, style: `--r:${TILT[i % 6]}deg`, onclick: () => { postId = x.id; blogTop = scrollY; go('post'); } },
        x.fotos.length ? img(x.fotos[0], { className: 'shot', alt: '', loading: 'lazy' }) : h('span', { className: 'shot words pen' }, x.texto || x.titulo),
        h('span', { className: 'pen clip', style: 'font-size:23px;-webkit-line-clamp:2' }, heading(x)), h('small', {}, `${x.titulo ? short(x.dia) + ', ' : ''}${name(x.de)}${x.fotos.length > 1 ? `, ${x.fotos.length} fotos` : ''}`))))); })];
}
function post() {
  const all = posts(), i = all.findIndex(x => x.id === postId), x = all[i], jump = (y, dir) => y ? h('button', { className: 'link', onclick: () => { postId = y.id; go('post'); } }, dir < 0 && icon('back'), h('span', {}, heading(y)), dir > 0 && icon('next')) : h('span');
  return [h('div', { className: 'bar' }, h('button', { className: 'link', onclick: () => { go('blog'); scrollTo(0, blogTop); } }, icon('back'), 'Blog'), x.de === me && more('este post', item('Cambiar', () => writePost(x)), kill('un post', 'blog', x.id, () => go('blog')))),
    h('article', { className: 'card full' }, x.fotos.map((f, k) => img(f, { alt: `Foto ${k + 1} de ${heading(x)}` })), x.titulo && h('h1', {}, x.titulo), x.texto && h('p', { className: 'text' }, x.texto), h('p', { className: 'meta' }, `${name(x.de)}, ${nice(x.dia)}`)),
    h('div', { className: 'bar jump' }, jump(all[i + 1], -1), jump(all[i - 1], 1))];
}
function writePost(x) {
  const t = h('input', { maxLength: 80 }), b = h('textarea', {}), d = h('input', { type: 'date', max: day(), value: x ? x.dia : day() }), p = x ? null : picker(true, 'También entran en las fotos al azar del inicio.'), id = x ? x.id : newId();
  if (x) { t.value = x.titulo || ''; b.value = x.texto || ''; } else { draft('post-t', t); draft('post', b); }
  open(x ? 'Cambiar post' : 'Nuevo post', form(x ? 'Guardar cambios' : 'Publicar', async () => {
    await p?.ready(); const v = { dia: d.value, titulo: t.value.trim(), texto: b.value.trim() };
    if (!v.titulo && !v.texto && !(x ? x.fotos.length : p.count())) return 'Escribe algo o elige una foto.'; if (!isDay(d.value) || d.value > day()) return 'Revisa la fecha.';
    if (x) return save('Cambia un post', n => { const k = n.blog.find(y => y.id === id); if (k) Object.assign(k, v); }, 'Cambios guardados');
    const fotos = await p.send('photos'), ok = await save('Nuevo post', add('blog', { id, t: Date.now(), de: me, ...v, fotos }), 'Publicado');
    if (ok) { ls.set('d:post'); ls.set('d:post-t'); } return ok;
  }, field('Título (opcional)', t), field('Descripción', b), field('Fecha', d), p));
}

// ---- Notitas: his on blue paper, hers on pink
const ENVELOPE = '<svg viewBox="0 0 346 176" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0H346V176H0z" fill="#fff"/><path d="M0 176 140 82M346 176 206 82" stroke="#D3C5F2" stroke-width="1.500"/><path d="M0 0H346L181 104Q173 109 165 104Z" fill="#DCCFF7" stroke="#B9A3EC" stroke-width="1.500"/></svg><svg class="wax" viewBox="0 0 46 46" aria-hidden="true"><circle cx="23" cy="23" r="23" fill="#E0709A"/><path d="M11 31C13 21 19 13 30 10 26 18 28 26 34 31Z" fill="#fff"/></svg>';
function envelope(n) {
  const b = h('button', { className: 'seal', onclick: () => openNote(n) }); b.innerHTML = ENVELOPE;   // fixed drawing, no user text
  b.append(h('span', {}, h('small', {}, 'Ábrela cuando'), h('b', {}, n.cuando))); return b;
}
const paper = (n, i) => h('article', { className: 'paper ' + n.de, style: `--r:${TILT[i % 6]}deg` },
  n.foto && h('button', { className: 'snap', ariaLabel: 'Ver la foto en grande', onclick: () => look(n.foto, `Foto de ${name(n.de)}`) }, img(n.foto, { loading: 'lazy' })),
  n.cuando && h('small', {}, `Ábrela cuando ${n.cuando}`), n.texto && h('p', { className: 'pen' }, n.texto),
  h('div', { className: 'foot' }, h('small', {}, `${name(n.de)}, ${ago(n.t)}`, n.cuando && h('br'), n.cuando && (n.abierta ? `Abierta ${ago(n.abierta)}` : 'Todavía sellada')), n.de === me && more('esta notita', !n.abierta && item('Cambiar', () => writeNote(n)), kill('una notita', 'notas', n.id))));
function notes() {
  const shut = db.notas.filter(n => n.cuando && !n.abierta && n.de !== me), rest = db.notas.filter(n => !shut.includes(n)), at = n => db.notas.length - 1 - db.notas.indexOf(n);
  return [top_('Notitas', 'notitas'), db.notas.length ? [shut.map(envelope), h('div', { className: 'papers' }, [0, 1].map(c => h('div', {}, rest.filter((_, i) => i % 2 === c).map(n => paper(n, at(n))))))] : empty('notitas', 'Todavía no hay notitas.')];
}
function openNote(n) {
  open('¿Ya es el momento?', h('p', { style: 'margin-bottom:16px' }, `Te la dejé para cuando ${n.cuando}. Si la abres, ya no se cierra.`), h('div', { className: 'stack' }, h('button', { className: 'pri', onclick: async () => { if (await save('Abre una notita', d => { const k = d.notas.find(y => y.id === n.id); if (k) k.abierta ??= Date.now(); }, null)) open(`Cuando ${n.cuando}`, n.foto && img(n.foto, { alt: `Foto de ${name(n.de)}`, className: 'big' }), h('p', { className: 'pen', style: 'font-size:30px' }, n.texto), h('p', { className: 'meta', style: 'margin-top:14px' }, `De ${name(n.de)}`)); } }, 'Sí, abrirla'), h('button', { className: 'sec', style: 'text-align:center', onclick: () => sheet.close() }, 'Todavía no')));
}
function writeNote(n) {
  const x = h('textarea', { className: 'p ' + me }), w = h('input', { placeholder: 'me extrañes', maxLength: 60, autocapitalize: 'none' }), wf = field('Ábrela cuando…', w), c = h('input', { type: 'checkbox', onchange: () => { wf.hidden = !c.checked; } }), p = n ? null : picker(false), id = n ? n.id : newId();
  if (n) { x.value = n.texto || ''; w.value = n.cuando || ''; } else { draft('nota', x); draft('nota-w', w); }
  c.checked = !!w.value; wf.hidden = !c.checked;
  open(n ? 'Cambiar notita' : 'Nueva notita', form(n ? 'Guardar cambios' : 'Dejar notita', async () => {
    await p?.ready(); if (!x.value.trim() && !(n ? n.foto : p.count())) return 'La notita está vacía.'; if (c.checked && !w.value.trim()) return 'Dime cuándo la puedo abrir.';
    const texto = x.value.trim(), cuando = c.checked ? w.value.trim().replace(/^(á|a)brela cuando\s+/i, '') : undefined;
    if (n) return save('Cambia una notita', d => { const k = d.notas.find(y => y.id === id); if (k) { k.texto = texto; if (cuando) k.cuando = cuando; else delete k.cuando; } }, 'Cambios guardados');
    const [foto] = await p.send('data/img'), ok = await save('Nueva notita', add('notas', { id, t: Date.now(), de: me, texto, ...(foto ? { foto } : {}), ...(cuando ? { cuando } : {}) }), 'Notita guardada');
    if (ok) { ls.set('d:nota'); ls.set('d:nota-w'); } return ok;
  }, field('¿Qué me quieres decir?', x), p, h('label', { className: 'ck' }, c, 'Que la abra en un momento especial'), wf));
}

// ---- Listas
const TABS = { deseos: ['Bucket list', ''], pelis: ['Pelis', 'Una película'], series: ['Series', 'Una serie'] };
function lists() {
  const items = db.listas.filter(x => x.lista === tab).sort((a, b) => !!a.hecho - !!b.hecho || b.t - a.t);
  return [top_('Listas', 'listas'), h('div', { className: 'tabs' }, Object.entries(TABS).map(([k, v]) => h('button', { 'aria-pressed': String(k === tab), onclick: () => { tab = k; draw(); } }, h('span', {}, v[0])))),
    items.length ? h('div', { className: 'card', style: 'margin-top:10px' }, items.map(x => h('div', { className: 'todo' + (x.hecho ? ' done' : '') },
      h('input', { type: 'checkbox', id: 'i' + x.id, checked: !!x.hecho, onchange: async e => { const on = e.target.checked; if (!await save('Lista', d => { const k = d.listas.find(y => y.id === x.id); if (k) k.hecho = on ? Date.now() : null; }, on ? '¡Una menos!' : 'De vuelta en la lista')) e.target.checked = !on; } }),
      h('label', { htmlFor: 'i' + x.id }, x.texto, h('small', { style: 'display:block' }, name(x.de))),
      more(x.texto, item('Cambiar', () => writeWish(x)), kill('algo de la lista', 'listas', x.id))))) : empty('listas', { deseos: 'Todavía no hay nada.', pelis: 'Todavía no hay pelis.', series: 'Todavía no hay series.' }[tab])];
}
function writeWish(o) {
  const x = h('input', { maxLength: 140, ariaLabel: TABS[tab][1] || TABS[tab][0] }), id = o ? o.id : newId(), k = tab; if (o) x.value = o.texto; else draft('lista', x);
  open(o ? 'Cambiar' : `Agregar a ${TABS[k][0].toLowerCase()}`, form(o ? 'Guardar cambios' : 'Agregar', async () => {
    const texto = x.value.trim(); if (!texto) return 'Escribe algo primero.';
    const ok = await save('Lista', o ? d => { const y = d.listas.find(z => z.id === id); if (y) y.texto = texto; } : add('listas', { id, t: Date.now(), de: me, lista: k, texto }), o ? 'Cambios guardados' : 'Agregado'); if (ok && !o) ls.set('d:lista'); return ok;
  }, field(TABS[k][1], x)));
}

// ---- Agenda: she writes, he only reads
const KINDS = { tarea: ['Tarea', 'azul'], examen: ['Examen', 'rosa'], recordatorio: ['Recordatorio', 'verde'] };
const when = x => { const n = -since(x.dia), s = n === 0 ? 'hoy' : n === 1 ? 'mañana' : n === -1 ? 'ayer' : n > 1 && n < 7 ? new Date(num(x.dia) * 864e5).toLocaleDateString('es-MX', { timeZone: 'UTC', weekday: 'long' }) + ` ${+x.dia.slice(8)}` : nice(x.dia); return s + (x.hora ? `, ${x.hora}` : ''); };
const byDay = (a, b) => (a.dia + (a.hora || '99')).localeCompare(b.dia + (b.hora || '99'));
function agenda() {
  const all = [...(db.agenda || [])].sort(byDay), open_ = all.filter(x => !x.hecho), done = all.filter(x => x.hecho).sort((a, b) => b.hecho - a.hecho).slice(0, 30);
  const row = x => h('div', { className: 'task' + (x.hecho ? ' done' : '') + (me === 'ella' ? '' : ' ro') },
    me === 'ella' && h('input', { type: 'checkbox', id: 'g' + x.id, checked: !!x.hecho, ariaLabel: `Terminar ${x.texto}`, onchange: async e => { const on = e.target.checked; if (!await save('Agenda', d => { const k = d.agenda.find(y => y.id === x.id); if (k) k.hecho = on ? Date.now() : null; }, on ? '¡Listo!' : 'De vuelta en la agenda')) e.target.checked = !on; } }),
    h(me === 'ella' ? 'button' : 'div', me === 'ella' ? { className: 'what', onclick: () => writeTask(x), ariaLabel: `Cambiar ${x.texto}` } : { className: 'what' }, h('span', { className: 'txt' }, x.texto), h('span', { className: 'meta' }, h('span', { className: 'hl', c: `var(--${KINDS[x.tipo][1]})` }, KINDS[x.tipo][0]), ' ', when(x)), x.nota && h('span', { className: 'meta', style: 'display:block;white-space:pre-wrap' }, x.nota)));
  const group = (t, xs) => xs.length > 0 && h('section', {}, h('h2', { style: 'margin:24px 0 10px' }, t), h('div', { className: 'card' }, xs.map(row)));
  const far = x => -since(x.dia);
  return [top_('Agenda', 'agenda', me === 'ella' ? null : 'Aquí apunto mis pendientes'),
    open_.length ? [group('Atrasado', open_.filter(x => far(x) < 0)), group('Hoy', open_.filter(x => far(x) === 0)), group('Mañana', open_.filter(x => far(x) === 1)), group('Esta semana', open_.filter(x => far(x) > 1 && far(x) < 7)), group('Más adelante', open_.filter(x => far(x) >= 7))] : empty('agenda', done.length ? 'No hay nada pendiente.' : 'Todavía no hay nada.'),
    group('Terminado', done)];
}
function writeTask(x) {
  const t = h('input', { maxLength: 140 }), d = h('input', { type: 'date', value: x ? x.dia : day() }), hr = h('input', { type: 'time', value: x?.hora || '' }), n = h('textarea', { style: 'min-height:80px', value: x?.nota || '' }), id = x ? x.id : newId(); let kind = x ? x.tipo : 'tarea';
  if (x) t.value = x.texto; else draft('agenda', t);
  const kinds = h('div', { className: 'kinds', role: 'group', ariaLabel: 'Tipo' }, Object.entries(KINDS).map(([k, v]) => h('button', { type: 'button', c: `var(--${v[1]})`, 'aria-pressed': String(k === kind), onclick: e => { kind = k; for (const b of kinds.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); } }, v[0])));
  open(x ? 'Cambiar' : 'Agregar a la agenda', form(x ? 'Guardar cambios' : 'Agregar', async () => {
    if (!t.value.trim()) return 'Escribe qué hay que hacer.'; if (!isDay(d.value)) return 'Elige una fecha.';
    const item = { tipo: kind, texto: t.value.trim(), dia: d.value, hora: hr.value || null, nota: n.value.trim() };
    const ok = await save('Agenda', x ? y => { const k = y.agenda.find(z => z.id === id); if (k) Object.assign(k, item); } : add('agenda', { id, t: Date.now(), de: me, ...item }), x ? 'Cambios guardados' : 'Agregado'); if (ok && !x) ls.set('d:agenda'); return ok;
  }, kinds, field('¿Qué es?', t), h('div', { className: 'two' }, field('Fecha', d), field('Hora (opcional)', hr)), field('Detalles (opcional)', n)),
  x && h('p', { className: 'link', style: 'margin-top:10px' }, del('Borrar de la agenda', async () => { if (await save('Agenda', drop('agenda', id), 'Borrado')) sheet.close(); })));
}

// ---- Daily post
const safeLink = s => { const m = String(s).match(/https?:\/\/[^\s<>"]+/i); if (!m) return null; try { const u = new URL(m[0]); return /^https?:$/.test(u.protocol) ? u : null; } catch { return null; } };
function daily() {
  return [back('inicio', 'Inicio'), top_('Daily post', 'daily', 'El post que más me hizo pensar en ti hoy'), db.daily.length ? h('div', { className: 'list' }, db.daily.map(x => { const u = safeLink(x.link); return h('article', { className: 'card item' }, x.foto && h('button', { className: 'snap', ariaLabel: 'Ver la captura en grande', onclick: () => look(x.foto, 'Captura del post') }, img(x.foto, { loading: 'lazy' })), x.texto && h('p', { className: 'pen' }, x.texto), u && h('a', { className: 'link', href: u.href, target: '_blank', rel: 'noopener noreferrer' }, `Ver en ${x.sitio}`, icon('go')), h('div', { className: 'foot' }, h('small', {}, `${name(x.de)}, ${ago(x.t)}`), x.de === me && more('este daily post', kill('un daily post', 'daily', x.id)))); })) : empty('daily', 'Todavía no hay ninguno.')];
}
function writeDaily() {
  const l = draft('daily-l', h('input', { inputMode: 'url', placeholder: 'https://', autocapitalize: 'none', autocomplete: 'off' })), x = draft('daily', h('textarea', { style: 'min-height:90px' })), p = picker(false, 'Una captura, por si un día borran el post.'), id = newId();
  open('Daily post', form('Guardar', async () => {
    await p.ready(); const u = safeLink(l.value); if (l.value.trim() && !u) return 'Ese link no se ve completo. Debe empezar con https://'; if (!u && !p.count()) return 'Pega el link o agrega una captura.';
    const [foto] = await p.send('data/img'), ok = await save('Daily post', add('daily', { id, t: Date.now(), de: me, link: u ? u.href : '', sitio: u ? u.hostname.replace(/^(www|vm|vt|m)\./, '') : '', texto: x.value.trim(), foto: foto || null }), 'Guardado');
    if (ok) { ls.set('d:daily'); ls.set('d:daily-l'); } return ok;
  }, field('Link del post', l), field('¿Por qué te hizo pensar en mí?', x), p));
}

// ---- Avisos (notifications). They show up once the sender is running: it leaves a file in the notebook.
const PHONES = 'data/avisos.json', canPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const bellReady = () => !CFG.demo && !!store.files?.has('data/avisos-estado.json');
const bellOn = () => canPush && Notification.permission === 'granted' && !!ls.get('avisos');
const keyBytes = () => Uint8Array.from(atob(CFG.avisos.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const worker = async () => { const r = await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; return r; };
const signPhone = (s, test) => store.edit(PHONES, 'Avisos: teléfonos', d => {
  const { endpoint, keys } = s.toJSON(), old = ls.get('avisos'); d.telefonos ??= [];
  d.telefonos = d.telefonos.filter(x => x.endpoint !== endpoint && x.endpoint !== old); d.telefonos.push({ de: me, t: Date.now(), endpoint, keys, ...(test && { prueba: true }) });
}).then(() => { ls.set('avisos', s.endpoint); ls.set('avisos-de', me); });
const subscribe = async () => { const r = await worker(); return await r.pushManager.getSubscription() || r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes() }); };
async function bellStart() {
  const ask = Notification.requestPermission();   // iPhone only shows its question if this comes right after the tap
  if (await ask !== 'granted') return Notification.permission === 'denied' ? 'Quedaron bloqueados. Se cambian en Configuración, Notificaciones, Cuaderno.' : 'Falta tocar "Permitir".';
  await signPhone(await subscribe(), true); return true;
}
function bell() {
  const what = me === 'ella' ? ['Te aviso cuando te deje una notita, un post, un daily o una canción.', 'También te recuerdo tu agenda, y decirme cómo te sientes.'] : ['Te aviso cuando te deje una notita, un post, un daily o una canción, y cuando anote cómo me siento.', 'También lo que apunte en mi agenda.'];
  const text = what.map(t => h('p', { style: 'margin-bottom:10px' }, t));
  if (!canPush) return open('Avisos', text, h('p', {}, 'Para activarlos, abre el cuaderno desde su ícono en la pantalla de inicio.'));
  if (!bellOn()) return open('Avisos', text, form('Activar', async () => { const r = await bellStart(); if (r === true) { draw(); toast('Listo. En un minuto llega el primero'); } return r; }));
  open('Avisos', text, h('p', { style: 'margin-bottom:16px' }, h('b', {}, 'Están activados en este teléfono.')),
    form('Mandar uno de prueba', async () => { await signPhone(await subscribe(), true); toast('Llega en un minuto'); return true; }),
    h('p', { className: 'link', style: 'margin-top:10px' }, del('Desactivar', async () => {
      try { const s = await (await worker()).pushManager.getSubscription(), at = ls.get('avisos'); await store.edit(PHONES, 'Avisos: teléfonos', d => { d.telefonos = (d.telefonos || []).filter(x => x.endpoint !== at); }); await s?.unsubscribe(); ls.set('avisos'); sheet.close(); draw(); toast('Desactivados'); }
      catch (e) { if (!e.kind) console.error(e); toast(why(e)); }
    })));
}
const bellCard = () => bellReady() && canPush && !bellOn() && Notification.permission !== 'denied' && !ls.get('avisos-no') && h('div', { className: 'card bell' }, h('button', { onclick: bell }, icon('bell'), h('span', {}, '¿Te aviso cuando haya algo nuevo?')), h('button', { className: 'x', ariaLabel: 'Ahora no', onclick: () => { ls.set('avisos-no', '1'); draw(); } }, icon('x')));
// The phone can change its address, or its owner: tell the sender.
async function bellCheck() {
  if (CFG.demo || !bellOn()) return;
  try { const s = await subscribe(); if (s.endpoint !== ls.get('avisos') || ls.get('avisos-de') !== me) await signPhone(s); } catch {}
}
// Opens what a notification talks about.
function visit(ir) {
  if (!db || !me || edit) return; if (sheet.open) { if (sheet.querySelector('form')) return; sheet.close(); }
  go(PAGES[ir] && ir !== 'post' ? ir : 'inicio'); if (ir === 'sentir' && me === 'ella') moodSheet();
}
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', async e => { if (!e.data?.ir) return; await refresh(); visit(e.data.ir); });

// ---- Ajustes
function settings() {
  const a = h('input', { value: db.nombres.el, maxLength: 24 }), b = h('input', { value: db.nombres.ella, maxLength: 24 }), t = h('input', { value: db.titulo, maxLength: 90 });
  open('Ajustes', form('Guardar cambios', async () => !t.value.trim() || !a.value.trim() || !b.value.trim() ? 'No dejes espacios vacíos.' : save('Ajustes', d => { d.titulo = t.value.trim(); d.nombres = { el: a.value.trim(), ella: b.value.trim() }; }), field('Título', t), field('Tu nombre', a), field('Mi nombre', b)),
    h('div', { className: 'stack', style: 'margin-top:14px' }, h('button', { className: 'sec', style: 'text-align:center', onclick: addPhotos }, 'Agregar fotos'),
      h('button', { className: 'link', onclick: () => { sheet.close(); who(); } }, `Este teléfono es de ${name(me)}. Cambiar`),
      h('span', { className: 'link' }, del(CFG.demo ? 'Reiniciar la prueba' : 'Cerrar el cuaderno en este teléfono', async () => { await Store.wipe(); location.reload(); }))));
}

// ---- Entrada
function gate(...x) { nav.hidden = true; closePop(); document.documentElement.dataset.tema = 'rosa'; fab.replaceChildren(); app.replaceChildren(h('div', { className: 'gate' }, h('img', { src: 'icon.png', alt: '' }), ...x)); }
function who() {
  gate(h('h1', {}, '¿Quién eres?'), h('div', { className: 'who' }, ['ella', 'el'].map(w => h('button', { onclick: () => { me = w; ls.set('me', w); page = 'inicio'; draw(); scrollTo(0, 0); } }, name(w)))), h('p', { className: 'meta' }, 'Este teléfono lo va a recordar.'));
}
async function enter(token) {
  store = new Store.GitHub(token); app.replaceChildren(h('p', { className: 'wait' }, 'Abriendo el cuaderno…'));
  const kept = store.offline(); if (kept && me) { db = kept; draw(); }
  try { await Promise.all([store.load(), store.list()]); db = store.db; }
  catch (e) {
    if (e.kind === 'key') { ls.set('token'); return ask('La llave cambió. Escribe la contraseña otra vez.'); }
    if (kept && me) return toast('Sin conexión. Ves lo último que se guardó.');
    return gate(h('h1', {}, 'No se pudo abrir'), h('p', {}, why(e).replace(' No se guardó nada.', '')), h('button', { className: 'pri', onclick: () => enter(token) }, 'Intentar otra vez'));
  }
  if (!me) return who(); draw(); bellCheck();
  const ir = location.hash.match(/^#ir=(\w+)$/)?.[1]; if (ir) { history.replaceState(null, '', location.pathname); visit(ir); }
}
async function lockedKey() { const r = await fetch('llave.json', { cache: 'no-store' }).catch(() => null); if (!r) throw new Fail('net'); if (r.status === 404) return null; if (!r.ok) throw new Fail('net'); return r.text(); }
function ask(msg) {
  const p = h('input', { type: 'password', autocomplete: 'current-password', autocapitalize: 'none', spellcheck: false }), show = h('input', { type: 'checkbox', onchange: () => { p.type = show.checked ? 'text' : 'password'; } });
  const f = form('Abrir', async () => {
    if (!p.value.trim()) return 'Escribe la contraseña.'; const k = await lockedKey(); if (!k) return 'El cuaderno todavía no está configurado.';
    try { const t = await Store.unlock(k, p.value); ls.set('token', t); await enter(t); } catch (e) { if (e.kind === 'phrase') return 'Esa no es la contraseña. Revisa las palabras y los espacios.'; throw e; }
  }, field('Contraseña', p), h('label', { className: 'ck' }, show, 'Mostrar la contraseña'));
  gate(h('h1', {}, 'boink'), msg && h('p', {}, msg), f);
}
// Runs once, on his phone or computer. Locks the GitHub key with the phrase.
function setup() {
  const k = h('input', { type: 'password', autocomplete: 'off' }), a = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: false }), b = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: false });
  gate(h('h1', {}, 'Configurar el cuaderno'), h('p', {}, 'Esto se hace una sola vez. La llave se cierra con la contraseña aquí mismo, y nunca sale abierta de este aparato.'),
    form('Cerrar la llave', async () => {
      const t = k.value.trim(), p = Store.tidy(a.value); if (!t) return 'Pega la llave de GitHub.';
      if (!t.startsWith('github_pat_')) return 'Usa una llave "fine-grained", que empieza con github_pat_. Las otras abren todos tus repos.';
      if (p.split(' ').length < 5 || p.length < 24) return 'Usa al menos 5 palabras al azar.'; if (new Set(p.split(' ')).size < 5) return 'Usa 5 palabras distintas.'; if (p !== Store.tidy(b.value)) return 'Las dos contraseñas no son iguales.';
      const s = new Store.GitHub(t); try { await s.load(); } catch (e) { return e.kind === 'missing' ? 'Esa llave no abre el repo del cuaderno. Revisa que lo elegiste al crearla.' : why(e); }
      const box = await Store.lock(t, p), q = new URLSearchParams({ filename: 'llave.json', value: box });
      gate(h('h1', {}, 'Llave cerrada'), h('p', {}, 'Falta guardarla en tu página. El botón abre GitHub con todo escrito: solo toca "Commit changes". Tarda un minuto en publicarse.'), h('a', { className: 'pri', style: 'display:grid;place-items:center;text-decoration:none', target: '_blank', rel: 'noopener', href: `https://github.com/${CFG.keyRepo}/new/${CFG.branch}/${CFG.keyDir}?${q}` }, 'Guardar en GitHub'), h('button', { className: 'sec', style: 'text-align:center', onclick: () => { ls.set('token', t); history.replaceState(null, '', location.pathname); enter(t); } }, 'Ya la guardé, abrir el cuaderno'));
    }, field('Llave de GitHub', k), field('Contraseña', a, 'Cinco palabras al azar o más. Mayúsculas y espacios de más no importan.'), field('Repite la contraseña', b)));
}

async function refresh() {
  if (!store || !db || !me || busy || edit || document.querySelector('dialog[open]') || asleep || document.hidden || Date.now() - (store.wrote || 0) < 15000) return;
  asleep = true; const before = JSON.stringify(db);
  try { await store.load(); await store.list(); if (!busy && JSON.stringify(store.db) !== before) { db = store.db; if (!sheet.open) draw(); } } catch (e) { if (e.kind === 'key') { ls.set('token'); ask('La llave cambió. Escribe la contraseña otra vez.'); } } finally { asleep = false; }
}
document.addEventListener('visibilitychange', refresh); setInterval(refresh, 60000);
if (!CFG.demo) Store.keepFresh(() => !busy && !edit && !asleep && !document.querySelector('dialog[open]'), () => { if (me && db && page !== 'inicio') history.replaceState(null, '', '#ir=' + (page === 'post' ? 'blog' : page)); location.reload(); });

(async () => {
  if (CFG.demo) { store = new Store.Trial(); db = store.db; return me ? draw() : who(); }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (location.hash === '#configurar') return setup();
  const t = ls.get('token'); if (t) return enter(t);
  try { (await lockedKey()) ? ask() : setup(); } catch { ask('Parece que no hay conexión.'); }
})();
}
