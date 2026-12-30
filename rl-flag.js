/* Postal Rulings: "Flag an issue" on every ruling, and the administrator's list of flagged issues.
   One file for the Classic, Cozy, Fireside and Sapphire looks and for the blog; loaded by rl-forms.js.
   A look gives it:
     <button data-rl-flagopen="FILE ID">Flag an issue</button>   opens the form for that ruling
     <div data-rl-flags></div>                                   the list, on the admin page
   On the blog it adds the buttons itself. Nothing here is ever part of a saved post.
   No name, number or address of the reader is asked for or sent. */
(function (W, D) {
  'use strict';
  if (W.RLFlag) return;
  var SRC = D.currentScript && D.currentScript.src, BASE = SRC ? SRC.replace(/rl-flag\.js.*$/, '') : '';
  var APPURL = 'https://uvsubbaiah-spec.github.io/postal-rulings/';
  function onBlog() { return !W.RLClassic && !W.RLCore && !!D.querySelector('.post-body'); }
  var KINDS = [['text', 'Words wrong or missing'], ['table', 'Table not right'], ['look', 'Fonts or alignment'], ['date', 'Wrong title, date or number'],
    ['missing', 'Page or picture missing'], ['link', 'Link not working'], ['old', 'No longer in force'], ['other', 'Something else']];
  var NAME = {}; KINDS.forEach(function (k) { NAME[k[0]] = k[1]; });
  var FLAG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4M5 4c4-2.2 8 2.2 14 0v10c-6 2.2-10-2.2-14 0"/></svg>';
  function e(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var one = function (s) { return String(s || '').replace(/[\s\u00a0\u200b]+/g, ' ').trim(); };

  // ---------- the server ----------
  var EP = null;
  function endpoint() {
    if (!EP) EP = fetch(BASE + 'config.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('config'); return r.json(); }).then(function (c) { if (!c.endpoint) throw new Error('config'); return c.endpoint; }).catch(function (x) { EP = null; throw x; });
    return EP;
  }
  function post(o, again) {
    return endpoint().then(function (u) { return fetch(u, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(o) }); })
      .then(function (r) { return r.json(); })
      .then(function (d) { if (d && d.busy && !again) return new Promise(function (ok) { setTimeout(ok, 2500); }).then(function () { return post(o, true); }); return d || { ok: false }; });
  }

  // ---------- the ruling that is open ----------
  function about(id) {
    var t = '', x;
    try {
      if (W.RLClassic) { x = W.RLClassic.items().filter(function (i) { return i.id === id; })[0]; if (x) t = W.RLClassic.info(x).title; }
      else if (W.RLCore) { x = W.RLCore.state.byId[id]; if (x) t = W.RLCore.view(x).title; }
    } catch (er) {}
    if (onBlog()) {
      var h = D.querySelector('.post h1,h1.post-title,.post-title'), l = D.querySelector('.post-body [data-rl-sec="source"] a[href*="/d/"],.post-body a[href*="drive.google.com/file/d/"]'), c = D.querySelector('[data-rl-conn]'), m = l && /\/d\/([\w-]{20,})/.exec(l.getAttribute('href'));
      return { id: (c && c.getAttribute('data-rl-conn')) || (m && m[1]) || '', title: one(h ? h.textContent : D.title), url: 'https://postalrulings.blogspot.com' + location.pathname, look: 'blog' };
    }
    return { id: id, title: one(t).replace(/\.pdf$/i, ''), url: APPURL + '?doc=' + id, look: (/(cozy|fireside|sapphire)\.html/.exec(location.pathname) || ['', 'classic'])[1] };
  }
  // words marked in the post just before the button was pressed say where the mistake is
  var pick = { t: '', at: 0 };
  D.addEventListener('selectionchange', function () {
    var s = D.getSelection && D.getSelection(); if (!s || s.isCollapsed || !s.anchorNode) return;
    var n = s.anchorNode.nodeType === 1 ? s.anchorNode : s.anchorNode.parentElement; if (!n || !n.closest('.post-body,[data-rl-doc]')) return;
    var t = one(s.toString()); if (t.length > 1) pick = { t: t.slice(0, 300), at: Date.now() };
  });

  // ---------- what it looks like ----------
  var CSS = ':host{all:initial;--c:var(--card,var(--surface-card,#fff));--i:var(--ink,var(--text-primary,var(--ink-900,#1d1a16)));--s:var(--ink-soft,var(--text-secondary,var(--ink-600,#5f574d)));--l:var(--rule,var(--border-default,var(--ink-200,#ddd6cc)));--a:var(--accent,var(--color-primary,var(--red-600,#B30000)));--f:var(--accent-fill,var(--color-primary,var(--red-600,#B30000)));--o:var(--accent-ink,#fff);--h:var(--font-display,inherit);font-family:var(--font-body,var(--font-sans,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif));font-size:15px;line-height:1.5;color:var(--i)}' +
    '*{box-sizing:border-box}button,textarea{font-family:inherit;color:inherit}:focus-visible{outline:3px solid #FFCB05;outline-offset:2px}h2{font:700 20px/1.25 var(--h);margin:0;text-wrap:balance}p{margin:0}' +
    '.btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:44px;padding:8px 18px;border-radius:999px;border:1.5px solid var(--l);background:var(--c);color:var(--i);font-weight:700;font-size:14px;line-height:1.25;cursor:pointer;text-decoration:none}.btn:hover{border-color:var(--a)}.btn.go{background:var(--f);border-color:var(--f);color:var(--o)}.btn[disabled]{opacity:.65;cursor:default}' +
    '.sm{color:var(--s);font-size:13.5px}.err{color:#9B1C1C;font-weight:700;font-size:13.5px;min-height:0}:host(.dk) .err{color:#FFB4A8}';
  var FORM = ':host{position:fixed;inset:0;z-index:2147483000;display:block}.bg{position:absolute;inset:0;background:rgba(20,12,8,.5);display:flex;align-items:center;justify-content:center;padding:16px}' +
    '.box{width:100%;max-width:480px;max-height:100%;overflow-y:auto;overscroll-behavior:contain;background:var(--c);border-radius:16px;box-shadow:0 18px 50px rgba(20,12,8,.32);padding:20px;display:grid;gap:14px}.nm{color:var(--s);font-size:13.5px;margin-top:4px;overflow-wrap:anywhere}' +
    'fieldset{border:0;margin:0;padding:0;min-width:0}legend,.lb{font-weight:700;font-size:14px;padding:0;margin:0 0 8px;display:block}.ks{display:flex;flex-wrap:wrap;gap:8px}.k{position:relative;display:inline-flex}.k input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}.k span{display:inline-flex;align-items:center;min-height:40px;padding:6px 14px;border-radius:999px;border:1.5px solid var(--l);font-size:13.5px;font-weight:600;line-height:1.25}.k input:hover+span{border-color:var(--a)}.k input:checked+span{background:var(--f);border-color:var(--f);color:var(--o)}.k input:focus-visible+span{outline:3px solid #FFCB05;outline-offset:2px}' +
    'textarea{display:block;width:100%;min-height:92px;resize:vertical;padding:11px 13px;border-radius:12px;border:1.5px solid var(--l);background:var(--c);color:var(--i);font-size:16px;line-height:1.45}textarea::placeholder{color:var(--s);opacity:1}.pk{border:1px solid var(--l);border-radius:12px;padding:9px 13px;font-size:13.5px;overflow-wrap:anywhere}.pk b{display:block;font-size:12.5px;color:var(--s)}' +
    '.row{display:flex;gap:10px;flex-wrap:wrap}.row .go{flex:1 1 150px}@media(max-width:560px){.bg{align-items:flex-end;padding:0}.box{border-radius:18px 18px 0 0;padding:20px 18px calc(18px + env(safe-area-inset-bottom,0px));max-height:94%}}';
  var LIST = ':host{display:block}ul{list-style:none;margin:0;padding:0;display:grid;gap:10px}li{border:1px solid var(--l);border-radius:12px;padding:13px 15px;background:var(--c)}li.dn{opacity:.75}.t{font:700 16px/1.32 var(--h);color:var(--i);text-decoration:none;overflow-wrap:anywhere}.t:hover{color:var(--a);text-decoration:underline;text-underline-offset:3px}.ks{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 0}.ks span{font-size:12.5px;font-weight:700;border:1px solid var(--l);border-radius:999px;padding:2px 10px}.n{margin:8px 0 0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:14.5px}.pk{margin:8px 0 0;font-size:13.5px;color:var(--s);overflow-wrap:anywhere}.m{margin:8px 0 0;font-size:12.5px;color:var(--s)}.acts{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 0}.btn{min-height:40px;font-size:13.5px}.top{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin:0 0 12px}';
  // a dark look needs a light red for messages
  function dark(h) { var m = /(\d+)[, ]+(\d+)[, ]+(\d+)/.exec(getComputedStyle(h).color); if (m && (+m[1] + +m[2] + +m[3]) > 420) h.classList.add('dk'); }

  // ---------- the form ----------
  var draft = {}, box = null;
  function open(id, from) {
    if (box) return;
    var A = about(id), key = A.id || A.url, d = draft[key] || (draft[key] = { kinds: [], note: '' }), pk = Date.now() - pick.at < 90000 ? pick.t : '';
    box = D.createElement('div'); box.setAttribute('data-rl-flagbox', '1'); box.setAttribute('translate', 'no');
    var r = box.attachShadow({ mode: 'open' });
    r.innerHTML = '<style>' + CSS + FORM + '</style><div class="bg"><form class="box" role="dialog" aria-modal="true" aria-labelledby="h" novalidate><div><h2 id="h">Flag an issue with this post</h2>' + (A.title ? '<p class="nm">' + e(A.title) + '</p>' : '') + '</div>' +
      '<fieldset><legend>What is wrong?</legend><div class="ks">' + KINDS.map(function (k) { return '<label class="k"><input type="checkbox" value="' + k[0] + '"' + (d.kinds.indexOf(k[0]) >= 0 ? ' checked' : '') + '><span>' + k[1] + '</span></label>'; }).join('') + '</div></fieldset>' +
      (pk ? '<div class="pk"><b>Words you marked in the post</b>' + e(pk) + '</div>' : '') +
      '<div><label class="lb" for="n">Where is it, and what should it say?</label><textarea id="n" maxlength="1000" placeholder="For example: para 3, second line. The amount should be \u20b9 500."></textarea></div>' +
      '<p class="err" role="alert" hidden></p><div class="row"><button class="btn go" type="submit">Send</button><button class="btn" type="button" data-x="1">Cancel</button></div><p class="sm">This goes to the site administrator. Your name is not sent.</p></form></div>';
    D.body.appendChild(box); dark(box);
    var f = r.querySelector('form'), n = r.getElementById('n'), err = r.querySelector('.err'), go = r.querySelector('.go'), scroll = D.documentElement.style.overflow;
    n.value = d.note; D.documentElement.style.overflow = 'hidden';
    var keep = function () { d.kinds = Array.prototype.map.call(r.querySelectorAll('.k input:checked'), function (c) { return c.value; }); d.note = n.value; };
    var say = function (t) { err.textContent = t; err.hidden = !t; };
    var shut = function () { if (!box) return; box.remove(); box = null; D.documentElement.style.overflow = scroll; D.removeEventListener('keydown', keys, true); if (from && from.isConnected) from.focus({ preventScroll: true }); };
    var keys = function (ev) {
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); if (f.isConnected) keep(); shut(); return; }
      if (ev.key !== 'Tab') return;
      var L = r.querySelectorAll('input,textarea,button:not([disabled])'), a = r.activeElement; if (!L.length) return;
      if (ev.shiftKey && (a === L[0] || !a)) { ev.preventDefault(); L[L.length - 1].focus(); } else if (!ev.shiftKey && (a === L[L.length - 1] || !a)) { ev.preventDefault(); L[0].focus(); }
    };
    D.addEventListener('keydown', keys, true);
    r.addEventListener('change', keep); r.addEventListener('input', function () { keep(); say(''); });
    r.addEventListener('click', function (ev) { if (ev.target.closest('[data-x]') || ev.target.classList.contains('bg')) shut(); });
    f.addEventListener('submit', function (ev) {
      ev.preventDefault(); keep(); if (go.disabled) return;
      if (!d.kinds.length && !d.note.trim()) { say('Choose what is wrong, or write a short note.'); r.querySelector('.k input').focus(); return; }
      say(''); go.disabled = true; go.textContent = 'Sending\u2026';
      post({ action: 'flagIssue', id: A.id, url: A.url, title: A.title, look: A.look, kinds: d.kinds, note: d.note, pick: pk }).then(function (a) {
        if (!a.ok) throw new Error(a.error && a.error.length < 90 && !/unknown action|exception|error:/i.test(a.error) ? a.error : '');
        delete draft[key]; pick = { t: '', at: 0 }; if (!box) return;
        f.innerHTML = '<div role="status"><h2>Issue sent</h2><p class="nm">Thank you. The administrator will look at this post.</p></div><div class="row"><button class="btn go" type="button" data-x="1">Close</button></div>';
        f.querySelector('button').focus();
      }).catch(function (x) { if (!box) return; go.disabled = false; go.textContent = 'Send'; var m = x && x.message; say(m && !/fetch|network|json|config|token|load failed/i.test(m) ? m : 'The issue could not be sent. Check the connection and press Send again.'); });
    });
    var c = r.querySelector('.k input'); if (c) c.focus({ preventScroll: true });
  }
  D.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest && ev.target.closest('[data-rl-flagopen]'); if (!b) return;
    ev.preventDefault(); open(b.getAttribute('data-rl-flagopen') || '', b);
  });
  D.addEventListener('keydown', function (ev) {   // a look may use an icon that is not a button
    if (ev.key !== 'Enter' && ev.key !== ' ') return; var b = ev.target; if (!b || !b.hasAttribute || !b.hasAttribute('data-rl-flagopen') || b.tagName === 'BUTTON') return;
    ev.preventDefault(); open(b.getAttribute('data-rl-flagopen') || '', b);
  });

  // ---------- the administrator's list ----------
  var got = null, showDone = false;
  function pin() { try { if (W.RLClassic && W.RLClassic.pin) return W.RLClassic.pin() || ''; } catch (y) {} try { return localStorage.getItem('rl_admin_pin') || localStorage.getItem('rulings_pin') || ''; } catch (x) { return ''; } }
  function when(ms) { try { return new Date(ms).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (x) { return ''; } }
  function draw(h) {
    var r = h.shadowRoot, i = r.lastChild;
    if (!got) { i.innerHTML = '<p class="sm">Loading the flagged issues\u2026</p>'; return; }
    if (got.error) { i.innerHTML = '<p class="err">' + e(got.error) + '</p><div class="acts"><button class="btn" data-do="again">Try again</button></div>'; return; }
    var a = got.items.filter(function (x) { return !x.done; }), z = got.items.filter(function (x) { return x.done; }), v = showDone ? a.concat(z) : a;
    i.innerHTML = '<div class="top"><p class="sm">' + (a.length ? a.length + (a.length === 1 ? ' issue' : ' issues') + ' to look at' : 'No issues to look at.') + '</p><button class="btn" data-do="again">Refresh</button></div>' +
      (v.length ? '<ul>' + v.map(function (x) {
        var app = x.id ? '?doc=' + encodeURIComponent(x.id) : '', main = x.from === 'blog' && x.url ? x.url : app || x.url;
        return '<li' + (x.done ? ' class="dn"' : '') + '><a class="t" href="' + e(main) + '"' + (/^https/.test(main) ? ' target="_blank" rel="noopener"' : '') + '>' + e(x.title || 'Untitled ruling') + '</a>' +
          ((x.kinds || []).length ? '<div class="ks">' + x.kinds.map(function (k) { return '<span>' + e(NAME[k] || k) + '</span>'; }).join('') + '</div>' : '') +
          (x.note ? '<p class="n">' + e(x.note) + '</p>' : '') + (x.pick ? '<p class="pk">Marked words: \u201c' + e(x.pick) + '\u201d</p>' : '') +
          '<p class="m">' + e(when(x.at)) + ' \u00b7 ' + (x.from === 'blog' ? 'Blog' : 'App') + (x.n > 1 ? ' \u00b7 sent ' + x.n + ' times' : '') + (x.done ? ' \u00b7 finished ' + e(when(x.done)) : '') + '</p>' +
          '<div class="acts"><button class="btn" data-do="' + (x.done ? 'flagOpen' : 'flagDone') + '" data-f="' + e(x.fid) + '">' + (x.done ? 'Open again' : 'Mark as done') + '</button>' + (x.from === 'blog' && app ? '<a class="btn" href="' + e(app) + '">Open in the app</a>' : '') + '</div></li>';
      }).join('') + '</ul>' : '') +
      (z.length ? '<div class="acts"><button class="btn" data-do="done">' + (showDone ? 'Hide finished' : 'Show finished (' + z.length + ')') + '</button></div>' : '') + '<p class="err" role="alert"></p>';
  }
  function all() { D.querySelectorAll('[data-rl-flags]').forEach(function (h) { if (h.shadowRoot) draw(h); }); }
  function fetchList() {
    var p = pin(); if (!p) { got = { error: 'Sign in as admin again to see the flagged issues.' }; return all(); }
    got = null; all();
    post({ action: 'flagList', pin: p }).then(function (d) { got = d.ok ? { items: d.items || [], at: Date.now() } : { error: d.error === 'unauthorized' ? 'Sign in as admin again to see the flagged issues.' : 'The list could not be read just now.' }; }, function () { got = { error: 'The list could not be read. Check the connection.' }; }).then(all);
  }
  function admin(h) {
    if (h.shadowRoot) return;
    var r = h.attachShadow({ mode: 'open' }); r.innerHTML = '<style>' + CSS + LIST + '</style><div></div>'; dark(h);
    r.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-do]'); if (!b) return; var w = b.getAttribute('data-do');
      if (w === 'again') return fetchList();
      if (w === 'done') { showDone = !showDone; return all(); }
      b.disabled = true;
      post({ action: w, pin: pin(), fid: b.getAttribute('data-f') }).then(function (d) { if (!d.ok) throw new Error(d.error || ''); got = { items: d.items || [], at: Date.now() }; all(); }).catch(function () { b.disabled = false; r.querySelector('.err').textContent = 'That could not be saved. Try again.'; });
    });
    if (got && !got.error && Date.now() - got.at < 60000) draw(h); else fetchList();
  }

  // ---------- the blog ----------
  function blog() {
    var P = D.querySelectorAll('.post-body'); if (P.length !== 1) return;
    var mk = function (t) { var b = D.createElement('button'); b.type = 'button'; b.className = 'btn'; b.setAttribute('data-rl-flagopen', ''); b.setAttribute('translate', 'no'); b.innerHTML = FLAG + '<span>' + t + '</span>'; return b; };
    D.querySelectorAll('.actions').forEach(function (a) { if (!a.closest('.post-body') && a.querySelector('[onclick*="rlShare"]') && !a.querySelector('[data-rl-flagopen]')) a.appendChild(mk('Flag an issue')); });
    var m = D.querySelector('.post > .meta');   // and one at the top, beside the date
    if (m && !m.querySelector('[data-rl-flagopen]')) { var b = mk('Flag an issue'); b.style.cssText = 'margin-left:auto;padding:7px 12px'; m.appendChild(b); }
  }

  function look() { if (onBlog()) blog(); D.querySelectorAll('[data-rl-flags]').forEach(admin); }
  var t = 0; function soon() { if (!t) t = setTimeout(function () { t = 0; look(); }, 120); }
  function start() {
    var s = D.createElement('style'); s.textContent = '@media(max-width:480px){[data-rl-flagopen] .flw{display:none}}@media print{[data-rl-flagopen],[data-rl-flagbox],[data-rl-flags]{display:none!important}}'; D.head.appendChild(s);
    look(); new MutationObserver(soon).observe(D.body, { childList: true, subtree: true });
  }
  W.RLFlag = { open: open, icon: FLAG };
  if (D.body) start(); else D.addEventListener('DOMContentLoaded', start);
})(window, document);
