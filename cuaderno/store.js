// Storage. Two backends with the same methods: the private GitHub repo, and a trial one kept in memory.
(() => {
const ls = {
  get(k) { try { return localStorage.getItem('cuaderno:' + k); } catch { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem('cuaderno:' + k) : localStorage.setItem('cuaderno:' + k, v); } catch {} },
};
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = buf => { const a = new Uint8Array(buf); let s = ''; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode(...a.subarray(i, i + 32768)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
class Fail extends Error { constructor(kind, msg) { super(msg || kind); this.kind = kind; } }

// The GitHub key travels locked with the phrase: PBKDF2 then AES-GCM.
const ROUNDS = 800000;
const tidy = p => p.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
async function derive(phrase, salt, rounds) {
  const k = await crypto.subtle.importKey('raw', enc.encode(tidy(phrase)), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function lock(token, phrase) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await derive(phrase, salt, ROUNDS), enc.encode(token));
  return JSON.stringify({ v: 1, rounds: ROUNDS, salt: b64(salt), iv: b64(iv), ct: b64(ct) });
}
async function unlock(json, phrase) {
  const o = JSON.parse(json);
  try { return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(o.iv) }, await derive(phrase, unb64(o.salt), o.rounds), unb64(o.ct))); }
  catch { throw new Fail('phrase'); }
}

const DB = 'data/cuaderno.json';
class GitHub {
  constructor(token) { this.token = token; this.base = `https://api.github.com/repos/${CFG.owner}/${CFG.repo}`; this.files = new Map(); this.urls = new Map(); }
  async call(path, opt = {}, accept = 'application/vnd.github+json') {
    let r;
    try { r = await fetch(this.base + path, { cache: 'no-store', ...opt, headers: { Accept: accept, Authorization: 'Bearer ' + this.token, 'X-GitHub-Api-Version': '2022-11-28' } }); }
    catch { throw new Fail('net'); }
    if (r.ok) return r;
    if (r.status === 401) throw new Fail('key');
    if (r.status === 409 || r.status === 422) throw new Fail('conflict');
    if (r.status === 404) throw new Fail('missing');
    if (r.status === 403 || r.status === 429) throw new Fail('limit');
    throw new Fail('net');
  }
  put(path, body) { return this.call('/contents/' + path.split('/').map(encodeURIComponent).join('/'), { method: 'PUT', body: JSON.stringify({ branch: CFG.branch, ...body }) }).then(r => r.json()); }
  async load() {
    const meta = await (await this.call(`/contents/${DB}?ref=${CFG.branch}`)).json();
    if (meta.sha !== this.sha) { this.db = await (await this.call('/git/blobs/' + meta.sha, {}, 'application/vnd.github.raw+json')).json(); this.sha = meta.sha; ls.set('db', JSON.stringify(this.db)); }
    return this.db;
  }
  async list() {
    const t = await (await this.call(`/git/trees/${CFG.branch}?recursive=1`)).json();
    this.files = new Map(t.tree.filter(f => f.type === 'blob').map(f => [f.path, f.sha])); ls.set('files', JSON.stringify([...this.files]));
  }
  offline() { try { this.db = JSON.parse(ls.get('db')); this.files = new Map(JSON.parse(ls.get('files')) || []); } catch {} return this.db; }
  // Applies the change to the newest copy. If the other phone saved first, reloads and applies it again.
  async change(what, fn) {
    for (let i = 0; ; i++) {
      if (!this.sha || i) { this.sha = null; await this.load(); }
      const next = structuredClone(this.db); fn(next);
      try {
        const r = await this.put(DB, { message: what, sha: this.sha, content: b64(enc.encode(JSON.stringify(next, null, 1))) });
        this.sha = r.content.sha; this.db = next; this.wrote = Date.now(); ls.set('db', JSON.stringify(next)); return next;
      } catch (e) { if (e.kind !== 'conflict' || i > 5) throw e; await new Promise(k => setTimeout(k, 300 * (i + 1) + Math.random() * 300)); }
    }
  }
  async upload(path, blob) {
    const content = b64(await blob.arrayBuffer());
    for (let i = 0; ; i++) {
      try { const r = await this.put(path, { message: 'Agrega una imagen', content }); this.files.set(path, r.content.sha); this.urls.set(r.content.sha, Promise.resolve(URL.createObjectURL(blob))); return path; }
      catch (e) { if (e.kind !== 'conflict' || i > 4) throw e; await new Promise(k => setTimeout(k, 400 * (i + 1))); }
    }
  }
  // Changes another small JSON file of the notebook, always on its newest copy.
  async edit(path, what, fn) {
    for (let i = 0; ; i++) {
      let sha, d = {};
      try { const j = await (await this.call(`/contents/${path}?ref=${CFG.branch}`)).json(); sha = j.sha; d = JSON.parse(dec.decode(unb64(j.content.replace(/\n/g, '')))); } catch (e) { if (e.kind !== 'missing') throw e; }
      fn(d);
      try { await this.put(path, { message: what, sha, content: b64(enc.encode(JSON.stringify(d, null, 1))) }); return d; }
      catch (e) { if (e.kind !== 'conflict' || i > 4) throw e; await new Promise(k => setTimeout(k, 300 * (i + 1) + Math.random() * 300)); }
    }
  }
  photos() { return [...this.files.keys()].filter(p => /^photos\/.+\.(jpe?g|png|webp|gif|heic)$/i.test(p)); }
  url(path) {
    const sha = this.files.get(path); if (!sha) return Promise.reject(new Fail('missing'));
    if (!this.urls.has(sha)) { const p = this.fetchImage(path, sha); p.catch(() => this.urls.delete(sha)); this.urls.set(sha, p); }
    return this.urls.get(sha);
  }
  async fetchImage(path, sha) {
    let c, key = new URL('img/' + sha, location.href).href;
    try { c = await caches.open('cuaderno-img'); const hit = await c.match(key); if (hit) return URL.createObjectURL(await hit.blob()); } catch {}
    const ext = path.split('.').pop().toLowerCase(), type = 'image/' + (ext === 'jpg' ? 'jpeg' : ext);
    const blob = new Blob([await (await this.call('/git/blobs/' + sha, {}, 'application/vnd.github.raw+json')).arrayBuffer()], { type });
    try { await c?.put(key, new Response(blob, { headers: { 'Content-Type': type } })); } catch {}
    return URL.createObjectURL(blob);
  }
}

class Trial {
  constructor() { const saved = ls.get('trial7'); this.db = saved ? JSON.parse(saved) : CFG.demo.db(); this.extra = new Map(); }
  async load() { return this.db; }
  async list() {}
  offline() { return this.db; }
  async change(_, fn) { const n = structuredClone(this.db); fn(n); this.db = n; ls.set('trial7', JSON.stringify(n)); return n; }
  async upload(path, blob) { this.extra.set(path, URL.createObjectURL(blob)); return path; }
  photos() { return [...CFG.demo.photos, ...[...this.extra.keys()].filter(p => p.startsWith('photos/'))]; }
  async url(p) { if (this.extra.has(p)) return this.extra.get(p); if (/^(photos|stickers)\//.test(p) && !/\/\d{6,}/.test(p)) return p; throw new Fail('missing'); }
}

async function wipe() {
  try { for (const k of Object.keys(localStorage)) if (k.startsWith('cuaderno:')) localStorage.removeItem(k); } catch {}
  try { await caches.delete('cuaderno-img'); } catch {}
}
// Notices a new version by itself and loads it, but only at a quiet moment: nothing open, nothing half written,
// and either just back from another app or a minute without touching the screen.
const OWN = document.currentScript?.src.match(/[?&]v=(\d+)/)?.[1];
function keepFresh(free, reload) {
  let next = null, touched = 0, seen = Date.now(), asked = 0;
  for (const t of ['pointerdown', 'keydown', 'scroll']) addEventListener(t, () => { touched = Date.now(); }, { passive: true, capture: true });
  const renew = () => {
    const f = document.activeElement, writing = f && /^(INPUT|TEXTAREA)$/.test(f.tagName) && f.value;
    if (!next || document.hidden || writing || !(touched < seen || Date.now() - touched > 60000) || !free()) return;
    if (ls.get('version') === next) return; ls.set('version', next); reload();          // one try per version, so it can never loop
  };
  const look = async () => {
    if (document.hidden || Date.now() - asked < 20000) return; asked = Date.now();
    try { const r = await fetch(location.pathname, { cache: 'no-cache' }), v = r.ok && (await r.text()).match(/store\.js\?v=(\d+)/)?.[1]; if (v && +v > +OWN) { next = v; renew(); } } catch {}
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { seen = Date.now(); next ? renew() : look(); } });
  setInterval(() => next ? renew() : look(), 60000); look();
}

window.Store = { keepFresh, ls, lock, unlock, tidy, GitHub, Trial, Fail, wipe };
})();
