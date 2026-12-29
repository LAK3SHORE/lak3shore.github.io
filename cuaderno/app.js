{
const { ls, Fail } = Store;
const $ = s => document.querySelector(s);
const app = $('#app'), nav = $('#nav'), fab = $('#fab'), sheet = $('#sheet'), toastBox = $('#toast');
let store, db, me = ls.get('me'), page = 'inicio', tab = 'deseos', photo = null, busy = false, asleep = false;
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
    else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...kids.flat(9).filter(k => k != null && k !== false)); return e;
}
const ICON = {
  mix: 'M2 5h4l8 10h4M2 15h4l2-2.500M12 7.500 14 5h4M15.500 2.500 18 5l-2.500 2.500M15.500 12.500 18 15l-2.500 2.500', plus: 'M10 4v12M4 10h12',
  go: 'M7 13l6-6M8 7h5v5', x: 'M5 5l10 10M15 5 5 15', gear: 'M3 6h8M15 6h2M3 14h2M9 14h8M13 4v4M7 12v4',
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
const WHY = { net: 'Sin conexión. No se guardó nada.', key: 'La llave ya no funciona. Hay que renovarla.', limit: 'GitHub pidió una pausa. Intenta en unos minutos.', conflict: 'Los dos guardaron al mismo tiempo. Intenta otra vez.', missing: 'No encontré el cuaderno.' };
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
const field = (label, el, hint) => h('label', { className: 'f' }, h('span', {}, label), el, hint && h('small', {}, hint));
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

// Photos are made smaller and lose their location data before they leave the phone.
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const i = new Image(); i.src = url; await i.decode();
    const s = Math.min(1, 1600 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(i.naturalWidth * s); c.height = Math.round(i.naturalHeight * s);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height);
    return await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('blob')), 'image/jpeg', .84));
  } finally { URL.revokeObjectURL(url); }
}
function picker(label, many, hint) {
  const files = [], thumbs = h('div', { className: 'thumbs' });
  const input = h('input', { type: 'file', accept: 'image/*', multiple: many, onchange: async () => {
    if (!many) { files.length = 0; thumbs.replaceChildren(); }
    for (const f of [...input.files].slice(0, 12)) {
      try { const b = await shrink(f); files.push({ blob: b }); thumbs.append(h('img', { src: URL.createObjectURL(b), alt: 'Foto elegida' })); } catch { toast('Una de las fotos no se pudo abrir'); }
    } input.value = '';
  } });
  const el = h('div', { className: 'stack' }, field(label, input, hint), thumbs);
  // A photo that already went up is not sent again if a later step fails.
  el.send = async dir => { for (const f of files) f.path ??= await store.upload(`${dir}/${Date.now()}-${Math.random().toString(36).slice(2, 6)}.jpg`, f.blob); return files.map(f => f.path); };
  el.count = () => files.length; return el;
}

const PAGES = { inicio: ['Inicio', home], blog: ['Blog', blog], notitas: ['Notitas', notes], listas: ['Listas', lists], agenda: ['Agenda', agenda], motivos: ['Motivos', reasons], daily: ['Daily post', daily] };
const WATCH = { blog: 'blog', notitas: 'notas', listas: 'listas', agenda: 'agenda', motivos: 'motivos' };
const newest = k => Math.max(0, ...(db[k] || []).filter(x => x.de === other()).map(x => x.t));
function draw() {
  if (!db || !me) return;
  if (WATCH[page]) ls.set('seen:' + page, String(newest(WATCH[page])));
  app.replaceChildren(...PAGES[page][1]().flat(9).filter(Boolean));
  nav.hidden = false;
  nav.replaceChildren(...['inicio', 'blog', 'notitas', 'listas', 'agenda', 'motivos'].map(p => {
    const fresh = WATCH[p] && p !== page && newest(WATCH[p]) > Number(ls.get('seen:' + p) || 0);
    return h('button', { 'aria-current': p === page ? 'page' : null, onclick: () => go(p) }, h('span', {}, PAGES[p][0]), fresh && h('i', { title: 'Hay algo nuevo', role: 'img', ariaLabel: 'Hay algo nuevo' }));
  }));
  const f = { blog: ['Nuevo post', writePost], notitas: ['Nueva notita', writeNote], listas: ['Agregar', writeWish], agenda: me === 'ella' && ['Agregar', () => writeTask()], motivos: me === 'ella' && ['Nuevo motivo', writeReason], daily: ['Nuevo daily post', writeDaily] }[page];
  fab.replaceChildren(...(f ? [h('button', { className: 'pri', onclick: f[1] }, f[0])] : []));
}
function go(p) { page = p; draw(); scrollTo(0, 0); }
const top_ = (title, slot, sub) => h('header', { className: 'top' }, h('div', {}, h('h1', {}, title), sub && h('p', { className: 'meta', style: 'margin-top:8px' }, sub)), stk(slot));
const empty = (slot, text) => h('div', { className: 'empty' }, stk(slot), h('p', {}, text));
const foot = (x, list, what) => h('div', { className: 'foot' }, h('span', { className: 'meta' }, `${name(x.de)}, ${x.dia ? nice(x.dia) : ago(x.t)}`), x.de === me && del('Borrar', () => save('Borra ' + what, drop(list, x.id), 'Borrado')));

