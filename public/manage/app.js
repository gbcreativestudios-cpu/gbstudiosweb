// The admin panel. No libraries, no build step: works the same on any website.
// What can be edited is described in client.js.
(() => {
  const SITE = window.SITE_ADMIN;
  const app = document.getElementById('app');

  // --- small helpers ---
  const h = (tag, props = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'value' || k === 'checked' || k === 'muted') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    el.append(...kids.flat(3).filter((x) => x || x === 0));
    return el;
  };
  const PATHS = {
    home: 'M3 11l9-8 9 8M5 9.5V21h14V9.5M10 21v-6h4v6', grid: 'M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z',
    user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 3.6-6 8-6s8 2 8 6', quote: 'M21 12a8 8 0 01-8 8H4l2-3a8 8 0 1115-5zM9 10h7M9 14h4',
    mail: 'M3 5h18v14H3zM3 6l9 7 9-7', out: 'M15 4h5v16h-5M10 8l-4 4 4 4M6 12h10', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z',
    plus: 'M12 5v14M5 12h14', back: 'M15 5l-7 7 7 7', up: 'M12 19V5M6 11l6-6 6 6', left: 'M19 12H5M11 6l-6 6 6 6', right: 'M5 12h14M13 6l6 6-6 6', down: 'M12 5v14M6 13l6 6 6-6',
    key: 'M8 15a4 4 0 100-8 4 4 0 000 8zM12 11h9M18 11v4', x: 'M6 6l12 12M18 6L6 18', image: 'M4 4h16v16H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01', desktop: 'M3 4h18v12H3zM8 20h8M12 16v4', phone: 'M7 2h10v20H7zM11 18h2', search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l5 5', check: 'M4 12l5 5L20 6',
  };
  const icon = (name, size = 18) => {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    Object.entries({ viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }).forEach(([k, v]) => s.setAttribute(k, v));
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', PATHS[name]); s.append(p);
    return s;
  };
  const get = (o, path) => path.split('.').reduce((v, k) => v?.[k], o);
  const set = (o, path, value) => {
    const keys = path.split('.'); const last = keys.pop();
    keys.reduce((v, k) => (v[k] && typeof v[k] === 'object' ? v[k] : (v[k] = {})), o)[last] = value;
  };
  const copy = (o) => JSON.parse(JSON.stringify(o));
  const slugify = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70);
  const asList = (v) => (Array.isArray(v) ? v : v ? [v] : []);
  const api = async (action, options = {}) => {
    let res;
    try { res = await fetch(`/api/admin/${action}`, { credentials: 'same-origin', ...options }); }
    catch (e) { throw new Error('No connection. Check your internet and try again.'); }
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && action !== 'login') { expired(); throw new Error('Please log in again.'); }
    if (!res.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
    return data;
  };
  const post = (action, body) => api(action, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
  const toast = (text, bad) => {
    document.querySelector('.toast')?.remove();
    const t = h('div', { class: `toast${bad ? ' bad' : ''}`, role: 'status' }, bad ? null : icon('check'), text);
    document.body.append(t); setTimeout(() => t.remove(), 4000);
  };
  const ask = (title, text, yes) => new Promise((done) => {
    const close = (v) => { d.close(); d.remove(); done(v); };
    const d = h('dialog', { class: 'ask', oncancel: (e) => { e.preventDefault(); close(false); } }, h('h2', {}, title), h('p', {}, text),
      h('div', { class: 'row end' }, h('button', { class: 'btn', onclick: () => close(false) }, 'Cancel'), h('button', { class: 'btn danger', onclick: () => close(true) }, yes)));
    document.body.append(d); d.showModal();
  });

  const changePassword = () => {
    const box = (id, label, auto) => [h('label', { class: 'label', for: id }, label), h('input', { id, type: 'password', autocomplete: auto, required: true, minlength: id === 'pw-now' ? null : 12 })];
    const note = h('p', { class: 'error', role: 'alert' });
    const close = () => { d.close(); d.remove(); };
    const d = h('dialog', { class: 'ask', oncancel: (e) => { e.preventDefault(); close(); } }, h('form', { onsubmit: async (e) => {
      e.preventDefault(); const v = (id) => d.querySelector(`#${id}`).value; note.textContent = '';
      if (v('pw-new') !== v('pw-again')) { note.textContent = 'The two new passwords are not the same.'; return; }
      try { await post('password', { current: v('pw-now'), next: v('pw-new') }); close(); toast('Password changed'); } catch (err) { note.textContent = err.message; }
    } }, h('h2', {}, 'Change password'), h('p', {}, 'Use at least 12 characters. Other devices will be logged out.'),
    box('pw-now', 'Current password', 'current-password'), box('pw-new', 'New password', 'new-password'), box('pw-again', 'New password again', 'new-password'), note,
    h('div', { class: 'row end' }, h('button', { type: 'button', class: 'btn', onclick: close }, 'Cancel'), h('button', { class: 'btn blue' }, 'Change password'))));
    document.body.append(d); d.showModal();
  };

  // --- what is saved, and what has been changed since ---
  let saved = {}; let now = {}; // file -> content
  let tab = 'home'; let open = null; // open = file of the project/review being edited
  let device = 'desktop'; let search = ''; let focusAt = null; let relogin = false; let uploading = 0;
  let versions = {}; let info = {}; // file -> fingerprint when opened; info = about this copy of the site
  const waiting = {}; // pictures uploaded but not on the website yet: address -> { id, local }
  const changes = () => {
    const out = {};
    for (const f of new Set([...Object.keys(saved), ...Object.keys(now)])) {
      if (JSON.stringify(saved[f]) !== JSON.stringify(now[f])) out[f] = now[f] ?? null;
    }
    return out;
  };
  const inFolder = (folder) => Object.keys(now).filter((f) => f.startsWith(`${folder}/`));
  const expired = () => { if (!relogin) { relogin = true; login('You were logged out. Log in and your changes will still be here.'); } };
  window.addEventListener('beforeunload', (e) => { if (Object.keys(changes()).length) e.preventDefault(); });

  // --- live preview: the real page, showing the changes typed so far ---
  let frame, timer, shown;
  const page = () => SITE.pages.find((p) => p.id === tab);
  const previewAddress = () => {
    const p = page(); if (!p.list) return p.preview;
    const l = SITE.lists[p.list];
    return open ? l.preview(open.split('/').pop().replace('.json', '')) : l.listPreview;
  };
  const previewSpot = () => focusAt || (page().list ? SITE.lists[page().list].at : null);
  const refresh = (wait = 700) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!frame?.isConnected) return;
      try { // The whole content goes along, because the published site can be a minute behind.
        // Pictures that are not published yet are shown from this computer.
        const all = { ...Object.fromEntries(Object.keys(versions).map((f) => [f, null])), ...now };
        sessionStorage.setItem('admin-draft', Object.entries(waiting).reduce((t, [u, w]) => t.replaceAll(JSON.stringify(u), JSON.stringify(w.local)), JSON.stringify(all))); } catch (e) { /* preview then shows the saved version */ }
      const box = frame.parentElement; box.classList.add('loading');
      const address = previewAddress(); shown = address;
      frame.onload = async () => {
        if (frame.contentWindow.location.pathname === 'blank') return;
        for (let i = 0; i < 40 && !frame.contentDocument?.querySelector('footer'); i++) await new Promise((r) => setTimeout(r, 100));
        toSpot(); setTimeout(toSpot, 500); box.classList.remove('loading');
      };
      frame.contentWindow.location.replace(address === frame.contentWindow.location.pathname ? `${address}?t=${Date.now()}` : address);
    }, wait);
  };
  const toSpot = () => {
    const spot = previewSpot(); const w = frame?.contentWindow;
    if (!w?.document || !shown) return;
    let el = null;
    if (spot === 'footer') el = w.document.querySelector('footer');
    else if (spot) { const text = spot[0] === '@' ? get(now[page().file], spot.slice(1)) : spot; el = [...w.document.querySelectorAll('h1,h2,h3')].find((e) => e.textContent.includes(text)); }
    const y = el ? el.getBoundingClientRect().top + w.scrollY - 140 : 0;
    if (w.__lenis) w.__lenis.scrollTo(y, { immediate: true, force: true }); else w.scrollTo(0, y);
  };
  const fit = () => {
    if (!frame?.isConnected) return;
    const box = frame.parentElement; const w = device === 'phone' ? 390 : 1440;
    const s = Math.min(box.clientWidth / w, device === 'phone' ? box.clientHeight / 780 : 1);
    Object.assign(frame.style, { width: `${w}px`, height: `${(device === 'phone' ? 780 : box.clientHeight / s)}px`, transform: `scale(${s})`, left: `${Math.max(0, (box.clientWidth - w * s) / 2)}px` });
  };
  window.addEventListener('resize', fit);

  const changed = (redraw) => { bar(); refresh(); if (redraw) draw(); };

  // --- pictures: made smaller in the browser, then uploaded ---
  const upload = async (file) => {
    let blob = file;
    if (!/^image\//.test(file.type)) throw new Error('Please choose a picture.');
    try {
      const bmp = await createImageBitmap(file); const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
      const c = h('canvas', { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      const small = await new Promise((r) => c.toBlob(r, 'image/webp', 0.92));
      if (small && (small.size < file.size || k < 1)) blob = small;
      for (let q = 0.85; blob.size > 3.9e6 && q > 0.4; q -= 0.15) blob = await new Promise((r) => c.toBlob(r, 'image/webp', q));
    } catch (e) { throw new Error('That picture could not be opened. Try a JPG or PNG.'); }
    const { url, id } = await api(`upload?name=${encodeURIComponent(file.name)}`, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: blob });
    waiting[url] = { id, local: URL.createObjectURL(blob) };
    return url;
  };
  const pick = (many, done) => {
    const input = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', multiple: many, onchange: async () => {
      uploading += 1; bar();
      try { toast('Uploading…'); const urls = []; for (const f of input.files) urls.push(await upload(f)); done(urls); toast(urls.length > 1 ? 'Pictures added' : 'Picture added'); }
      catch (e) { toast(e.message, true); }
      uploading -= 1; bar();
    } });
    input.click();
  };
  const isVideo = (u) => /\.(mp4|webm|mov)$/i.test(u || '');
  const media = (url) => (isVideo(url) ? h('video', { src: url, muted: true, preload: 'metadata' }) : h('img', { src: waiting[url]?.local || url, alt: '', loading: 'lazy' }));

  // --- the boxes you fill in ---
  const grow = (el) => { el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 2}px`; };
  const move = (list, i, by) => { const [x] = list.splice(i, 1); list.splice(i + by, 0, x); };
  const tools = (list, i, commit, sideways) => h('div', { class: 'tools' },
    h('button', { type: 'button', class: 'mini', 'aria-label': 'Move earlier', disabled: i === 0, onclick: () => { move(list, i, -1); commit(); } }, icon(sideways ? 'left' : 'up', 15)),
    h('button', { type: 'button', class: 'mini', 'aria-label': 'Move later', disabled: i === list.length - 1, onclick: () => { move(list, i, 1); commit(); } }, icon(sideways ? 'right' : 'down', 15)),
    h('button', { type: 'button', class: 'mini', 'aria-label': 'Remove', onclick: () => { list.splice(i, 1); commit(); } }, icon('x', 15)));
  const imageBox = (url, onPick, onClear) => h('div', { class: 'image' },
    url ? media(url) : h('div', { class: 'empty' }, icon('image', 26)),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn', onclick: () => pick(false, ([u]) => onPick(u)) }, url ? 'Change picture' : 'Choose picture'),
      url && onClear && h('button', { type: 'button', class: 'btn quiet', onclick: onClear }, 'Remove')));

  const control = (f, file, id) => {
    const data = now[file]; const value = get(data, f.k);
    const put = (v, redraw) => { set(data, f.k, v); changed(redraw); };
    if (f.type === 'text') return h('input', { id, type: 'text', value: value ?? '', oninput: (e) => put(e.target.value) });
    if (f.type === 'area') { const a = h('textarea', { id, rows: 2, value: value ?? '', oninput: (e) => { grow(a); put(e.target.value); } }); requestAnimationFrame(() => grow(a)); return a; }
    if (f.type === 'select') {
      const options = f.from ? inFolder(f.from).map((p) => now[p]).sort((a, b) => (a.order || 0) - (b.order || 0)).map((c) => [c.name, c.name]) : f.options;
      return h('select', { id, onchange: (e) => put(e.target.value) }, !value && h('option', { value: '' }, 'Choose…'), options.map(([v, l]) => h('option', { value: v, selected: v === value }, l)));
    }
    if (f.type === 'toggle') return h('label', { class: 'switch' }, h('input', { id, type: 'checkbox', checked: !!value, onchange: (e) => put(e.target.checked) }), h('span', { class: 'knob' }), f.label);
    if (f.type === 'stars') return h('div', { class: 'stars' }, [1, 2, 3, 4, 5].map((n) => h('button', { type: 'button', class: n <= value ? 'on' : '', 'aria-label': `${n} stars`, onclick: () => put(n, true) }, '★')));
    if (f.type === 'image') return imageBox(value, (u) => { if (f.twin && get(data, f.twin) === (value || '')) set(data, f.twin, u); put(u, true); }, f.required ? null : () => put('', true));
    if (f.type === 'images') {
      const list = asList(value).slice(); const commit = () => put(list, true);
      return h('div', { class: 'images' }, list.map((u, i) => h('div', { class: 'shot' }, media(u), tools(list, i, commit, true))),
        h('button', { type: 'button', class: 'add', onclick: () => pick(true, (urls) => put([...asList(get(data, f.k)), ...urls], true)) }, icon('plus', 22), 'Add pictures'));
    }
    if (f.type === 'blocks') {
      const list = value || []; const commit = () => put(list, true);
      const words = (b, k, label) => { const a = h('textarea', { rows: 1, 'aria-label': label, placeholder: label, value: b[k] ?? '', oninput: () => { grow(a); b[k] = a.value; put(list); } }); requestAnimationFrame(() => grow(a)); return a; };
      return h('div', { class: 'blocks' }, list.map((b, i) => {
        const pics = ['url', 'image', 'img1', 'img2', 'img3'].filter((k) => typeof b[k] === 'string' && b[k]);
        return h('div', { class: 'block' },
          h('div', { class: 'grow' },
            'title' in b && words(b, 'title', 'Heading'), 'subtitle' in b && words(b, 'subtitle', 'Text under the heading'), 'text' in b && words(b, 'text', 'Text'),
            pics.length > 0 && h('div', { class: 'pics' }, pics.map((k) => h('button', { type: 'button', class: 'swap', 'aria-label': 'Change this picture', onclick: () => pick(false, ([u]) => { b[k] = u; commit(); }) }, media(b[k]), h('span', {}, 'Change')))),
            asList(b.images).length > 0 && h('div', { class: 'pics' }, b.images.map((u) => h('div', { class: 'swap' }, media(typeof u === 'string' ? u : u.image))))),
          tools(list, i, commit));
      }), h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn', onclick: () => pick(true, (urls) => { urls.forEach((url) => list.push({ type: 'showcase', url, drift: false })); commit(); }) }, icon('plus', 16), 'Add pictures'),
        h('button', { type: 'button', class: 'btn', onclick: () => { list.push({ type: 'text', text: '' }); commit(); } }, icon('plus', 16), 'Add text')));
    }
    return null;
  };
  const form = (groups, file) => groups.filter((g) => !g.when || g.when(now[file])).map((g) => h('section', { class: 'card' }, h('h2', {}, g.title),
    h('div', { class: 'fields' }, g.fields.filter((f) => !f.when || f.when(now[file])).map((f) => {
      const id = `f-${f.k}`; const single = ['text', 'area', 'select'].includes(f.type);
      return h('div', { class: `field${f.half ? ' half' : ''}`, onfocusin: () => { const at = f.at || null; if (at !== focusAt) { focusAt = at; toSpot(); } } },
        f.type !== 'toggle' && h(single ? 'label' : 'div', { class: 'label', for: single ? id : null }, f.label), control(f, file, id), f.hint && h('p', { class: 'hint' }, f.hint));
    }))));

  // --- lists (projects, reviews) ---
  const drawList = (l) => {
    const files = inFolder(l.folder).filter((f) => `${now[f][l.title]} ${now[f][l.subtitle]}`.toLowerCase().includes(search.toLowerCase()))
      .sort((a, b) => (parseInt(now[b].year, 10) || 0) - (parseInt(now[a].year, 10) || 0) || String(now[a][l.title]).localeCompare(now[b][l.title]));
    const tiles = files.map((f) => h('button', { class: l.text ? 'tile wide' : 'tile', onclick: () => { open = f; focusAt = null; draw(); refresh(0); } },
      h('div', { class: 'thumb' }, get(now[f], l.picture) ? media(get(now[f], l.picture)) : icon(l.text ? 'user' : 'image', 24)),
      h('div', { class: 'grow' }, h('strong', {}, now[f][l.title] || 'Untitled'), h('span', {}, now[f][l.subtitle] || ''), l.text && h('p', {}, now[f][l.text]))));
    return [h('div', { class: 'row listbar' },
      h('label', { class: 'search' }, icon('search', 16), h('input', { type: 'search', placeholder: `Search ${l.one}s`, 'aria-label': `Search ${l.one}s`, value: search, oninput: (e) => { search = e.target.value; const at = e.target.selectionStart; draw(); const i = app.querySelector('.search input'); i.focus(); i.setSelectionRange(at, at); } })),
      h('button', { class: 'btn blue', onclick: () => { let n = 1; while (now[`${l.folder}/new-${l.one}-${n}.json`]) n += 1; open = `${l.folder}/new-${l.one}-${n}.json`; now[open] = copy(l.blank); search = ''; draw(); bar(); app.querySelector('.fields input, .fields textarea')?.focus(); refresh(0); } }, icon('plus', 16), `Add ${l.one}`)),
    files.length ? h('div', { class: l.text ? 'tiles one' : 'tiles' }, tiles) : h('p', { class: 'hint' }, 'Nothing found.')];
  };

  // --- save ---
  const missing = () => {
    for (const f of Object.keys(changes())) {
      const l = Object.values(SITE.lists).find((x) => f.startsWith(`${x.folder}/`)); if (!l || !now[f]) continue;
      for (const fl of l.groups.flatMap((g) => g.fields)) if (fl.required && !get(now[f], fl.k)) return { f, text: `Please fill in “${fl.label}” for ${now[f][l.title] || `the new ${l.one}`}.` };
    }
    return null;
  };
  const save = async () => {
    const gap = missing(); if (gap) { const p = SITE.pages.find((x) => x.list && gap.f.startsWith(`${SITE.lists[x.list].folder}/`)); tab = p.id; open = gap.f; draw(); refresh(0); toast(gap.text, true); return; }
    // A new project or review gets its address from its name
    for (const l of Object.values(SITE.lists)) for (const f of inFolder(l.folder)) {
      if (saved[f] || !f.startsWith(`${l.folder}/new-${l.one}-`)) continue;
      const base = slugify(now[f][l.title]) || l.one; let to = `${l.folder}/${base}.json`; let n = 2;
      while (now[to]) { to = `${l.folder}/${base}-${n}.json`; n += 1; }
      now[to] = now[f]; delete now[f]; if (open === f) open = to;
    }
    const files = changes(); const sent = copy(now);
    const b = app.querySelector('.save'); b.disabled = true; b.textContent = 'Saving…';
    const text = JSON.stringify(sent); // only pictures that are really used go to the website
    const uploads = Object.fromEntries(Object.entries(waiting).filter(([u]) => text.includes(JSON.stringify(u))).map(([u, w]) => [`public${u}`, w.id]));
    try {
      const done = await post('save', { files, uploads, versions: Object.fromEntries(Object.keys(files).map((f) => [f, versions[f] || null])) });
      Object.assign(versions, done.versions); saved = sent;
      toast(!info.hosted ? 'Saved. Your website is updated.' : info.preview ? 'Saved to this preview. It updates in a minute or two.' : 'Saved. Your website updates in a minute or two.'); draw(); refresh(600);
    } catch (e) { toast(e.message, true); bar(); }
  };
  const bar = () => {
    const n = Object.keys(changes()).length; const b = app.querySelector('.save'); if (!b) return;
    b.disabled = !n || uploading > 0; b.textContent = uploading ? 'Uploading…' : 'Save changes';
    app.querySelector('.status').textContent = n ? 'Changes not saved yet' : 'Everything is saved';
    app.querySelector('.status').classList.toggle('dirty', !!n); app.querySelector('.undo').hidden = !n;
  };

  // --- screens ---
  const go = (id) => { tab = id; open = null; search = ''; focusAt = null; draw(); refresh(0); app.querySelector('.editor').scrollTop = 0; };
  const draw = () => {
    const p = page(); const l = p.list && SITE.lists[p.list];
    if (open && !now[open]) open = null;
    const body = app.querySelector('.body'); const at = app.querySelector('.editor').scrollTop;
    app.querySelectorAll('.side [data-tab]').forEach((b) => { b.classList.toggle('on', b.dataset.tab === tab); b.toggleAttribute('aria-current', b.dataset.tab === tab); });
    const one = l && open;
    app.querySelector('.title').replaceChildren(one ? h('button', { class: 'mini', 'aria-label': `Back to ${l.one}s`, onclick: () => { open = null; focusAt = null; draw(); refresh(0); } }, icon('back', 18)) : '', h('h1', {}, one ? now[open][l.title] || `New ${l.one}` : p.label));
    body.replaceChildren(...(one ? [...form(l.groups, open), h('button', { class: 'btn danger-line', onclick: async () => {
      if (!(await ask(`Delete this ${l.one}?`, 'It comes off your website when you press Save changes.', 'Delete'))) return;
      delete now[open]; open = null; draw(); bar(); refresh(0);
    } }, `Delete ${l.one}`)] : l ? drawList(l) : form(p.groups, p.file)));
    app.querySelector('.editor').scrollTop = at; bar();
  };
  const panel = () => {
    frame = h('iframe', { title: 'Preview of your website', src: 'about:blank' });
    const deviceButton = (id, label) => h('button', { class: `mini${device === id ? ' on' : ''}`, 'aria-label': label, onclick: (e) => { device = id; e.currentTarget.parentElement.querySelectorAll('.mini').forEach((b) => b.classList.remove('on')); e.currentTarget.classList.add('on'); fit(); refresh(0); } }, icon(id, 18));
    app.replaceChildren(h('div', { class: 'panel' },
      h('aside', { class: 'side' }, h('img', { class: 'logo', src: SITE.logo, alt: SITE.name }),
        h('nav', { 'aria-label': 'Sections' }, SITE.pages.map((p) => h('button', { 'data-tab': p.id, onclick: () => go(p.id) }, icon(p.icon), h('span', {}, p.label)))),
        h('div', { class: 'foot' }, h('a', { href: '/', target: '_blank' }, icon('eye'), h('span', {}, 'View website')),
          h('button', { onclick: changePassword }, icon('key'), h('span', {}, 'Change password')),
          h('button', { onclick: async () => {
            if (Object.keys(changes()).length && !(await ask('Log out without saving?', 'The changes you have not saved will be lost.', 'Log out'))) return;
            try { await post('logout'); } catch (e) { toast(e.message, true); return; }
            sessionStorage.removeItem('admin-draft'); saved = {}; now = {}; tab = 'home'; open = null; login();
          } }, icon('out'), h('span', {}, 'Log out')))),
      h('main', { class: 'editor' }, h('header', { class: 'top' }, h('div', { class: 'title' }), h('div', { class: 'row' }, h('span', { class: 'status' }),
        h('button', { class: 'btn quiet undo', onclick: async () => { if (await ask('Undo your changes?', 'This puts back the last saved version.', 'Undo changes')) { now = copy(saved); draw(); refresh(0); } } }, 'Undo'),
        h('button', { class: 'save', onclick: save }, 'Save changes'))), h('div', { class: 'body' })),
      h('section', { class: 'preview', 'aria-label': 'Preview' }, h('div', { class: 'previewbar' }, h('span', {}, info.preview ? 'Preview copy: the live site is not affected' : 'Preview'), h('div', { class: 'row tight' }, deviceButton('desktop', 'Computer view'), deviceButton('phone', 'Phone view'))), h('div', { class: 'screen' }, frame))));
    draw(); fit(); refresh(0);
  };
  const enter = async () => {
    if (relogin) { relogin = false; panel(); return; } // keeps unsaved changes
    info = await api('content'); saved = info.files; versions = info.versions; now = copy(saved); panel();
  };
  const login = async (message) => {
    const note = h('p', { class: 'error', role: 'alert' }, message || '');
    const email = h('input', { id: 'email', type: 'email', autocomplete: 'username', required: true });
    const password = h('input', { id: 'password', type: 'password', autocomplete: 'current-password', required: true });
    const button = h('button', { class: 'save', type: 'submit' }, 'Log in');
    const card = h('form', { class: 'login', onsubmit: async (e) => {
      e.preventDefault(); button.disabled = true; note.textContent = '';
      try { await post('login', { email: email.value, password: password.value }); await enter(); }
      catch (err) { note.textContent = err.message; button.disabled = false; password.select(); }
    } }, h('img', { class: 'logo', src: SITE.logo, alt: SITE.name }), h('h1', {}, 'Welcome back'), h('p', { class: 'sub' }, 'Log in to update your website.'),
    h('label', { class: 'label', for: 'email' }, 'Email'), email, h('label', { class: 'label', for: 'password' }, 'Password'), password, note, button, h('a', { class: 'home', href: '/' }, 'Back to website'));
    app.replaceChildren(h('div', { class: 'loginpage' }, SITE.loginVideo && h('video', { src: SITE.loginVideo, autoplay: true, muted: true, loop: true, playsinline: true }), card));
    email.focus();
    // Only the local example offers this; a real website never does.
    const s = await api('session').catch(() => ({}));
    if (!card.isConnected) return;
    if (s.example) card.insertBefore(h('button', { type: 'button', class: 'btn', onclick: async () => { const x = await api('example-login'); email.value = x.email; password.value = x.password; } }, 'Fill in the example login'), button);
  };
  api('session').then((s) => (s.signedIn ? enter() : login())).catch((e) => login(e.message));
})();
