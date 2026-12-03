/*!
 * Decap CMS multi-upload media library
 * - Pick or drag-drop many files at once
 * - Converts images to lossless WebP in the browser (no resizing by default); other files upload untouched
 * - Commits ALL files to the repo in ONE commit via git-gateway (one Netlify build, not 30)
 * - Library tab to browse existing uploads and insert one or many
 *
 * Load AFTER the decap-cms script in admin/index.html. See README.md.
 */
(function () {
  'use strict';

  var GATEWAY = '/.netlify/git/github';

  var DEFAULTS = {
    folder: 'public/uploads',      // repo path (matches media_folder)
    public_folder: '/uploads',     // URL path saved in content (matches public_folder)
    branch: 'main',                // must match backend.branch
    max_width: 0,                  // px, 0 = never resize
    quality: 0.82,                 // 0-1, only used when lossless is false
    lossless: true,                // true = WebP with no quality loss (Chrome/Edge)
    format: 'webp',                // 'webp' | 'jpeg' | 'original'
    commit_message: 'Upload {count} media file(s) via CMS'
  };

  var IMG_RE = /\.(png|jpe?g|webp|gif|svg|avif)$/i;   // files we can show as thumbnails
  var PAGE_SIZE = 24;                                   // library thumbnails per page

  /* ---------- helpers ---------- */

  function el(tag, props, kids) {
    var n = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) {
      var v = props[k];
      if (v === false || v == null) return;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k === 'disabled') n.disabled = !!v;
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }

  function trimSlashes(s) { return String(s || '').replace(/^\/+|\/+$/g, ''); }

  function fmtSize(b) {
    if (b < 1024) return b + ' B';
    if (b < 1048576) return (b / 1024).toFixed(0) + ' KB';
    return (b / 1048576).toFixed(1) + ' MB';
  }

  function slug(s) {
    return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'file';
  }

  function splitName(name) {
    var i = name.lastIndexOf('.');
    return i > 0 ? { base: name.slice(0, i), ext: name.slice(i + 1).toLowerCase() } : { base: name, ext: '' };
  }

  function uniqueName(name, taken) {
    var p = splitName(name), out = name, n = 1;
    while (taken[out.toLowerCase()]) {
      out = p.base + '-' + n++ + (p.ext ? '.' + p.ext : '');
    }
    taken[out.toLowerCase()] = true;
    return out;
  }

  function blobToBase64(blob) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(String(r.result).split(',')[1]); };
      r.onerror = function () { reject(r.error); };
      r.readAsDataURL(blob);
    });
  }

  function pool(items, limit, worker) {
    var i = 0;
    function next() {
      if (i >= items.length) return Promise.resolve();
      var it = items[i++];
      return worker(it).then(next);
    }
    var runners = [];
    for (var k = 0; k < Math.min(limit, items.length); k++) runners.push(next());
    return Promise.all(runners);
  }

  /* ---------- compression ---------- */

  function compress(file, cfg) {
    var passthrough = { blob: file, name: file.name, changed: false };
    var isRaster = /^image\/(png|jpe?g|webp|avif)$/.test(file.type);
    if (cfg.format === 'original' || !isRaster || !window.createImageBitmap) {
      return Promise.resolve(passthrough);
    }

    return createImageBitmap(file, { imageOrientation: 'from-image' }).then(function (bmp) {
      var scale = cfg.max_width > 0 && bmp.width > cfg.max_width ? cfg.max_width / bmp.width : 1;
      var w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
      var canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      var ctx = canvas.getContext('2d');
      var mime = cfg.format === 'jpeg' ? 'image/jpeg' : 'image/webp';
      if (mime === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); }
      ctx.drawImage(bmp, 0, 0, w, h);
      if (bmp.close) bmp.close();

      return new Promise(function (resolve) {
        canvas.toBlob(function (blob) {
          // Keep the original if we didn't resize and compression made it bigger
          // Browser can't encode this format (Safari/Firefox fall back to PNG): keep the original
          if (!blob || blob.type !== mime) return resolve(passthrough);
          if (scale === 1 && blob.size >= file.size) return resolve(passthrough);
          var ext = mime === 'image/jpeg' ? 'jpg' : 'webp';
          resolve({ blob: blob, name: splitName(file.name).base + '.' + ext, changed: true });
        }, mime, (cfg.lossless && mime === 'image/webp') ? 1 : cfg.quality);
      });
    }).catch(function () { return passthrough; });
  }

  /* ---------- git-gateway API ---------- */

  function getToken() {
    var id = window.netlifyIdentity;
    var user = id && id.currentUser && id.currentUser();
    if (user && user.jwt) return user.jwt();
    var raw = localStorage.getItem('decap-cms-user') || localStorage.getItem('netlify-cms-user');
    try {
      var t = JSON.parse(raw).token;
      var tok = typeof t === 'string' ? t : t && t.access_token;
      if (tok) return Promise.resolve(tok);
    } catch (e) { /* fall through */ }
    return Promise.reject(new Error('Not logged in. Log in to the CMS and try again.'));
  }

  function api(path, opts) {
    opts = opts || {};
    return getToken().then(function (token) {
      var headers = { Authorization: 'Bearer ' + token };
      if (opts.body) headers['Content-Type'] = 'application/json';
      return fetch(GATEWAY + path, {
        method: opts.method || 'GET',
        headers: headers,
        body: opts.body ? JSON.stringify(opts.body) : undefined
      });
    }).then(function (res) {
      if (res.status === 404 && opts.allow404) return null;
      if (!res.ok) {
        return res.text().then(function (t) {
          var msg = t;
          try { msg = JSON.parse(t).message || t; } catch (e) { /* plain text */ }
          var err = new Error('GitHub (' + res.status + '): ' + msg);
          err.status = res.status;
          throw err;
        });
      }
      return res.json();
    });
  }

  function listFolder(cfg) {
    return api('/contents/' + encodeURI(trimSlashes(cfg.folder)) + '?ref=' + encodeURIComponent(cfg.branch), { allow404: true })
      .then(function (data) {
        if (!Array.isArray(data)) return [];
        return data.filter(function (f) { return f.type === 'file' && f.name !== '.gitkeep'; })
          .map(function (f) { return { name: f.name, size: f.size }; });
      });
  }

  // Creates every file in a single commit
  function commitFiles(files, cfg, onProgress) {
    var folder = trimSlashes(cfg.folder);
    var treeEntries = [], done = 0;

    return pool(files, 3, function (f) {
      return api('/git/blobs', { method: 'POST', body: { content: f.base64, encoding: 'base64' } })
        .then(function (blob) {
          treeEntries.push({ path: folder + '/' + f.name, mode: '100644', type: 'blob', sha: blob.sha });
          onProgress(++done, files.length);
        });
    }).then(function () {
      return commitEntries(treeEntries, cfg.commit_message.replace('{count}', files.length), cfg);
    });
  }

  // Applies tree entries (adds, or deletes when sha is null) as one commit
  function commitEntries(treeEntries, message, cfg) {
    function attempt(tries) {
      return api('/git/refs/heads/' + cfg.branch).then(function (ref) {
        var headSha = ref.object.sha;
        return api('/git/commits/' + headSha).then(function (head) {
          return api('/git/trees', { method: 'POST', body: { base_tree: head.tree.sha, tree: treeEntries } });
        }).then(function (tree) {
          return api('/git/commits', { method: 'POST', body: { message: message, tree: tree.sha, parents: [headSha] } });
        }).then(function (commit) {
          return api('/git/refs/heads/' + cfg.branch, { method: 'PATCH', body: { sha: commit.sha } });
        });
      }).catch(function (err) {
        // Someone else committed in between: retry on the new head
        if (tries > 1 && (err.status === 422 || err.status === 409)) return attempt(tries - 1);
        throw err;
      });
    }
    return attempt(3);
  }

  /* ---------- UI ---------- */

  var CSS = [
    '.mu-overlay{position:fixed;inset:0;background:rgba(15,15,20,.55);z-index:99999;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}',
    '.mu-panel{background:#fff;color:#1c1c24;width:min(920px,94vw);height:min(680px,90vh);border-radius:12px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.35)}',
    '.mu-head{display:flex;align-items:center;gap:8px;padding:14px 18px;border-bottom:1px solid #e6e6ec}',
    '.mu-title{font-weight:600;font-size:16px;margin-right:auto}',
    '.mu-tab{border:0;background:none;padding:7px 14px;border-radius:8px;font:inherit;cursor:pointer;color:#555}',
    '.mu-tab.on{background:#eef0ff;color:#2b3bd6;font-weight:600}',
    '.mu-x{border:0;background:none;font-size:22px;cursor:pointer;color:#777;line-height:1}',
    '.mu-body{flex:1;overflow:auto;padding:18px}',
    '.mu-drop{border:2px dashed #b9bdd6;border-radius:12px;padding:34px 16px;text-align:center;color:#555;cursor:pointer;transition:.15s}',
    '.mu-drop.over{border-color:#2b3bd6;background:#f3f4ff}',
    '.mu-drop b{display:block;font-size:15px;color:#1c1c24;margin-bottom:4px}',
    '.mu-list{margin-top:16px;display:grid;gap:8px}',
    '.mu-row{display:flex;align-items:center;gap:12px;padding:8px 10px;border:1px solid #e6e6ec;border-radius:8px}',
    '.mu-row img{width:44px;height:44px;object-fit:cover;border-radius:6px;background:#f1f1f5}',
    '.mu-name{flex:1;min-width:0;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.mu-meta{font-size:12px;color:#777;white-space:nowrap}',
    '.mu-meta.good{color:#14803c}',
    '.mu-rm{border:0;background:none;color:#a33;cursor:pointer;font-size:18px}',
    '.mu-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:12px}',
    '.mu-card{position:relative;border:2px solid transparent;border-radius:10px;overflow:hidden;cursor:pointer;background:#f6f6fa}',
    '.mu-card.sel{border-color:#2b3bd6}',
    '.mu-card img{width:100%;aspect-ratio:1;object-fit:contain;display:block;background:conic-gradient(#e4e4ea 25%,#f6f6fa 0 50%,#e4e4ea 0 75%,#f6f6fa 0) 0 0/16px 16px}',
    '.mu-bar{display:flex;align-items:center;gap:10px;margin-bottom:14px;flex-wrap:wrap}',
    '.mu-search{flex:1;min-width:160px;border:1px solid #d6d8e4;border-radius:8px;padding:8px 12px;font:inherit;font-size:13px}',
    '.mu-pg{display:flex;align-items:center;gap:8px;font-size:12px;color:#666}',
    '.mu-pg button{border:1px solid #d6d8e4;background:#fff;border-radius:6px;padding:5px 10px;cursor:pointer;font:inherit}',
    '.mu-pg button:disabled{opacity:.4;cursor:not-allowed}',
    '.mu-hint{font-size:11px;color:#888;width:100%}',
    '.mu-btn.danger{background:#fdecea;color:#b3261e}',
    '.mu-card span{display:block;font-size:11px;padding:5px 7px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#555}',
    '.mu-badge{position:absolute;top:6px;right:6px;background:#2b3bd6;color:#fff;border-radius:50%;width:22px;height:22px;font-size:12px;display:flex;align-items:center;justify-content:center}',
    '.mu-foot{display:flex;align-items:center;gap:10px;padding:12px 18px;border-top:1px solid #e6e6ec;background:#fafafc}',
    '.mu-status{flex:1;font-size:13px;color:#555}',
    '.mu-status.err{color:#b3261e}',
    '.mu-btn{border:0;border-radius:8px;padding:9px 16px;font:inherit;font-weight:600;cursor:pointer;background:#2b3bd6;color:#fff}',
    '.mu-btn.ghost{background:#eceef7;color:#333}',
    '.mu-btn:disabled{opacity:.45;cursor:not-allowed}',
    '.mu-ph{width:44px;height:44px;border-radius:6px;background:#eceef7;color:#555;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center}',
    '.mu-ph.big{width:100%;height:auto;aspect-ratio:1;border-radius:0;font-size:16px}',
    '.mu-empty{text-align:center;color:#888;padding:40px 0}'
  ].join('');

  function injectCss() {
    if (document.getElementById('mu-css')) return;
    var s = document.createElement('style');
    s.id = 'mu-css';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function Library(opts) {
    var userCfg = (opts && opts.options && opts.options.config) || {};
    var cfg = {};
    Object.keys(DEFAULTS).forEach(function (k) { cfg[k] = userCfg[k] != null ? userCfg[k] : DEFAULTS[k]; });
    cfg.public_folder = '/' + trimSlashes(cfg.public_folder);

    var handleInsert = opts.handleInsert;
    var root = null;
    var uid = 0;
    var state;

    function reset(allowMultiple) {
      state = {
        tab: 'upload', queue: [], library: [], libLoaded: false,
        selected: [], busy: false, status: '', error: false, allowMultiple: !!allowMultiple,
        page: 0, query: '', refocus: false, resetScroll: false
      };
    }

    function filtered() {
      var q = state.query.trim().toLowerCase();
      return q ? state.library.filter(function (f) { return f.name.toLowerCase().indexOf(q) >= 0; }) : state.library;
    }

    function setStatus(msg, isErr) { state.status = msg; state.error = !!isErr; render(); }

    function loadLibrary() {
      if (state.libLoaded) return Promise.resolve();
      return listFolder(cfg).then(function (files) {
        state.library = files.map(function (f) {
          return { name: f.name, size: f.size, src: cfg.public_folder + '/' + f.name };
        });
        state.libLoaded = true;
      });
    }

    function addFiles(fileList) {
      Array.prototype.slice.call(fileList).forEach(function (file) {
        var item = { id: ++uid, file: file, status: 'processing', preview: file.type.indexOf('image/') === 0 ? URL.createObjectURL(file) : null };
        state.queue.push(item);
        compress(file, cfg).then(function (res) {
          item.out = res; item.status = 'ready'; render();
        }).catch(function () {
          item.out = { blob: file, name: file.name, changed: false }; item.status = 'ready'; render();
        });
      });
      render();
    }

    function upload() {
      var items = state.queue.filter(function (q) { return q.status === 'ready'; });
      if (!items.length || state.busy) return;
      state.busy = true;
      setStatus('Checking existing files…');

      loadLibrary().then(function () {
        var taken = {};
        state.library.forEach(function (f) { taken[f.name.toLowerCase()] = true; });

        var files = items.map(function (it) {
          var p = splitName(it.out.name);
          var clean = slug(p.base) + (p.ext ? '.' + p.ext : '');
          it.finalName = uniqueName(clean, taken);
          return it;
        });

        return Promise.all(files.map(function (it) {
          return blobToBase64(it.out.blob).then(function (b64) { return { name: it.finalName, base64: b64, item: it }; });
        })).then(function (payload) {
          return commitFiles(payload, cfg, function (n, total) {
            setStatus('Uploading ' + n + ' of ' + total + '…');
          }).then(function () { return payload; });
        });
      }).then(function (payload) {
        payload.forEach(function (p) {
          state.library.unshift({
            name: p.name, size: p.item.out.blob.size,
            src: cfg.public_folder + '/' + p.name,
            local: URL.createObjectURL(p.item.out.blob)
          });
          state.selected.push(p.name);
        });
        if (!state.allowMultiple) state.selected = state.selected.slice(-1);
        state.queue = state.queue.filter(function (q) { return q.status !== 'ready'; });
        state.busy = false;
        state.tab = 'library';
        setStatus(payload.length + ' file(s) committed in one commit. Previews of new files appear on the live site after the Netlify deploy finishes.');
      }).catch(function (err) {
        state.busy = false;
        setStatus('Upload failed: ' + err.message, true);
      });
    }

    // additive = Ctrl/Cmd/Shift held: select several even when the field takes one image
    function toggle(name, additive) {
      var i = state.selected.indexOf(name);
      if (i >= 0) state.selected.splice(i, 1);
      else if (state.allowMultiple || additive) state.selected.push(name);
      else state.selected = [name];
      render();
    }

    function insert() {
      var urls = state.selected.map(function (n) { return cfg.public_folder + '/' + n; });
      if (!urls.length || !handleInsert) return;
      handleInsert(state.allowMultiple ? urls : urls[0]);
      api_hide();
    }

    function deleteSelected() {
      var names = state.selected.slice();
      if (!names.length || state.busy) return;
      var one = names.length === 1;
      var ok = window.confirm((one ? 'Delete "' + names[0] + '" from the repo?' : 'Delete ' + names.length + ' files from the repo?') +
        '\n\nAny page still using ' + (one ? 'it' : 'them') + ' will show a broken image until you replace ' + (one ? 'it' : 'them') + '.');
      if (!ok) return;

      state.busy = true;
      setStatus('Deleting…');
      var folder = trimSlashes(cfg.folder);
      var entries = names.map(function (n) { return { path: folder + '/' + n, mode: '100644', type: 'blob', sha: null }; });

      commitEntries(entries, 'Delete ' + names.length + ' media file(s) via CMS', cfg).then(function () {
        state.library = state.library.filter(function (f) { return names.indexOf(f.name) < 0; });
        state.selected = [];
        state.busy = false;
        setStatus(names.length + ' file(s) deleted in one commit.');
      }).catch(function (err) {
        state.busy = false;
        setStatus('Delete failed: ' + err.message, true);
      });
    }

    function goPage(p) {
      state.page = p;
      state.resetScroll = true;
      render();
    }

    /* --- render --- */

    function uploadTab() {
      var input = el('input', { type: 'file', multiple: true, style: 'display:none',
        onchange: function (e) { addFiles(e.target.files); e.target.value = ''; } });

      var drop = el('div', { class: 'mu-drop',
        onclick: function () { input.click(); },
        ondragover: function (e) { e.preventDefault(); drop.classList.add('over'); },
        ondragleave: function () { drop.classList.remove('over'); },
        ondrop: function (e) { e.preventDefault(); drop.classList.remove('over'); addFiles(e.dataTransfer.files); }
      }, [
        el('b', { text: 'Drop files here or click to choose' }),
        el('div', { text: 'Select as many as you like. Images are converted in your browser, other files upload as they are, then everything is committed together.' }),
        input
      ]);

      var list = el('div', { class: 'mu-list' }, state.queue.map(function (q) {
        var meta, cls = 'mu-meta';
        if (q.status === 'processing') meta = 'Compressing…';
        else if (q.out.changed) { meta = fmtSize(q.file.size) + ' → ' + fmtSize(q.out.blob.size); cls += ' good'; }
        else meta = fmtSize(q.file.size) + ' (unchanged)';
        return el('div', { class: 'mu-row' }, [
          q.preview ? el('img', { src: q.preview, alt: '' }) : el('div', { class: 'mu-ph', text: (splitName(q.file.name).ext || 'file').toUpperCase().slice(0, 4) }),
          el('div', { class: 'mu-name', text: q.out ? q.out.name : q.file.name }),
          el('div', { class: cls, text: meta }),
          el('button', { class: 'mu-rm', title: 'Remove', disabled: state.busy, onclick: function () {
            state.queue = state.queue.filter(function (x) { return x !== q; }); render();
          }, text: '×' })
        ]);
      }));

      return el('div', {}, [drop, list]);
    }

    function libraryTab() {
      if (!state.libLoaded) {
        loadLibrary().then(render).catch(function (e) { setStatus('Could not load library: ' + e.message, true); });
        return el('div', { class: 'mu-empty', text: 'Loading library…' });
      }
      if (!state.library.length) return el('div', { class: 'mu-empty', text: 'No files in ' + trimSlashes(cfg.folder) + ' yet.' });

      var list = filtered();
      var pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
      if (state.page >= pages) state.page = pages - 1;
      var slice = list.slice(state.page * PAGE_SIZE, (state.page + 1) * PAGE_SIZE);

      var bar = el('div', { class: 'mu-bar' }, [
        el('input', { class: 'mu-search', type: 'search', placeholder: 'Search files…', value: state.query,
          oninput: function (e) { state.query = e.target.value; state.page = 0; state.refocus = true; render(); } }),
        el('div', { class: 'mu-pg' }, [
          el('button', { disabled: state.page === 0, text: '‹ Prev', onclick: function () { goPage(state.page - 1); } }),
          el('span', { text: 'Page ' + (state.page + 1) + ' of ' + pages + ' · ' + list.length + ' file' + (list.length === 1 ? '' : 's') }),
          el('button', { disabled: state.page >= pages - 1, text: 'Next ›', onclick: function () { goPage(state.page + 1); } })
        ]),
        state.allowMultiple ? null : el('div', { class: 'mu-hint', text: 'Hold Ctrl/Cmd or Shift while clicking to select several (for deleting).' })
      ]);

      if (!slice.length) return el('div', {}, [bar, el('div', { class: 'mu-empty', text: 'No files match "' + state.query + '".' })]);

      var grid = el('div', { class: 'mu-grid' }, slice.map(function (f) {
        var idx = state.selected.indexOf(f.name);
        return el('div', { class: 'mu-card' + (idx >= 0 ? ' sel' : ''),
          onclick: function (e) { toggle(f.name, e.ctrlKey || e.metaKey || e.shiftKey); } }, [
          IMG_RE.test(f.name)
            ? el('img', { src: f.local || f.src, alt: '', loading: 'lazy', decoding: 'async' })
            : el('div', { class: 'mu-ph big', text: (splitName(f.name).ext || 'file').toUpperCase().slice(0, 4) }),
          idx >= 0 ? el('div', { class: 'mu-badge', text: (state.allowMultiple || state.selected.length > 1) ? String(idx + 1) : '✓' }) : null,
          el('span', { text: f.name })
        ]);
      }));

      return el('div', {}, [bar, grid]);
    }

    function render() {
      if (!root) return;
      var readyCount = state.queue.filter(function (q) { return q.status === 'ready'; }).length;

      var oldBody = root.querySelector('.mu-body');
      var scroll = oldBody ? oldBody.scrollTop : 0;

      root.innerHTML = '';
      var panel = el('div', { class: 'mu-panel' }, [
        el('div', { class: 'mu-head' }, [
          el('div', { class: 'mu-title', text: 'Media library' }),
          el('button', { class: 'mu-tab' + (state.tab === 'upload' ? ' on' : ''), text: 'Upload', onclick: function () { state.tab = 'upload'; render(); } }),
          el('button', { class: 'mu-tab' + (state.tab === 'library' ? ' on' : ''), text: 'Library', onclick: function () { state.tab = 'library'; render(); } }),
          el('button', { class: 'mu-x', title: 'Close', text: '×', onclick: api_hide })
        ]),
        el('div', { class: 'mu-body' }, [state.tab === 'upload' ? uploadTab() : libraryTab()]),
        el('div', { class: 'mu-foot' }, [
          el('div', { class: 'mu-status' + (state.error ? ' err' : ''), text: state.status }),
          state.tab === 'upload'
            ? el('button', { class: 'mu-btn', disabled: state.busy || !readyCount,
                text: readyCount ? 'Upload ' + readyCount + ' file' + (readyCount > 1 ? 's' : '') : 'Upload', onclick: upload })
            : el('div', { style: 'display:flex;gap:8px' }, [
                el('button', { class: 'mu-btn danger', disabled: state.busy || !state.selected.length,
                  text: state.selected.length > 1 ? 'Delete ' + state.selected.length : 'Delete', onclick: deleteSelected }),
                handleInsert ? el('button', { class: 'mu-btn',
                  disabled: state.busy || !state.selected.length || (!state.allowMultiple && state.selected.length > 1),
                  text: state.selected.length > 1 && state.allowMultiple ? 'Insert ' + state.selected.length + ' files' : 'Insert', onclick: insert }) : null
              ])
        ])
      ]);
      root.appendChild(panel);

      var body = root.querySelector('.mu-body');
      if (body) body.scrollTop = state.resetScroll ? 0 : scroll;
      state.resetScroll = false;
      if (state.refocus) {
        state.refocus = false;
        var s = root.querySelector('.mu-search');
        if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); }
      }
    }

    function api_hide() {
      if (root && root.parentNode) root.parentNode.removeChild(root);
      root = null;
    }

    return {
      show: function (showOpts) {
        injectCss();
        api_hide();
        reset(showOpts && showOpts.allowMultiple);
        root = el('div', { class: 'mu-overlay', onmousedown: function (e) { if (e.target === root) api_hide(); } });
        document.body.appendChild(root);
        render();
      },
      hide: api_hide,
      onClearControl: function () {},
      onRemoveControl: function () {},
      enableStandalone: function () { return true; }
    };
  }

  var lib = {
    name: 'multi-upload',
    init: function (opts) { return Promise.resolve(Library(opts || {})); }
  };

  function register() {
    if (window.CMS && window.CMS.registerMediaLibrary) {
      window.CMS.registerMediaLibrary(lib);
    } else {
      console.error('[multi-upload] CMS not found. Load this script after decap-cms.');
    }
  }
  register();
})();
