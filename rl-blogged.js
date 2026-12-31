/* Postal Rulings: which rulings are also posts on the blog.
   One file for the Classic, Cozy, Fireside and Sapphire looks; loaded by rl-forms.js.
   The list is rl-onblog.json (file id -> address of the post; "x" = taken off the blog). A ruling published from the
   app carries the post's address in its own record (blogUrl), so it counts at once, without a new list.
   A look uses:
     RLBlogged.url(id, blogUrl)      the post's address, or ''
     RLBlogged.icon(size)            the globe that stands for the blog; it turns when pointed at
     RLBlogged.on(fn)                called once the list has come
     <div data-rl-notblog></div>     the administrator's list of rulings that are not on the blog */
(function (W, D) {
  'use strict';
  if (W.RLBlogged) return;
  var SRC = D.currentScript && D.currentScript.src, BASE = SRC ? SRC.replace(/rl-blogged\.js.*$/, '') : '';
  var HOME = 'https://postalrulings.blogspot.com/', map = {}, gone = {}, ready = false, wait = [];
  function e(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function icon(n) { return '<span class="rl-globe" aria-hidden="true" style="font-size:' + n + 'px"></span>'; }   // the globe; its looks are in the CSS of each page
  function url(id, own) { return gone[id] ? '' : own || (map[id] ? HOME + map[id] + '.html' : ''); }

  // ---------- the look that is open ----------
  function app() {
    if (W.RLClassic) return { all: function () { return W.RLClassic.items(); }, info: W.RLClassic.info, date: function (x) { return W.RLOrder ? W.RLOrder.date(x, { title: W.RLClassic.info(x).title, issueDate: W.RLClassic.info(x).date }) : ''; } };
    var C = W.RLCore; if (!C) return null;
    return { all: function () { return C.state.items || []; }, info: function (x) { var v = C.view(x); return { title: v.title, om: v.omNo, cat: v.depts[0] || x.category, blog: v.blogUrl }; }, date: function (x) { return C.omDate(x) || ''; } };
  }
  function skin() { var m = /(cozy|fireside|sapphire)/i.exec(location.pathname); return m ? m[1].toLowerCase() : ''; }

  // ---------- the administrator's list ----------
  var F = { q: '', cat: '', by: 'new', n: 40 };
  var CSS = ':host{all:initial;display:block;--c:var(--card,var(--surface-card,#fff));--i:var(--ink,var(--text-primary,#1d1a16));--s:var(--ink-soft,var(--text-secondary,#5f574d));--l:var(--rule,var(--border-default,#ddd6cc));--a:var(--accent,var(--color-primary,#B30000));--f:var(--accent-fill,var(--color-primary,#B30000));--o:var(--accent-ink,#fff);font-family:var(--font-body,var(--font-sans,system-ui,sans-serif));font-size:15px;line-height:1.5;color:var(--i)}' +
    '*{box-sizing:border-box}button,input,select{font:inherit;color:inherit}:focus-visible{outline:3px solid #FFCB05;outline-offset:2px}p{margin:0}.sum{font-size:14px;color:var(--s);margin:0 0 12px}.sum b{color:var(--i);font-size:16px}' +
    '.f{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;margin:0 0 12px}.f input,.f select{width:100%;min-width:0;min-height:44px;padding:8px 12px;border:1.5px solid var(--l);border-radius:10px;background:var(--c);font-size:14.5px;text-overflow:ellipsis}option{color:#1d1a16;background:#fff}' +
    'ul{list-style:none;margin:0;padding:0;border:1px solid var(--l);border-radius:12px;overflow:hidden}li{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;padding:11px 14px;background:var(--c)}li+li{border-top:1px solid var(--l)}.w{flex:1 1 230px;min-width:0}.t{font-weight:700;font-size:14.5px;line-height:1.35;color:var(--i);text-decoration:none;overflow-wrap:anywhere}.t:hover{color:var(--a);text-decoration:underline;text-underline-offset:3px}.m{font-size:12.5px;color:var(--s);margin-top:2px;overflow-wrap:anywhere}' +
    '.b{display:inline-flex;align-items:center;gap:7px;min-height:40px;padding:6px 14px;border-radius:999px;border:1.5px solid var(--l);background:var(--c);color:var(--i);font-weight:700;font-size:13.5px;text-decoration:none;cursor:pointer}.b:hover{border-color:var(--a)}.more{margin:12px 0 0}.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}' +
    '.rl-globe{display:block;flex:0 0 auto;width:1em;height:1em;border-radius:50%;background:radial-gradient(circle at 30% 24%,rgba(255,255,255,.75) 0,rgba(255,255,255,0) 34%),radial-gradient(circle at 40% 36%,rgba(4,24,70,0) 48%,rgba(4,24,70,.55) 100%),url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%23fff\' stroke-opacity=\'.5\' stroke-width=\'.7\'%3E%3Cpath d=\'M0 12H24M2 6.5H22M2 17.5H22M12 0V24\'/%3E%3Cellipse cx=\'12\' cy=\'12\' rx=\'6\' ry=\'12\'/%3E%3C/svg%3E"),url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 48 24\' width=\'48\' height=\'24\'%3E%3Cpath fill=\'%23F4FBFF\' d=\'M0 22.2Q12 21 24 22T48 22.2V24H0Z\'/%3E%3Cpath fill=\'%2346C24B\' stroke=\'%232C9A3C\' stroke-width=\'.5\' stroke-linejoin=\'round\' d=\'M1.9 3.2L4 2.5L7.3 2.7L11.3 2.4L13.3 3.5L11.6 4.1L13.3 4.9L13.6 3.7L15.6 4.3L16.5 5.1L15.2 6.1L14 6.9L13.2 8.5L12.3 8L11.1 8.5L11.5 9.6L12.4 9.2L12.9 10.8L11.3 10L9.9 9.1L8.8 7.9L7.5 6.5L6.1 4.3L3.3 4.3ZM16.7 1.1L21.1 1.3L20.8 2.7L18.1 4L16.8 2.8ZM13.6 10.9L15.7 10.7L17.3 11.9L19.3 12.9L18.7 14.9L16.4 16.9L14.9 19.2L14.1 17.6L14.7 14.4L13.2 12.7ZM21.9 8.3L23.2 7.3L25.3 7.1L28 7.9L29.7 10.4L30.8 10.5L29.3 12.7L28.7 15.1L26.7 16.5L25.6 14.1L25.2 11.6L22.9 11.3L21.7 10.1ZM22.8 7.1L23.7 6.1L24.5 5.1L25.2 4.4L24.7 3.9L26.4 2.7L29.3 3.1L32.7 2.5L37.3 1.7L42.7 2.3L47.9 2.9L45.6 4L44.8 5.1L42.7 4.8L41.1 6.7L40.1 7.2L40.1 8.3L38.4 9.3L38.3 10.5L37.7 11.7L37.1 10L36.1 9.1L35.3 9.5L34.7 10.5L34.3 10.9L33.7 9.6L32.8 8.7L31.6 8.5L31.5 9.6L29.9 10.3L28.7 8.1L28.8 7.2L27.6 7.1L27.1 7.2L25.9 6.4L24.4 6.4ZM39.2 14.9L41.3 13.6L42.1 14L42.9 13.5L44.4 15.6L43.5 17.2L41.5 16.3L39.3 16.5ZM36.8 11.3L38 12.8L39.3 13.1L39.7 11.6L38.4 11.9ZM41.6 12.1L43.5 12.8L43.9 13.3L41.9 12.8ZM41.5 7.7L42.8 7.1L43.1 6.3L42.4 7.1ZM23.2 5.2L24.1 5.1L23.6 4.3ZM29.9 15.2L30.7 14L30.3 15.3Z\'/%3E%3C/svg%3E"),linear-gradient(#35B6F5,#0B63C9);background-size:auto,auto,1em 1em,2em 1em,auto;background-repeat:no-repeat,no-repeat,no-repeat,repeat-x,no-repeat;background-position:0 0,0 0,0 0,-.93em 0,0 0;box-shadow:0 0 0 1.5px #FFCB05,0 1px 4px rgba(4,24,70,.45)}:is(a,button):is(:hover,:focus-visible,:active)>.rl-globe{animation:rl-globe 3.2s linear infinite}@keyframes rl-globe{from{background-position:0 0,0 0,0 0,-.93em 0,0 0}to{background-position:0 0,0 0,0 0,1.07em 0,0 0}}';
  function rows() {
    var A = app(); if (!A) return [];
    return A.all().map(function (x) { var v = A.info(x); return url(x.id, v.blog) ? null : { id: x.id, t: (v.title || x.name || '').replace(/\.(pdf|docx?|jpe?g|png|xlsx?)$/i, ''), om: v.om || '', cat: v.cat || '', d: A.date(x) || '' }; }).filter(Boolean);
  }
  function fill(h) {
    var r = h.shadowRoot, A = app(), total = A ? A.all().length : 0, out = r.getElementById('o');
    if (!ready || !total) { out.innerHTML = '<p class="sum">Loading the list…</p>'; return; }
    var all = rows(), cats = {}, q = F.q.toLowerCase().split(/\s+/).filter(Boolean);
    all.forEach(function (x) { cats[x.cat] = (cats[x.cat] || 0) + 1; });
    var sel = r.getElementById('c'), html = '<option value="">All departments</option>' + Object.keys(cats).sort(function (a, b) { return a.localeCompare(b); }).map(function (c) { return '<option value="' + e(c) + '"' + (c === F.cat ? ' selected' : '') + '>' + e(c) + ' (' + cats[c] + ')</option>'; }).join('');
    if (sel.__h !== html) { sel.innerHTML = html; sel.__h = html; }
    var v = all.filter(function (x) { if (F.cat && x.cat !== F.cat) return false; var s = (x.t + ' ' + x.om + ' ' + x.cat).toLowerCase(); return q.every(function (w) { return s.indexOf(w) >= 0; }); });
    v.sort(F.by === 'az' ? function (a, b) { return a.t.replace(/^[\d. \-]+/, '').localeCompare(b.t.replace(/^[\d. \-]+/, '')); } : function (a, b) { if (!a.d || !b.d) return a.d ? -1 : b.d ? 1 : 0; return F.by === 'old' ? a.d.localeCompare(b.d) : b.d.localeCompare(a.d); });
    var sk = skin();
    out.innerHTML = '<p class="sum" role="status"><b>' + v.length.toLocaleString('en-IN') + '</b> ' + (v.length === 1 ? 'ruling is' : 'rulings are') + ' not on the blog' + (F.cat || q.length ? ' in this choice' : '') + ' · ' + (total - all.length).toLocaleString('en-IN') + ' of ' + total.toLocaleString('en-IN') + ' are on the blog</p>' +
      (v.length ? '<ul>' + v.slice(0, F.n).map(function (x) {
        var pub = sk ? 'index.html?classic=1&admin=1&skin=' + sk + '&doc=' + encodeURIComponent(x.id) : '?doc=' + encodeURIComponent(x.id);
        return '<li><div class="w"><a class="t" data-open="' + e(x.id) + '" href="?doc=' + encodeURIComponent(x.id) + '">' + e(x.t) + '</a><p class="m">' + e([x.om, x.cat].filter(Boolean).join(' · ')) + '</p></div><a class="b"' + (sk ? '' : ' data-open="' + e(x.id) + '"') + ' href="' + e(pub) + '" title="Open it with the Publish button">' + icon(18) + 'Publish</a></li>';
      }).join('') + '</ul>' : '<p class="sum">Nothing here: every ruling in this choice is on the blog.</p>') +
      (v.length > F.n ? '<button class="b more" type="button" data-more="1">Show more (' + (v.length - F.n).toLocaleString('en-IN') + ' left)</button>' : '');
  }
  function admin(h) {
    if (h.shadowRoot) return;
    var r = h.attachShadow({ mode: 'open' });
    r.innerHTML = '<style>' + CSS + '</style><div class="f"><label><span class="sr">Find a ruling</span><input id="q" type="search" placeholder="Title or OM No." value="' + e(F.q) + '"></label><label><span class="sr">Department</span><select id="c"><option value="">All departments</option></select></label>' +
      '<label><span class="sr">Order</span><select id="b"><option value="new">Newest OM date first</option><option value="old">Oldest OM date first</option><option value="az">By title</option></select></label></div><div id="o"></div>';
    r.getElementById('b').value = F.by;
    r.getElementById('q').addEventListener('input', function () { F.q = this.value; F.n = 40; fill(h); });
    r.getElementById('c').addEventListener('change', function () { F.cat = this.value; F.n = 40; fill(h); });
    r.getElementById('b').addEventListener('change', function () { F.by = this.value; F.n = 40; fill(h); });
    r.addEventListener('click', function (ev) {
      var m = ev.target.closest('[data-more]'); if (m) { F.n += 40; return fill(h); }
      var a = ev.target.closest('[data-open]'); if (!a || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
      ev.preventDefault(); var id = a.getAttribute('data-open');
      if (W.RLClassic) W.RLClassic.open(id); else location.hash = '#read/' + encodeURIComponent(id);
    });
    fill(h);
  }
  function look() { D.querySelectorAll('[data-rl-notblog]').forEach(admin); }
  function again() { D.querySelectorAll('[data-rl-notblog]').forEach(function (h) { if (h.shadowRoot) fill(h); }); }

  W.RLBlogged = { url: url, icon: icon, on: function (fn) { if (ready) fn(); else wait.push(fn); }, again: again };
  function done() { ready = true; wait.splice(0).forEach(function (f) { try { f(); } catch (x) { if (W.console) console.warn('blogged', x); } }); again(); }
  fetch(BASE + 'rl-onblog.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (d) { map = d.i || {}; (d.x || []).forEach(function (i) { gone[i] = 1; }); }).catch(function () {}).then(done);
  var t = 0; function soon() { if (!t) t = setTimeout(function () { t = 0; look(); }, 120); }
  function start() { look(); new MutationObserver(soon).observe(D.body, { childList: true, subtree: true }); }
  if (D.body) start(); else D.addEventListener('DOMContentLoaded', start);
})(window, document);
