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
    '.rl-globe{display:block;flex:0 0 auto;width:1em;height:1em;border-radius:50%;background:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' view%42ox=\'0 0 24 24\'%3E%3Cdefs%3E%3Clinear%47radient id=\'g\' gradient%55nits=\'userSpaceOnUse\' x1=\'4\' y1=\'17\' x2=\'19\' y2=\'6\'%3E%3Cstop stop-color=\'%230A4DA2\'/%3E%3Cstop offset=\'.5\' stop-color=\'%23128A86\'/%3E%3Cstop offset=\'1\' stop-color=\'%2335B257\'/%3E%3C/linear%47radient%3E%3C/defs%3E%3Cg fill=\'none\' stroke=\'url(%23g)\' stroke-width=\'1.5\'%3E%3Ccircle cx=\'12\' cy=\'12\' r=\'10\' stroke-width=\'2\'/%3E%3Cpath d=\'M2 12H22M3.4 7.6Q12 4.6 20.6 7.6M3.4 16.4Q12 19.4 20.6 16.4\'/%3E%3Cpath d=\'M12 2C8.75 2 6.12 6.5 6.12 12C6.12 17.5 8.75 22 12 22M12 2C12 2 12 6.5 12 12C12 17.5 12 22 12 22M12 2C15.25 2 17.88 6.5 17.88 12C17.88 17.5 15.25 22 12 22\'/%3E%3C/g%3E%3C/svg%3E") center/86% no-repeat #fff;box-shadow:0 1px 4px rgba(0,0,0,.3)}@media (prefers-reduced-motion:no-preference){:is(a,button):is(:hover,:focus-visible,:active)>.rl-globe{background-image:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' view%42ox=\'0 0 24 24\'%3E%3Cdefs%3E%3Clinear%47radient id=\'g\' gradient%55nits=\'userSpaceOnUse\' x1=\'4\' y1=\'17\' x2=\'19\' y2=\'6\'%3E%3Cstop stop-color=\'%230A4DA2\'/%3E%3Cstop offset=\'.5\' stop-color=\'%23128A86\'/%3E%3Cstop offset=\'1\' stop-color=\'%2335B257\'/%3E%3C/linear%47radient%3E%3C/defs%3E%3Cg fill=\'none\' stroke=\'url(%23g)\' stroke-width=\'1.5\'%3E%3Ccircle cx=\'12\' cy=\'12\' r=\'10\' stroke-width=\'2\'/%3E%3Cpath d=\'M2 12H22M3.4 7.6Q12 4.6 20.6 7.6M3.4 16.4Q12 19.4 20.6 16.4\'/%3E%3Cpath d=\'M12 2C6.75 2 2.49 6.5 2.49 12C2.49 17.5 6.75 22 12 22\'%3E%3Canimate attribute%4Eame=\'d\' values=\'M12 2C6.48 2 2 6.5 2 12C2 17.5 6.48 22 12 22;M12 2C17.52 2 22 6.5 22 12C22 17.5 17.52 22 12 22\' calc%4Dode=\'spline\' key%54imes=\'0;1\' key%53plines=\'.37 0 .63 1\' dur=\'4s\' begin=\'-0.4s\' repeat%43ount=\'indefinite\'/%3E%3C/path%3E%3Cpath d=\'M12 2C8.75 2 6.12 6.5 6.12 12C6.12 17.5 8.75 22 12 22\'%3E%3Canimate attribute%4Eame=\'d\' values=\'M12 2C6.48 2 2 6.5 2 12C2 17.5 6.48 22 12 22;M12 2C17.52 2 22 6.5 22 12C22 17.5 17.52 22 12 22\' calc%4Dode=\'spline\' key%54imes=\'0;1\' key%53plines=\'.37 0 .63 1\' dur=\'4s\' begin=\'-1.2s\' repeat%43ount=\'indefinite\'/%3E%3C/path%3E%3Cpath d=\'M12 2C12 2 12 6.5 12 12C12 17.5 12 22 12 22\'%3E%3Canimate attribute%4Eame=\'d\' values=\'M12 2C6.48 2 2 6.5 2 12C2 17.5 6.48 22 12 22;M12 2C17.52 2 22 6.5 22 12C22 17.5 17.52 22 12 22\' calc%4Dode=\'spline\' key%54imes=\'0;1\' key%53plines=\'.37 0 .63 1\' dur=\'4s\' begin=\'-2s\' repeat%43ount=\'indefinite\'/%3E%3C/path%3E%3Cpath d=\'M12 2C15.25 2 17.88 6.5 17.88 12C17.88 17.5 15.25 22 12 22\'%3E%3Canimate attribute%4Eame=\'d\' values=\'M12 2C6.48 2 2 6.5 2 12C2 17.5 6.48 22 12 22;M12 2C17.52 2 22 6.5 22 12C22 17.5 17.52 22 12 22\' calc%4Dode=\'spline\' key%54imes=\'0;1\' key%53plines=\'.37 0 .63 1\' dur=\'4s\' begin=\'-2.8s\' repeat%43ount=\'indefinite\'/%3E%3C/path%3E%3Cpath d=\'M12 2C17.25 2 21.51 6.5 21.51 12C21.51 17.5 17.25 22 12 22\'%3E%3Canimate attribute%4Eame=\'d\' values=\'M12 2C6.48 2 2 6.5 2 12C2 17.5 6.48 22 12 22;M12 2C17.52 2 22 6.5 22 12C22 17.5 17.52 22 12 22\' calc%4Dode=\'spline\' key%54imes=\'0;1\' key%53plines=\'.37 0 .63 1\' dur=\'4s\' begin=\'-3.6s\' repeat%43ount=\'indefinite\'/%3E%3C/path%3E%3C/g%3E%3C/svg%3E")}}';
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