// ---- Inicio
function home() {
  const ps = store.photos(); if (!photo || !ps.includes(photo)) photo = ps[Math.floor(Math.random() * ps.length)];
  const nx = db.proxima, left = nx.ver && nx.fecha ? -since(nx.fecha) : -1, pic = img(photo, { className: 'pic', alt: photo ? 'Una foto de los dos, elegida al azar' : '' });
  const shuffle = () => { const p = store.photos().filter(x => x !== photo); if (!p.length) return toast('Agrega más fotos para cambiarla'); photo = p[Math.floor(Math.random() * p.length)]; store.url(photo).then(u => { pic.src = u; }, e => toast(why(e))); };
  const mood = db.animo[0], note = db.notas.find(n => !n.cuando), dp = db.daily[0], count = c => { const f = [...c.fechas].sort().pop(); return f ? String(since(f)) : '?'; };
  return [
    h('header', { className: 'home' }, stk('titulo'), h('h1', {}, db.titulo)),
    h('section', { className: 'photos' + (left < 0 ? ' solo' : '') },
      h('div', { className: 'card pola' }, pic, h('div', { className: 'row' }, h('button', { onclick: shuffle }, icon('mix'), 'Otra foto'), left < 0 && h('button', { onclick: addPhotos }, icon('plus'), 'Agregar'))),
      left >= 0 && h('div', { className: 'next' }, left ? ['Nos vemos en', h('b', {}, String(left)), h('span', { className: 'hl' }, left === 1 ? 'día' : 'días'), h('p', { style: 'font-size:15px;margin-top:2px' }, nice(nx.fecha).replace(/ de \d{4}$/, ''))] : ['Por fin', h('p', { className: 'pen', style: 'font-size:44px;line-height:.9;margin-top:6px' }, '¡hoy nos vemos!')]),
      stk('principal')),
    h('button', { className: 'card mood', onclick: moodSheet }, mood && img('stickers/' + (db.animos.find(a => a.t === mood.texto) || {}).s, { className: 'stk' }),
      h('span', {}, h('span', { className: 'meta' }, me === 'ella' ? (mood ? `Te sientes, ${ago(mood.t)}` : 'Tu estado de ánimo') : `${name('ella')} se siente` + (mood ? `, ${ago(mood.t)}` : '')), h('span', { className: 'pen', style: 'display:block' }, mood ? mood.texto : me === 'ella' ? '¿Cómo te sientes?' : 'Todavía no lo dice'))),
    upcoming(),
    h('section', { className: 'card count' }, db.contadores.map(c => h('button', { onclick: () => counter(c.id) }, h('b', { className: 'hl', c: `var(--${c.c})` }, count(c)), c.texto))),
    h('button', { className: 'note', onclick: () => go('notitas') }, h('span', {}, h('span', { className: 'pen clip' }, note ? note.texto : 'Aquí va a salir la última notita.'), h('small', {}, note ? `${name(note.de)}, ${ago(note.t)}` : 'Escribir una')), stk('nota')),
    h('button', { className: 'daily', onclick: () => go('daily') }, h('span', {}, h('b', {}, 'Daily post'), h('small', { className: 'clip', style: '-webkit-line-clamp:1' }, dp ? dp.texto || dp.sitio : 'El post que me hizo pensar en ti')), icon('go')),
    h('div', { className: 'row', style: 'margin-top:6px;justify-content:space-between' }, h('button', { onclick: nextVisit }, nx.fecha && left >= 0 ? 'Cambiar próxima fecha' : 'Poner próxima fecha'), h('button', { onclick: settings }, icon('gear'), 'Ajustes')),
  ];
}
function moodSheet() {
  const hist = h('div', { className: 'hist' }, db.animo.slice(0, 30).map(m => h('div', {}, h('span', { className: 'pen', style: 'font-size:22px' }, m.texto), h('span', { className: 'meta' }, ago(m.t)))));
  if (me !== 'ella') return open(`Cómo se siente ${name('ella')}`, db.animo.length ? hist : h('p', {}, 'Cuando ella elija uno, lo vas a ver aquí.'));
  open('¿Cómo te sientes?', h('div', { className: 'moods' }, db.animos.map(a => h('button', { onclick: async () => { if (await save('Estado de ánimo', add('animo', { id: newId(), t: Date.now(), de: me, texto: a.t }), 'Anotado')) sheet.close(); } }, img('stickers/' + a.s, { className: 'stk' }), a.t))), db.animo.length > 0 && [h('h3', { style: 'margin:22px 0 0' }, 'Antes'), hist]);
}
function counter(id) {
  const c = db.contadores.find(x => x.id === id), d = h('input', { type: 'date', max: day(), value: day() });
  const put = (f, ok) => save('Contador', n => { const k = n.contadores.find(x => x.id === id); if (!k.fechas.includes(f)) k.fechas.push(f); }, ok);
  open(c.titulo, h('div', { className: 'stack' }, h('button', { className: 'pri', onclick: async () => { if (await put(day(), 'El contador vuelve a cero')) sheet.close(); } }, 'Fue hoy')),
    h('div', { style: 'height:16px' }), form('Guardar esta fecha', async () => !isDay(d.value) ? 'Elige una fecha.' : d.value > day() ? 'Esa fecha todavía no llega.' : put(d.value, 'Fecha guardada'), field('O fue otro día', d)),
    c.fechas.length > 0 && [h('h3', { style: 'margin:22px 0 0' }, 'Fechas guardadas'), h('div', { className: 'hist' }, [...c.fechas].sort().reverse().slice(0, 40).map(f => h('div', {}, nice(f, true), h('span', { className: 'meta link' }, del('Quitar', async () => { if (await save('Contador', n => { const k = n.contadores.find(x => x.id === id); k.fechas = k.fechas.filter(y => y !== f); }, 'Fecha quitada')) counter(id); })))))]);
}
function nextVisit() {
  const n = db.proxima, d = h('input', { type: 'date', min: day(), value: n.fecha && since(n.fecha) <= 0 ? n.fecha : '' });
  open('Próxima vez', form('Guardar fecha', async () => !isDay(d.value) ? 'Elige una fecha.' : d.value < day() ? 'Esa fecha ya pasó.' : save('Próxima vez', x => { x.proxima = { fecha: d.value, ver: true }; }), field('¿Cuándo se ven?', d, 'Si no hay fecha segura, déjalo oculto y no aparece en el inicio.')),
    n.ver && n.fecha && h('div', { className: 'stack', style: 'margin-top:12px' }, h('button', { className: 'sec', style: 'text-align:center', onclick: async () => { if (await save('Próxima vez', x => { x.proxima.ver = false; }, 'Oculto hasta que haya fecha')) sheet.close(); } }, 'Ocultar por ahora')));
}
function addPhotos() {
  const p = picker('Elige fotos', true, 'Hasta 12 a la vez. Se hacen más chicas y pierden la ubicación.');
  open('Agregar fotos', form('Agregar', async () => { if (!p.count()) return 'Elige al menos una foto.'; const s = await p.send('photos'); photo = s[0]; draw(); toast(s.length > 1 ? 'Fotos agregadas' : 'Foto agregada'); return true; }, p));
}

