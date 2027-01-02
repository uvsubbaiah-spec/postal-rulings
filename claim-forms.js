/* Postal Tools, claim forms (claim-forms.html): choose a ready-made or own template, fill in what it asks for, and
   download the same form filled in. postal-claims.js reads and writes the files. The administrator chooses the
   ready-made forms; only those (blank forms) are kept on the server, never what people type. */
(function (W, D) {
  'use strict';
  var $ = function (i) { return D.getElementById(i); }, show = function (e, on) { e.hidden = !on; }, EP = null, OWN = [], SRV = { set: {}, add: [] }, M = null, CUR = null, V = {}, EXTRA = [];
  function el(t, a) { var e = D.createElement(t), i; for (i in a || {}) if (i === 'text') e.textContent = a[i]; else if (i.slice(0, 2) === 'on') e.addEventListener(i.slice(2), a[i]); else if (a[i] != null && a[i] !== false) e.setAttribute(i, a[i] === true ? '' : a[i]); for (i = 2; i < arguments.length; i++) if (arguments[i] != null) e.append(arguments[i]); return e; }
  function endpoint() { return EP || (EP = fetch('config.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (c) { if (!c.endpoint) throw new Error('The server address is missing.'); return c.endpoint; })); }
  function ask(q) { return endpoint().then(function (u) { return fetch(u + (q ? '?' + q + '&_=' : '?_=') + Date.now()); }).then(function (r) { return r.json(); }); }
  function pin() { try { return localStorage.getItem('rulings_admin') === '1' ? localStorage.getItem('rl_admin_pin') || localStorage.getItem('rulings_pin') || '' : ''; } catch (x) { return ''; } }
  function post(o) { o.pin = pin(); return endpoint().then(function (u) { return fetch(u, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(o) }); }).then(function (r) { return r.json(); }).then(function (r) { if (!r || !r.ok) throw new Error(r && /unauth|PIN/i.test(r.error || '') ? 'The PIN was not accepted. Sign in again as administrator in the app.' : (r && r.error) || 'The server did not answer.'); return r; }); }
  function bytes(b64) { var b = atob(b64), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  function b64(u) { var t = ''; for (var i = 0; i < u.length; i += 8190) t += btoa(String.fromCharCode.apply(null, u.subarray(i, i + 8190))); return t; }
  function give(blob, name) { var a = el('a', { href: URL.createObjectURL(blob), download: name }); D.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000); }
  function say(box, text, cls) { show(box, !!text); box.className = 'st ' + (cls || ''); box.lastElementChild.textContent = text || ''; }
  var note = function (t, c) { say($('cst'), t, c); }, tell = function (t, c) { say($('ast'), t, c); };

  // ---------- reading a template: Word and Excel as they are, a PDF is set out as a Word form first ----------
  function script(src) { return new Promise(function (ok, no) { var s = el('script', { src: src }); s.onload = ok; s.onerror = function () { no(new Error('A part of the tool could not be loaded. Check the internet connection.')); }; D.head.appendChild(s); }); }
  function fromPdf(u) {
    var B = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
    return (W.pdfjsLib ? Promise.resolve() : script(B + 'pdf.min.js').then(function () { W.pdfjsLib.GlobalWorkerOptions.workerSrc = B + 'pdf.worker.min.js'; })).then(function () { return W.RLPdfLay ? null : script('rl-pdf.js'); }).then(function () { return W.pdfjsLib.getDocument({ data: u, isEvalSupported: false, disableFontFace: true, fontExtraProperties: true }).promise; }).then(function (pdf) { if (pdf.numPages > 25) throw new Error('This PDF has more than 25 pages. Choose the blank form alone.'); return W.RLPdfLay.read(pdf, W.pdfjsLib); }).then(function (r) { var h = r && (r.html || r); if (!h || typeof h !== 'string') throw new Error('This PDF is a scan (a picture) or its letters cannot be read. Use the same form in Word or Excel.'); return W.RLForms.toDocx(h); }).then(function (b) { return b.arrayBuffer(); }).then(function (b) { return new Uint8Array(b); });
  }
  function load(u, name) {
    return (String.fromCharCode.apply(null, u.subarray(0, 5)) === '%PDF-' ? fromPdf(u) : Promise.resolve(u)).then(function (x) { return W.RLForms.open(x, name).then(function (m) { m.bytes = x; if (!m.F.length) m.none = 1; return m; }); });
  }
  function file(f) { if (f.size > 15e6) return Promise.reject(new Error('The file is too large (over 15 MB).')); return f.arrayBuffer().then(function (b) { return load(new Uint8Array(b), f.name); }); }

  // ---------- the list of ready-made forms ----------
  function forms(all) { return OWN.map(function (f) { var s = (SRV.set || {})[f.id] || {}; return Object.assign({}, f, s, { id: f.id, own: 1, file: f.file }); }).concat((SRV.add || [])).filter(function (f) { return all || !f.off; }); }
  function list() {
    var box = $('ready'), G = {}, N = []; box.textContent = ''; forms().forEach(function (f) { if (!G[f.group]) { G[f.group] = []; N.push(f.group); } G[f.group].push(f); });
    N.forEach(function (g) { var p = el('div', { 'class': 'pick' }); G[g].forEach(function (f) { p.append(el('button', { type: 'button', 'data-f': f.id, 'aria-pressed': CUR && CUR.id === f.id ? 'true' : 'false', onclick: function () { use(f); } }, el('b', { text: f.name }), f.note ? el('span', { text: f.note }) : null)); }); box.append(el('div', { 'class': 'grp' }, el('h3', { text: g }), p)); });
  }
  function fetched(f) { return f.own ? fetch(f.file, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('The form could not be fetched.'); return r.arrayBuffer(); }).then(function (b) { return new Uint8Array(b); }) : ask('tool=claims&t=' + encodeURIComponent(f.id)).then(function (r) { if (!r.ok || !r.b64) throw new Error(r.error || 'The form could not be fetched.'); return bytes(r.b64); }); }
  function use(f) { note('Opening “' + f.name + '”…'); fetched(f).then(function (u) { return load(u, f.name); }).then(function (m) { open(m, f); }).catch(function (x) { note(x.message, 'no'); }); }
  $('own').addEventListener('change', function () { var f = this.files[0], me = this; if (!f) return; note('Reading “' + f.name + '”…'); file(f).then(function (m) { open(m, { id: 'own:' + f.name, name: f.name.replace(/\.\w+$/, ''), note: '' }); }).catch(function (x) { note(x.message, 'no'); }).then(function () { me.value = ''; }); });

  // ---------- filling in ----------
  var OFFICE = /bill section|office use|use in office|check ?-? ?list|controlling officer|register of|head of institution|from the head|filled (?:in|up) by the office|countersign/i;
  function memo(id) { return 'pt_claim:' + id; }
  function open(m, f) {
    M = m; CUR = f; V = {}; EXTRA = []; var old = null; try { old = JSON.parse(localStorage.getItem(memo(f.id)) || 'null'); } catch (x) {} $('keep').checked = !!old;
    var O = f.fields || {}; M.F.forEach(function (x) { var o = O[x.id]; x.off = !!(o && o.h); if (o && o.n) x.label = o.n; }); if (old) { (old.extra || []).forEach(function (q) { add(q, true); }); V = old.v || {}; }
    $('fname').textContent = f.name; $('fnote').textContent = f.note || ''; note(M.none ? 'No blanks were found in this form. Add the fields yourself below.' : '“' + f.name + '” is open. ' + M.F.filter(function (x) { return !x.off; }).length + ' fields were found.', M.none ? 'no' : 'ok'); show($('fillin'), true); draw(); miss(); list(); $('fillin').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }
  function box(x, v, set, id, label) {
    var k = x.kind, e; if (k === 'check') { e = el('input', { type: 'checkbox', id: id, style: 'width:22px;height:22px;display:block;margin-top:8px' }); e.checked = !!v; e.addEventListener('change', function () { set(e.checked); }); return e; }
    if (k === 'choice') { e = el('select', { 'class': 'in', id: id }, el('option', { value: '', text: 'Choose' })); (x.opts || []).forEach(function (o) { e.append(el('option', { value: o, text: o })); }); } else if (k === 'long') e = el('textarea', { 'class': 'in', id: id, rows: 2, style: 'min-height:64px' }); else e = el('input', { 'class': 'in', id: id, type: k === 'date' ? 'date' : 'text', inputmode: k === 'number' ? 'decimal' : null, list: k === 'yes' ? 'yn' : null, placeholder: k === 'words' ? 'Written by itself from the amount' : null });
    if (label) e.setAttribute('aria-label', label); e.value = v || ''; e.addEventListener(k === 'choice' || k === 'date' ? 'change' : 'input', function () { set(e.value); }); return e;
  }
  var MONEY = /amount|fare|\brs\b|\u20b9|charge|price|paid|cost|claimed|total|distance|\bkms?\b/i;
  function num(s) { s = String(s || '').replace(/[,\s\u20b9]|rs\.?/gi, ''); return /^-?\d*\.?\d+$/.test(s) ? +s : null; }
  function rows(x) {
    var C = x.cols.map(function (c, i) { return { c: c, i: i }; }).filter(function (q) { return !q.c.set && !q.c.auto; }), tb = el('tbody'), tot = el('p', { 'class': 'sum', 'aria-live': 'polite' }), R = V[x.id] = (V[x.id] && V[x.id].length ? V[x.id] : [[]]), max = x.pl.k === 'xrows' ? x.pl.n : 200;
    function sums() { var t = C.filter(function (q) { return q.c.kind === 'number' && MONEY.test(q.c.n); }).map(function (q) { var n = 0, any = 0; R.forEach(function (r) { var y = num(r[q.i]); if (y != null) { n += y; any++; } }); return any > 1 ? q.c.n + ': ' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : ''; }).filter(Boolean); tot.textContent = t.length ? 'Total of ' + t.join('; ') : ''; }
    function paint() { tb.textContent = ''; R.forEach(function (r, ri) { var tr = el('tr'); C.forEach(function (q) { tr.append(el('td', { 'data-h': q.c.n }, box(q.c.kind === 'long' ? { kind: 'text' } : q.c, r[q.i], function (y) { r[q.i] = y; sums(); count(); }, null, q.c.n + ', row ' + (ri + 1)))); }); tr.append(el('td', {}, el('button', { type: 'button', 'class': 'x', title: 'Remove this row', 'aria-label': 'Remove row ' + (ri + 1), text: '\u00d7', onclick: function () { R.splice(ri, 1); if (!R.length) R.push([]); paint(); count(); } }))); tb.append(tr); }); sums(); }
    var add_ = el('button', { type: 'button', 'class': 'b s', text: 'Add a row', onclick: function () { if (R.length >= max) { tot.textContent = 'This form has room for ' + max + ' rows.'; return; } R.push([]); paint(); var i = tb.lastElementChild.querySelector('input,select'); if (i) i.focus(); } }); paint();
    return el('div', { 'class': 'w' }, el('p', { style: 'font-weight:700;margin:0 0 6px', text: x.label || x.name }), el('div', { 'class': 'rt' }, el('table', {}, el('thead', {}, el('tr', {})), tb)), el('div', { 'class': 'row', style: 'margin-top:8px' }, add_), tot);
  }
  function draw() {
    var host = $('fields'), last = null, g = null; host.textContent = ''; host.append(el('datalist', { id: 'yn' }, el('option', { value: 'Yes' }), el('option', { value: 'No' }), el('option', { value: 'Not applicable' })));
    M.F.concat(EXTRA).forEach(function (x, i) {
      if (x.off) return; if (x.sect !== last || !g) { last = x.sect; g = el('div', { 'class': 'ff' }); if (last && OFFICE.test(last)) host.append(el('details', { 'class': 'sec' }, el('summary', { text: last }), el('p', { 'class': 'soft', text: 'Usually filled in by the office. Leave it empty unless you were told to fill it in.' }), g)); else host.append(el('div', { 'class': 'sec' }, last ? el('h3', { text: last }) : null, g)); }
      if (x.kind === 'rows') { var r = rows(x), hr = r.querySelector('thead tr'); x.cols.forEach(function (c) { if (!c.set && !c.auto) hr.append(el('th', { scope: 'col', text: c.n })); }); hr.append(el('th', {}, el('span', { style: 'position:absolute;clip-path:inset(50%)', text: 'Remove' }))); g.append(r); return; }
      var id = 'f' + i, b = box(x, V[x.id], function (y) { V[x.id] = y; count(); }, id); g.append(el('label', { 'class': 'f' + (x.kind === 'long' || (x.label || x.name).length > 70 ? ' w' : ''), 'for': id }, x.label || x.name, x.ctx && !x.label ? el('small', { 'class': 'c', text: x.ctx }) : null, b));
    }); count();
  }
  function full(x) { var v = V[x.id]; return x.kind === 'rows' ? !!v && v.some(function (r) { return r.some(Boolean); }) : v != null && v !== '' && v !== false; }
  function count() { var A = M.F.concat(EXTRA).filter(function (x) { return !x.off && !(x.sect && OFFICE.test(x.sect)); }), n = A.filter(full).length; $('left').textContent = n + ' of ' + A.length + ' fields filled in. Empty ones stay blank in the form.'; if ($('keep').checked) keep(); }
  var kt = 0; function keep() { clearTimeout(kt); kt = setTimeout(function () { try { if ($('keep').checked) localStorage.setItem(memo(CUR.id), JSON.stringify({ v: V, extra: EXTRA.map(function (x) { return x.q; }) })); else localStorage.removeItem(memo(CUR.id)); } catch (x) {} }, 300); }
  $('keep').addEventListener('change', keep);
  $('clear').addEventListener('click', function () { V = {}; draw(); keep(); });
  // amounts in words, where the form asks for them and nothing was typed
  function values() { var o = {}, last = ''; M.F.concat(EXTRA).forEach(function (x) { var v = V[x.id]; if (x.kind === 'number' && num(v) != null) last = v; if (x.kind === 'words' && !v && last && num(last) != null) v = W.RLForms.words(num(last)); if (x.kind === 'number' && num(v) != null) v = String(num(v)); if (v != null && !x.off) o[x.id] = v; }); return o; }
  $('ff').addEventListener('submit', function (ev) {
    ev.preventDefault(); var b = $('get'); b.disabled = true; Promise.resolve().then(function () { return W.RLForms.fill(M, M.F.concat(EXTRA), values()); }).then(function (z) { var d = new Date(), n = function (x) { return ('0' + x).slice(-2); }; give(z, CUR.name.replace(/[\\\/:*?"<>|]+/g, ' ').trim() + ' ' + n(d.getDate()) + '.' + n(d.getMonth() + 1) + '.' + d.getFullYear() + '.' + M.type); $('left').textContent = 'The filled form is in your Downloads folder. Read it through before you sign it.'; }).catch(function (x) { $('left').textContent = 'The form could not be written: ' + x.message; }).then(function () { b.disabled = false; });
  });
  // a field the tool did not see: a line of a Word form, or a cell of an Excel sheet
  function miss() { var X = M.type === 'xlsx', L = $('mlist'); L.textContent = ''; $('mline').value = ''; show($('mmsg'), false); $('mlab').textContent = X ? 'Cell' : 'Line of the form'; $('mhelp').textContent = X ? 'Type the cell, for example D7' + (M.SH.length > 1 ? ', or with its sheet: ' + M.SH[0].n + '!D7.' : '.') : 'Choose the line of the form after which your answer should stand.'; $('mline').placeholder = X ? 'D7' : 'Type a few words of the line'; if (!X) { var S = {}; W.RLForms.lines(M).forEach(function (l) { if (l.t && !S[l.t]) { S[l.t] = 1; L.append(el('option', { value: l.t })); } }); } $('miss').open = !!M.none; }
  function add(q, quiet) { var x = W.RLForms.field(M, q); if (!x) return false; if (EXTRA.concat(M.F).some(function (y) { return y.id === x.id; })) return false; x.q = q; x.sect = 'Added by you'; EXTRA.push(x); if (!quiet) { draw(); keep(); } return true; }
  $('madd').addEventListener('click', function () { var t = $('mline').value.trim(), m = $('mmsg'); if (!t) return; var ok = add(t); show(m, true); m.textContent = ok ? 'Added at the end of the list.' : M.type === 'xlsx' ? 'This cell is already in the list, or there is no such cell.' : 'Choose a line from the list. It may already have a field.'; if (ok) $('mline').value = ''; });
  $('mline').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); $('madd').click(); } });

  // ---------- administrator ----------
  var ED = null, IDX = null;
  function manage() {
    var u = $('tl'); u.textContent = ''; forms(true).forEach(function (f) {
      u.append(el('li', { 'class': f.off ? 'off' : '' }, el('span', {}, el('b', { text: f.name }), ' ', el('span', { 'class': 'soft', text: f.group + (f.own ? '' : ', added by you') + (f.off ? ', not shown' : '') })), el('span', { 'class': 'row', style: 'flex:0 1 auto' }, el('button', { type: 'button', 'class': 'b s', text: f.off ? 'Show it' : 'Do not show', onclick: function () { f.own ? setOwn(f.id, { off: !f.off }) : change(f.id, { off: !f.off }); } }), el('button', { type: 'button', 'class': 'b s', text: 'Change', onclick: function () { tell('Opening “' + f.name + '”…'); fetched(f).then(function (b) { return load(b, f.name); }).then(function (m) { edit(m, f); }).catch(function (x) { tell(x.message, 'no'); }); } }), f.own ? (SRV.set || {})[f.id] ? el('button', { type: 'button', 'class': 'b s', text: 'Back to original', onclick: function () { var s = Object.assign({}, SRV.set); delete s[f.id]; save({ set: s, add: SRV.add }, 'The original form is back.'); } }) : null : el('button', { type: 'button', 'class': 'b s', text: 'Remove', onclick: function () { if (!W.confirm('Remove “' + f.name + '” from the ready-made forms?')) return; save({ set: SRV.set, add: SRV.add.filter(function (y) { return y.id !== f.id; }) }, 'The form is removed.'); } }))));
    }); var L = $('egl'), S = {}; L.textContent = ''; ['TA', 'LTC', 'CEA', 'Medical'].concat(forms(true).map(function (f) { return f.group; })).forEach(function (g) { if (!S[g]) { S[g] = 1; L.append(el('option', { value: g })); } });
  }
  function save(st, done) { tell('Saving…'); return post({ action: 'claimSave', state: st }).then(function (r) { SRV = r.state || st; list(); manage(); tell(done, 'ok'); return true; }).catch(function (x) { tell('Not saved: ' + x.message, 'no'); return false; }); }
  function setOwn(id, o) { var s = Object.assign({}, SRV.set); s[id] = Object.assign({}, s[id], o); return save({ set: s, add: SRV.add }, 'Saved.'); }
  function change(id, o) { return save({ set: SRV.set, add: SRV.add.map(function (y) { return y.id === id ? Object.assign({}, y, o) : y; }) }, 'Saved.'); }
  function edit(m, f) {
    ED = { m: m, f: f }; $('edh').textContent = f.id ? 'Change “' + f.name + '”' : 'Set up the new form'; $('ename').value = f.name || ''; $('egroup').value = f.group || ''; $('enote').value = f.note || ''; var h = $('efs'), last = null, O = f.fields || {}; h.textContent = '';
    m.F.forEach(function (x, i) { if (x.sect !== last) { last = x.sect; if (last) h.append(el('h3', { style: 'margin:14px 0 4px', text: last })); } var o = O[x.id] || {}, c = el('input', { type: 'checkbox', id: 'eh' + i, 'aria-label': 'Ask for: ' + x.name }); c.checked = !o.h; h.append(el('div', { 'class': 'fe', 'data-i': x.id }, c, el('input', { 'class': 'in', type: 'text', maxlength: 200, value: o.n || x.name, 'aria-label': 'Words for: ' + x.name }))); });
    if (!m.F.length) h.append(el('p', { text: 'No blanks were found in this form. Use a form with dotted lines, empty cells or {{names}} where the answers belong.' })); tell('“' + (f.name || 'The form') + '” is open below: ' + m.F.length + ' fields found.', m.F.length ? 'ok' : 'no'); show($('ed'), true); $('ed').scrollIntoView({ block: 'start' });
  }
  $('ecan').addEventListener('click', function () { ED = null; show($('ed'), false); tell(''); });
  $('ed').addEventListener('submit', function (ev) {
    ev.preventDefault(); if (!ED || !ED.m.F.length) return; var o = { name: $('ename').value.trim(), group: $('egroup').value.trim(), note: $('enote').value.trim(), fields: {} }; if (!o.name || !o.group) return tell('Give the form a name and a kind of claim.', 'no');
    ED.m.F.forEach(function (x) { var r = $('efs').querySelector('[data-i="' + CSS.escape(x.id) + '"]'), q = {}, t = r.lastElementChild.value.trim(); if (!r.firstElementChild.checked) q.h = 1; if (t && t !== x.name) q.n = t; if (q.h || q.n) o.fields[x.id] = q; });
    var f = ED.f, fin = function (ok) { if (ok) { ED = null; show($('ed'), false); } }; if (f.own) return setOwn(f.id, o).then(fin); if (f.id) return change(f.id, o).then(fin); if (ED.m.bytes.length > 3e6) return tell('This form is too large to keep (over 3 MB).', 'no');
    var id = 'c' + Date.now().toString(36); tell('Saving…'); post({ action: 'claimFile', id: id, type: ED.m.type, b64: b64(ED.m.bytes) }).then(function () { return save({ set: SRV.set, add: (SRV.add || []).concat([Object.assign({ id: id, type: ED.m.type, at: Date.now() }, o)]) }, 'The form is offered from now on.'); }).then(fin).catch(function (x) { tell('Not saved: ' + x.message, 'no'); });
  });
  $('afile').addEventListener('change', function () { var f = this.files[0], me = this; if (!f) return; tell('Reading “' + f.name + '”…'); file(f).then(function (m) { edit(m, { name: f.name.replace(/\.\w+$/, '') }); }).catch(function (x) { tell(x.message, 'no'); }).then(function () { me.value = ''; }); });
  var ft = 0; $('find').addEventListener('input', function () { clearTimeout(ft); ft = setTimeout(search, 250); });
  function search() {
    var q = $('find').value.trim().toLowerCase(), u = $('found'); if (q.length < 2) { u.textContent = ''; return; }
    (IDX ? Promise.resolve(IDX) : Promise.all([ask(''), fetch('rl-titles.json').then(function (r) { return r.json(); }).catch(function () { return {}; })]).then(function (A) { var T = A[1].i || {}; return (IDX = (A[0].items || []).filter(function (x) { return /pdf|wordprocessingml\.document|spreadsheetml\.sheet/.test(x.mimeType || ''); }).map(function (x) { var t = T[x.id], n = t && (t.t || (Array.isArray(t) ? t[0] : '')) || ''; return { id: x.id, name: String(n || x.name).replace(/\.\w{3,4}$/, ''), file: x.name, cat: x.category, s: (n + ' ' + x.name + ' ' + x.category).toLowerCase() }; })); })).then(function (L) {
      var w = q.split(/\s+/), R = L.filter(function (x) { return w.every(function (y) { return x.s.indexOf(y) >= 0; }); }).sort(function (a, b) { return /form|bill|proforma|claim/i.test(b.file) - /form|bill|proforma|claim/i.test(a.file); }).slice(0, 12); u.textContent = ''; if (!R.length) u.append(el('li', { text: 'Nothing found. Try other words.' }));
      R.forEach(function (x) { u.append(el('li', {}, el('span', {}, el('b', { text: x.name }), ' ', el('span', { 'class': 'soft', text: x.cat })), el('button', { type: 'button', 'class': 'b s', text: 'Use this', onclick: function () { tell('Fetching “' + x.name + '”…'); post({ action: 'pdfFile', id: x.id, any: 1 }).then(function (r) { return load(bytes(r.b64), x.file); }).then(function (m) { edit(m, { name: x.name.slice(0, 90), group: /^(ta|ltc|cea|medical)$/i.test(x.cat || '') ? x.cat : '' }); }).catch(function (e) { tell(e.message, 'no'); }); } }))); });
    }).catch(function (x) { tell(x.message, 'no'); });
  }

  // ---------- start ----------
  fetch('tools/claims/forms.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (r) { OWN = r.forms || []; list(); manage(); }).catch(function () { note('The ready-made forms could not be loaded. Load the page again.', 'no'); });
  ask('tool=claims').then(function (r) { if (r && r.ok && r.state) { SRV = { set: r.state.set || {}, add: r.state.add || [] }; list(); manage(); } }).catch(function () {});
  if (pin()) post({ action: 'checkPin' }).then(function () { show($('adm'), true); }).catch(function () {});
})(window, document);