// ---- Blog
function blog() {
  return [top_('Blog', 'blog'), db.blog.length ? h('div', { className: 'list' }, [...db.blog].sort((a, b) => b.dia.localeCompare(a.dia) || b.t - a.t).map(x => h('article', { className: 'card item' }, x.fotos.length > 0 && h('div', { className: 'pics' }, x.fotos.map(f => img(f, { alt: 'Foto de ' + (x.titulo || 'este día'), loading: 'lazy' }))), x.titulo && h('h3', {}, x.titulo), x.texto && h('p', { className: 'text' }, x.texto), foot(x, 'blog', 'un post')))) : empty('blog', 'Todavía no hay posts. El primero puede ser la última vez que se vieron.')];
}
function writePost() {
  const t = draft('post-t', h('input', { maxLength: 80 })), x = draft('post', h('textarea', {})), d = h('input', { type: 'date', max: day(), value: day() }), p = picker('Fotos', true, 'También entran en las fotos al azar del inicio.'), id = newId();
  open('Nuevo post', form('Publicar', async () => {
    if (!t.value.trim() && !x.value.trim() && !p.count()) return 'Escribe algo o elige una foto.'; if (!isDay(d.value) || d.value > day()) return 'Revisa la fecha.';
    const fotos = await p.send('photos'), ok = await save('Nuevo post', add('blog', { id, t: Date.now(), de: me, dia: d.value, titulo: t.value.trim(), texto: x.value.trim(), fotos }), 'Publicado');
    if (ok) { ls.set('d:post'); ls.set('d:post-t'); } return ok;
  }, field('Título (opcional)', t), field('¿Qué pasó?', x), field('Fecha', d), p));
}

// ---- Notitas
function notes() {
  return [top_('Notitas', 'notitas'), db.notas.length ? h('div', { className: 'list' }, db.notas.map(n => {
    if (!n.cuando) return h('article', { className: 'card item' }, h('p', { className: 'pen' }, n.texto), foot(n, 'notas', 'una notita'));
    if (n.abierta || n.de === me) return h('article', { className: 'card item' }, h('p', { className: 'meta' }, `Ábrela cuando ${n.cuando}`), h('p', { className: 'pen', style: 'margin-top:6px' }, n.texto), h('p', { className: 'meta', style: 'margin-top:8px' }, n.abierta ? `Abierta ${ago(n.abierta)}` : `${name(other())} todavía no la abre`), foot(n, 'notas', 'una notita'));
    return h('button', { className: 'seal', onclick: () => openNote(n) }, h('small', {}, 'Ábrela cuando'), h('b', {}, n.cuando), h('small', {}, `De ${name(n.de)}`));
  })) : empty('notitas', 'Nadie ha dejado una notita. Alguien tiene que empezar.')];
}
function openNote(n) {
  open('¿Ya es el momento?', h('p', { style: 'margin-bottom:16px' }, `Esta es para cuando ${n.cuando}. Una vez abierta, ya no se cierra.`), h('div', { className: 'stack' }, h('button', { className: 'pri', onclick: async () => { if (await save('Abre una notita', d => { const k = d.notas.find(y => y.id === n.id); if (k) k.abierta ??= Date.now(); }, null)) open(`Cuando ${n.cuando}`, h('p', { className: 'pen', style: 'font-size:30px' }, n.texto), h('p', { className: 'meta', style: 'margin-top:14px' }, `De ${name(n.de)}`)); } }, 'Sí, abrirla'), h('button', { className: 'sec', style: 'text-align:center', onclick: () => sheet.close() }, 'Todavía no')));
}
function writeNote() {
  const x = draft('nota', h('textarea', { className: 'p' })), w = draft('nota-w', h('input', { placeholder: 'me extrañes', maxLength: 60, autocapitalize: 'none' })), wf = field('Ábrela cuando…', w), c = h('input', { type: 'checkbox', onchange: () => { wf.hidden = !c.checked; } }), id = newId();
  c.checked = !!w.value; wf.hidden = !c.checked; wf.style.display = ''; 
  open('Nueva notita', form('Dejar notita', async () => {
    if (!x.value.trim()) return 'La notita está vacía.'; if (c.checked && !w.value.trim()) return 'Di cuándo se puede abrir.';
    const ok = await save('Nueva notita', add('notas', { id, t: Date.now(), de: me, texto: x.value.trim(), ...(c.checked ? { cuando: w.value.trim().replace(/^(á|a)brela cuando\s+/i, '') } : {}) }), 'Notita guardada');
    if (ok) { ls.set('d:nota'); ls.set('d:nota-w'); } return ok;
  }, field(`Para ${name(other())}`, x), h('label', { className: 'ck' }, c, 'Dejarla sellada para un momento'), wf));
}

// ---- Listas
const TABS = { deseos: ['Deseos', 'Un lugar, un plan, un antojo'], pelis: ['Pelis', 'Una película'], series: ['Series', 'Una serie'] };
function lists() {
  const items = db.listas.filter(x => x.lista === tab).sort((a, b) => !!a.hecho - !!b.hecho || b.t - a.t);
  return [top_('Listas', 'listas'), h('div', { className: 'tabs' }, Object.entries(TABS).map(([k, v]) => h('button', { 'aria-pressed': String(k === tab), onclick: () => { tab = k; draw(); } }, h('span', {}, v[0])))),
    items.length ? h('div', { className: 'card', style: 'margin-top:10px' }, items.map(x => h('div', { className: 'todo' + (x.hecho ? ' done' : '') },
      h('input', { type: 'checkbox', id: 'i' + x.id, checked: !!x.hecho, onchange: async e => { const on = e.target.checked; if (!await save('Lista', d => { const k = d.listas.find(y => y.id === x.id); if (k) k.hecho = on ? Date.now() : null; }, on ? '¡Una menos!' : 'De vuelta en la lista')) e.target.checked = !on; } }),
      h('label', { htmlFor: 'i' + x.id }, x.texto, h('small', { style: 'display:block' }, name(x.de))),
      h('button', { className: 'x', ariaLabel: `Quitar ${x.texto}`, onclick: () => open('¿Quitar de la lista?', h('p', { style: 'margin-bottom:16px' }, x.texto), h('div', { className: 'stack' }, h('button', { className: 'pri', onclick: async () => { if (await save('Lista', drop('listas', x.id), 'Quitado')) sheet.close(); } }, 'Quitar'))) }, icon('x'))))) : empty('listas', { deseos: 'La lista de deseos está vacía. ¿Qué quieren hacer juntos?', pelis: 'Nada por ver. ¿Cuál es la siguiente?', series: 'Ninguna serie pendiente. Sospechoso.' }[tab])];
}
function writeWish() {
  const x = draft('lista', h('input', { maxLength: 140 })), id = newId(), k = tab;
  open(`Agregar a ${TABS[k][0].toLowerCase()}`, form('Agregar', async () => { if (!x.value.trim()) return 'Escribe algo primero.'; const ok = await save('Lista', add('listas', { id, t: Date.now(), de: me, lista: k, texto: x.value.trim() }), 'Agregado'); if (ok) ls.set('d:lista'); return ok; }, field(TABS[k][1], x)));
}

// ---- Agenda: she writes, he only reads
const KINDS = { tarea: ['Tarea', 'azul'], examen: ['Examen', 'rosa'], recordatorio: ['Recordatorio', 'verde'] };
const when = x => { const n = -since(x.dia), s = n === 0 ? 'hoy' : n === 1 ? 'mañana' : n === -1 ? 'ayer' : n > 1 && n < 7 ? new Date(num(x.dia) * 864e5).toLocaleDateString('es-MX', { timeZone: 'UTC', weekday: 'long' }) + ` ${+x.dia.slice(8)}` : nice(x.dia); return s + (x.hora ? `, ${x.hora}` : ''); };
const byDay = (a, b) => (a.dia + (a.hora || '99')).localeCompare(b.dia + (b.hora || '99'));
function upcoming() {
  const x = (db.agenda || []).filter(y => !y.hecho && since(y.dia) <= 0).sort(byDay).slice(0, 2); if (!x.length) return null;
  return h('button', { className: 'card soon', onclick: () => go('agenda') }, x.map(y => h('span', {}, h('b', { className: 'hl', c: `var(--${KINDS[y.tipo][1]})` }, when(y)), h('span', {}, y.texto))));
}
function agenda() {
  const all = [...(db.agenda || [])].sort(byDay), open_ = all.filter(x => !x.hecho), done = all.filter(x => x.hecho).sort((a, b) => b.hecho - a.hecho).slice(0, 30);
  const row = x => h('div', { className: 'task' + (x.hecho ? ' done' : '') + (me === 'ella' ? '' : ' ro') },
    me === 'ella' && h('input', { type: 'checkbox', id: 'g' + x.id, checked: !!x.hecho, ariaLabel: `Terminar ${x.texto}`, onchange: async e => { const on = e.target.checked; if (!await save('Agenda', d => { const k = d.agenda.find(y => y.id === x.id); if (k) k.hecho = on ? Date.now() : null; }, on ? '¡Listo!' : 'De vuelta en la agenda')) e.target.checked = !on; } }),
    h(me === 'ella' ? 'button' : 'div', me === 'ella' ? { className: 'what', onclick: () => writeTask(x), ariaLabel: `Cambiar ${x.texto}` } : { className: 'what' }, h('span', { className: 'txt' }, x.texto), h('span', { className: 'meta' }, h('span', { className: 'hl', c: `var(--${KINDS[x.tipo][1]})` }, KINDS[x.tipo][0]), ' ', when(x)), x.nota && h('span', { className: 'meta', style: 'display:block;white-space:pre-wrap' }, x.nota)));
  const group = (t, xs) => xs.length > 0 && h('section', {}, h('h2', { style: 'margin:24px 0 10px' }, t), h('div', { className: 'card' }, xs.map(row)));
  const far = x => -since(x.dia);
  return [top_('Agenda', 'agenda', me === 'ella' ? null : `La escribe ${name('ella')}. Tú solo la ves.`),
    open_.length ? [group('Atrasado', open_.filter(x => far(x) < 0)), group('Hoy', open_.filter(x => far(x) === 0)), group('Mañana', open_.filter(x => far(x) === 1)), group('Esta semana', open_.filter(x => far(x) > 1 && far(x) < 7)), group('Más adelante', open_.filter(x => far(x) >= 7))] : h('p', { className: 'empty' }, me === 'ella' ? 'No hay nada pendiente. Agrega una tarea, un examen o un recordatorio.' : `${name('ella')} no tiene nada pendiente.`),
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

// ---- Motivos: only she writes here
function reasons() {
  const n = db.motivos.length, pic = stk('motivos'); if (pic) pic.style.transform = `scale(${Math.min(1.25, .7 + n * .03)}) rotate(${n % 2 ? 4 : -4}deg)`;
  return [h('header', { className: 'top' }, h('h1', {}, db.tituloMotivos || 'Motivos'), pic),
    n ? h('ol', { className: 'mot' }, db.motivos.map((m, i) => h('li', { className: 'card item' }, h('span', { className: 'n hl', c: `var(--${['rosa', 'morado', 'azul', 'verde'][(n - i - 1) % 4]})` }, String(n - i)), h('div', {}, h('p', { className: 'pen' }, m.texto), foot(m, 'motivos', 'un motivo'))))) : h('p', { className: 'empty' }, me === 'ella' ? 'Ni un motivo todavía. Tómate tu tiempo.' : 'Ni un motivo todavía. Disfrútalo mientras dure.')];
}
function writeReason() {
  const x = draft('motivo', h('textarea', { className: 'p' })), id = newId();
  open(`Motivo ${db.motivos.length + 1}`, form('Que quede escrito', async () => { if (!x.value.trim()) return 'Algo habrá hecho. Escríbelo.'; const ok = await save('Motivo', add('motivos', { id, t: Date.now(), de: me, texto: x.value.trim() }), 'Quedó registrado'); if (ok) ls.set('d:motivo'); return ok; }, field('¿Ahora qué hizo?', x)));
}

// ---- Daily post
const safeLink = s => { const m = String(s).match(/https?:\/\/[^\s<>"]+/i); if (!m) return null; try { const u = new URL(m[0]); return /^https?:$/.test(u.protocol) ? u : null; } catch { return null; } };
function daily() {
  return [h('button', { className: 'link', onclick: () => go('inicio') }, 'Volver al inicio'), top_('Daily post', 'daily', 'El post que más me hizo pensar en ti hoy'), db.daily.length ? h('div', { className: 'list' }, db.daily.map(x => { const u = safeLink(x.link); return h('article', { className: 'card item' }, x.foto && h('div', { className: 'pics' }, img(x.foto, { alt: 'Captura del post', loading: 'lazy' })), x.texto && h('p', { className: 'pen' }, x.texto), u && h('a', { className: 'link', href: u.href, target: '_blank', rel: 'noopener noreferrer' }, `Ver en ${x.sitio}`, icon('go')), foot(x, 'daily', 'un daily post')); })) : empty('daily', 'Todavía no hay ninguno. Pega el link del que te hizo pensar en ella o en él.')];
}
function writeDaily() {
  const l = draft('daily-l', h('input', { inputMode: 'url', placeholder: 'https://', autocapitalize: 'none', autocomplete: 'off' })), x = draft('daily', h('textarea', { style: 'min-height:90px' })), p = picker('Captura (opcional)', false, 'Por si un día borran el post.'), id = newId();
  open('Daily post', form('Guardar', async () => {
    const u = safeLink(l.value); if (l.value.trim() && !u) return 'Ese link no se ve completo. Debe empezar con https://'; if (!u && !p.count()) return 'Pega el link o agrega una captura.';
    const [foto] = await p.send('data/img'), ok = await save('Daily post', add('daily', { id, t: Date.now(), de: me, link: u ? u.href : '', sitio: u ? u.hostname.replace(/^(www|vm|vt|m)\./, '') : '', texto: x.value.trim(), foto: foto || null }), 'Guardado');
    if (ok) { ls.set('d:daily'); ls.set('d:daily-l'); } return ok;
  }, field('Link del post', l), field('¿Por qué te hizo pensar en…?', x), p));
}

// ---- Ajustes
function settings() {
  const a = h('input', { value: db.nombres.el, maxLength: 24 }), b = h('input', { value: db.nombres.ella, maxLength: 24 }), t = h('input', { value: db.titulo, maxLength: 90 });
  open('Ajustes', form('Guardar cambios', async () => !t.value.trim() || !a.value.trim() || !b.value.trim() ? 'No dejes espacios vacíos.' : save('Ajustes', d => { d.titulo = t.value.trim(); d.nombres = { el: a.value.trim(), ella: b.value.trim() }; }), field('Título', t), field('Nombre de él', a), field('Nombre de ella', b)),
    h('div', { className: 'stack', style: 'margin-top:14px' }, h('button', { className: 'sec', style: 'text-align:center', onclick: addPhotos }, 'Agregar fotos'),
      h('button', { className: 'link', onclick: () => { sheet.close(); who(); } }, `En este teléfono escribe ${name(me)}. Cambiar`),
      h('span', { className: 'link' }, del(CFG.demo ? 'Reiniciar la prueba' : 'Cerrar el cuaderno en este teléfono', async () => { await Store.wipe(); location.reload(); }))));
}

// ---- Entrada
function gate(...x) { nav.hidden = true; fab.replaceChildren(); app.replaceChildren(h('div', { className: 'gate' }, h('img', { src: 'icon.png', alt: '' }), ...x)); }
function who() {
  gate(h('h1', {}, '¿Quién eres?'), h('div', { className: 'who' }, ['ella', 'el'].map(w => h('button', { onclick: () => { me = w; ls.set('me', w); page = 'inicio'; draw(); scrollTo(0, 0); } }, name(w)))), h('p', { className: 'meta' }, 'Este teléfono lo va a recordar.'));
}
async function enter(token) {
  store = new Store.GitHub(token); app.replaceChildren(h('p', { className: 'wait' }, 'Abriendo el cuaderno…'));
  const kept = store.offline(); if (kept && me) { db = kept; draw(); }
  try { await Promise.all([store.load(), store.list()]); db = store.db; }
  catch (e) {
    if (e.kind === 'key') { ls.set('token'); return ask('La llave cambió. Escribe la frase otra vez.'); }
    if (kept && me) return toast('Sin conexión. Ves lo último que se guardó.');
    return gate(h('h1', {}, 'No se pudo abrir'), h('p', {}, why(e).replace(' No se guardó nada.', '')), h('button', { className: 'pri', onclick: () => enter(token) }, 'Intentar otra vez'));
  }
  me ? draw() : who();
}
async function lockedKey() { const r = await fetch('llave.json', { cache: 'no-store' }).catch(() => null); if (!r) throw new Fail('net'); if (r.status === 404) return null; if (!r.ok) throw new Fail('net'); return r.text(); }
function ask(msg) {
  const p = h('input', { type: 'password', autocomplete: 'current-password', autocapitalize: 'none', spellcheck: false }), show = h('input', { type: 'checkbox', onchange: () => { p.type = show.checked ? 'text' : 'password'; } });
  const f = form('Abrir', async () => {
    if (!p.value.trim()) return 'Escribe la frase.'; const k = await lockedKey(); if (!k) return 'El cuaderno todavía no está configurado.';
    try { const t = await Store.unlock(k, p.value); ls.set('token', t); await enter(t); } catch (e) { if (e.kind === 'phrase') return 'Esa no es la frase. Revisa las palabras y los espacios.'; throw e; }
  }, field('Frase secreta', p), h('label', { className: 'ck' }, show, 'Mostrar la frase'));
  gate(h('h1', {}, 'Este cuaderno es de dos'), msg && h('p', {}, msg), f, h('p', { className: 'meta' }, 'Solo se escribe la primera vez.'));
}
// Runs once, on his phone or computer. Locks the GitHub key with the phrase.
function setup() {
  const k = h('input', { type: 'password', autocomplete: 'off' }), a = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: false }), b = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: false });
  gate(h('h1', {}, 'Configurar el cuaderno'), h('p', {}, 'Esto se hace una sola vez. La llave se cierra con la frase aquí mismo, y nunca sale abierta de este aparato.'),
    form('Cerrar la llave', async () => {
      const t = k.value.trim(), p = Store.tidy(a.value); if (!t) return 'Pega la llave de GitHub.';
      if (!t.startsWith('github_pat_')) return 'Usa una llave "fine-grained", que empieza con github_pat_. Las otras abren todos tus repos.';
      if (p.split(' ').length < 5 || p.length < 24) return 'Usa al menos 5 palabras al azar.'; if (new Set(p.split(' ')).size < 5) return 'Usa 5 palabras distintas.'; if (p !== Store.tidy(b.value)) return 'Las dos frases no son iguales.';
      const s = new Store.GitHub(t); try { await s.load(); } catch (e) { return e.kind === 'missing' ? 'Esa llave no abre el repo del cuaderno. Revisa que lo elegiste al crearla.' : why(e); }
      const box = await Store.lock(t, p), q = new URLSearchParams({ filename: 'llave.json', value: box });
      gate(h('h1', {}, 'Llave cerrada'), h('p', {}, 'Falta guardarla en tu página. El botón abre GitHub con todo escrito: solo toca "Commit changes". Tarda un minuto en publicarse.'), h('a', { className: 'pri', style: 'display:grid;place-items:center;text-decoration:none', target: '_blank', rel: 'noopener', href: `https://github.com/${CFG.keyRepo}/new/${CFG.branch}/${CFG.keyDir}?${q}` }, 'Guardar en GitHub'), h('button', { className: 'sec', style: 'text-align:center', onclick: () => { ls.set('token', t); history.replaceState(null, '', location.pathname); enter(t); } }, 'Ya la guardé, abrir el cuaderno'));
    }, field('Llave de GitHub', k), field('Frase secreta', a, 'Cinco palabras al azar o más. Mayúsculas y espacios de más no importan.'), field('Repite la frase', b)));
}

async function refresh() {
  if (!store || !db || !me || busy || sheet.open || asleep || document.hidden || Date.now() - (store.wrote || 0) < 15000) return;
  asleep = true; const before = JSON.stringify(db);
  try { await store.load(); await store.list(); if (!busy && JSON.stringify(store.db) !== before) { db = store.db; if (!sheet.open) draw(); } } catch (e) { if (e.kind === 'key') { ls.set('token'); ask('La llave cambió. Escribe la frase otra vez.'); } } finally { asleep = false; }
}
document.addEventListener('visibilitychange', refresh); setInterval(refresh, 60000);

(async () => {
  if (CFG.demo) { store = new Store.Trial(); db = store.db; return me ? draw() : who(); }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (location.hash === '#configurar') return setup();
  const t = ls.get('token'); if (t) return enter(t);
  try { (await lockedKey()) ? ask() : setup(); } catch { ask('Parece que no hay conexión.'); }
})();
}
