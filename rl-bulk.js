/* Postal Rulings: bulk publishing to the blog, for the administrator. One file for the Classic, Cozy, Fireside and Sapphire
   looks; fetched by rl-forms.js only when the page shows its box:  <div data-rl-bulk="1"></div>
   The work is done by the server on a timer (Code.gs, "Bulk publishing to the blog"), so the page may be closed. No AI is used. */
(function (W, D) {
  'use strict';
  if (W.RLBulk) return; W.RLBulk = 1;
  var SRC = D.currentScript && D.currentScript.src, BASE = SRC ? SRC.replace(/rl-bulk\.js.*$/, '') : '', EP = null, V = { s: null, held: null, msg: '', busy: '', per: 0, pre: null }, timer = 0;
  function e(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function n(x) { return Number(x || 0).toLocaleString('en-IN'); }
  function pin() { try { return W.RLClassic ? W.RLClassic.pin() || '' : localStorage.getItem('rl_admin_pin') || localStorage.getItem('rulings_pin') || ''; } catch (x) { return ''; } }
  function ask(what, more) {
    if (!EP) EP = fetch(BASE + 'config.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (c) { return c.endpoint; }).catch(function () { EP = null; throw new Error('No connection. Try again.'); });
    return EP.then(function (u) {
      if (what === 'status') return fetch(u + (u.indexOf('?') < 0 ? '?' : '&') + 'bulk=status&_=' + Date.now());
      var b = { action: 'bulk', bulk: what, pin: pin() }; Object.keys(more || {}).forEach(function (k) { b[k] = more[k]; });
      return fetch(u, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(b) });
    }).then(function (r) { return r.json(); }, function () { throw new Error('No connection. Try again.'); }).then(function (d) {
      if (d && d.ok && what === 'status' && d.v !== 2) throw new Error('The server is being renewed. Try again in a few minutes.');
      if (d && d.ok) return d; throw new Error(/PIN/.test((d && d.error) || '') ? 'Sign in as administrator first.' : (d && d.error) || 'The server did not answer. Try again.');
    });
  }
  var CSS = ':host{all:initial;display:block;--c:var(--card,var(--surface-card,#fff));--i:var(--ink,var(--text-primary,#1d1a16));--s:var(--ink-soft,var(--text-secondary,#5f574d));--l:var(--rule,var(--border-default,#ddd6cc));--a:var(--accent,var(--color-primary,#B30000));--f:var(--accent-fill,var(--color-primary,#B30000));--o:var(--accent-ink,#fff);font-family:var(--font-body,var(--font-sans,system-ui,sans-serif));font-size:15px;line-height:1.5;color:var(--i)}' +
    '*{box-sizing:border-box}button,select{font:inherit;color:inherit}:focus-visible{outline:3px solid #FFCB05;outline-offset:2px}p{margin:0 0 10px}a{color:var(--a)}' +
    '.st{font-weight:700;font-size:16px}.st i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:8px;background:var(--l)}.st.on i{background:#1E8E4E}.st.w i{background:#E0A100}.soft{color:var(--s);font-size:13.5px}' +
    '.bar{height:8px;border-radius:9px;background:var(--l);overflow:hidden;margin:0 0 6px}.bar b{display:block;height:100%;background:var(--f)}' +
    '.row{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:0 0 12px}select{min-height:44px;padding:8px 12px;border:1.5px solid var(--l);border-radius:10px;background:var(--c)}option{color:#1d1a16;background:#fff}label{display:inline-flex;align-items:center;gap:8px;font-size:14px}' +
    '.b{min-height:44px;padding:8px 18px;border-radius:999px;border:1.5px solid var(--l);background:var(--c);color:var(--i);font-weight:700;font-size:14px;cursor:pointer}.b:hover{border-color:var(--a)}.b.p{background:var(--f);border-color:var(--f);color:var(--o)}.b[disabled]{opacity:.55;cursor:default}.sm{min-height:38px;padding:5px 14px;font-size:13px}' +
    '.m{padding:10px 12px;border-radius:10px;background:#FFF7DA;color:#3d3210;font-size:14px}ul{list-style:none;margin:8px 0 12px;padding:0;border:1px solid var(--l);border-radius:12px;overflow:auto;max-height:420px}li{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;padding:11px 14px}li+li{border-top:1px solid var(--l)}.w{flex:1 1 230px;min-width:0}.w a{font-weight:700;font-size:14.5px;color:var(--i);overflow-wrap:anywhere}.w span{display:block;font-size:13px;color:var(--s)}' +
    'iframe{display:block;width:100%;height:520px;border:1px solid var(--l);border-radius:12px;background:#fff;margin:0 0 12px}h3{font-size:15px;margin:0 0 8px;overflow-wrap:anywhere}';
  function when(t) { var d = new Date(t), h = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? h : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long' }) + ', ' + h; }
  function html() {
    var s = V.s; if (!s) return '<p class="soft" role="status">' + e(V.msg || 'Looking how far it is…') + '</p>' + (V.msg ? '<div class="row"><button class="b" data-a="look">Try again</button></div>' : '');
    var per = V.per || s.per || 100, days = Math.max(1, Math.ceil(s.left / per)), done = s.total ? Math.round((s.total - s.left) / s.total * 100) : 0, off = V.busy ? ' disabled' : '', waiting = s.on && s.wait, full = s.on && !waiting && s.today >= s.per;
    var line = !s.on ? (s.left ? 'Not running' : 'Everything is done') : waiting ? 'Resting until ' + when(s.wait) : full ? 'Done for today, goes on tomorrow' : 'Running';
    var h = '<p class="st' + (s.on ? waiting || full ? ' w' : ' on' : '') + '" role="status"><i></i>' + line + '</p>' +
      '<div class="bar" aria-hidden="true"><b style="width:' + done + '%"></b></div><p>' + n(s.left) + ' still to go · ' + n(s.onBlog) + ' of ' + n(s.total) + ' on the blog' + (s.held ? ' · ' + n(s.held) + ' left for you' : '') + (s.today || s.on ? '<br><span class="soft">' + n(s.today) + ' of ' + n(s.per) + ' sent today' + (s.left ? ', about ' + n(days) + (days === 1 ? ' day' : ' days') + ' in all' : '') + '</span>' : '') + '</p>';
    if (s.msg) h += '<p class="m">' + e(s.msg) + '</p>';
    if (s.last) h += '<p class="soft">Last one: <a href="' + e(s.last.u) + '" target="_blank" rel="noopener">' + e(s.last.t) + '</a>, ' + e(when(s.last.at)) + '</p>';
    h += '<div class="row"><label>Posts a day <select data-per' + off + '>' + [25, 50, 100, 150].concat([25, 50, 100, 150].indexOf(per) < 0 ? [per] : []).sort(function (a, b) { return a - b; }).map(function (x) { return '<option' + (x === per ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></label>' +
      (s.on ? '<button class="b p" data-a="stop"' + off + '>Stop</button>' + (per !== s.per ? '<button class="b" data-a="start"' + off + '>Use ' + per + ' a day</button>' : '') : '<button class="b p" data-a="start"' + (off || (s.left ? '' : ' disabled')) + '>Start publishing</button>') +
      '<button class="b" data-a="preview"' + (off || (s.left ? '' : ' disabled')) + '>See the next post</button>' + (s.held ? '<button class="b" data-a="held"' + off + '>' + (V.held ? 'Close the list' : 'Show the ' + n(s.held) + ' left for you') + '</button>' : '') + '</div>';
    if (V.busy || V.msg) h += '<p class="' + (V.busy ? 'soft' : 'm') + '" role="status">' + e(V.busy || V.msg) + '</p>';
    if (V.pre) h += '<h3>' + e(V.pre.title) + '</h3>' + (V.pre.html ? '<iframe sandbox="" title="The next post"></iframe>' : '<p class="m">This one will be left for you. ' + e(V.pre.why) + '</p>') + '<div class="row"><button class="b sm" data-a="unpre">Close this post</button></div>';
    if (V.held) h += V.held.length ? '<ul>' + V.held.map(function (x) { return '<li><div class="w"><a href="?doc=' + encodeURIComponent(x.id) + '" data-open="' + e(x.id) + '">' + e(x.t) + '</a><span>' + e(x.r) + '</span></div>' + (/no readable/.test(x.r) ? '' : '<button class="b sm" data-a="any" data-id="' + e(x.id) + '"' + off + '>Publish anyway</button>') + '<button class="b sm" data-a="again" data-id="' + e(x.id) + '"' + off + '>Check again</button></li>'; }).join('') + '</ul>' : '<p>Nothing is left for you.</p>';
    return h + '<p class="soft">It goes on by itself, also when this page is closed, newest orders first. An order that is already on the blog is not posted again. Poor scans and papers that may hold personal numbers are left for you.</p>';
  }
  function paint() { D.querySelectorAll('[data-rl-bulk]').forEach(function (h) { var r = h.shadowRoot; if (!r) return; var o = r.getElementById('o'), t = html(); if (o.__h === t) return; var f = r.activeElement && r.activeElement.getAttribute('data-a'); o.__h = t; o.innerHTML = t; var i = o.querySelector('iframe'); if (i) i.srcdoc = '<meta charset="utf-8"><base target="_blank"><style>body{font:16px/1.6 Georgia,serif;margin:18px;color:#15110d}img{max-width:100%}table{border-collapse:collapse;max-width:100%}</style>' + V.pre.html; if (f) { var b = o.querySelector('[data-a="' + f + '"]'); if (b) b.focus(); } }); }
  function run(what, more, busy, then) { V.busy = busy; V.msg = ''; paint(); return ask(what, more).then(function (d) { V.busy = ''; then(d); paint(); }).catch(function (x) { V.busy = ''; V.msg = x.message; paint(); }); }
  function look() { return ask('status').then(function (d) { V.s = d; if (!V.busy && !V.pre) V.msg = V.s ? V.msg : ''; paint(); }).catch(function (x) { if (!V.s) { V.msg = x.message; paint(); } }); }
  function shown() { return [].some.call(D.querySelectorAll('[data-rl-bulk]'), function (h) { return h.offsetParent !== null; }); }
  function click(ev) {
    var l = ev.target.closest('[data-open]'); if (l) { if (ev.ctrlKey || ev.metaKey || ev.shiftKey) return; ev.preventDefault(); var d = l.getAttribute('data-open'); if (W.RLClassic) W.RLClassic.open(d); else location.hash = '#read/' + encodeURIComponent(d); return; }
    var b = ev.target.closest('[data-a]'); if (!b || b.disabled) return; var a = b.getAttribute('data-a'), id = b.getAttribute('data-id'), stat = function (x) { V.s = x; V.per = 0; };
    if (a === 'look') { V.msg = ''; paint(); return void look(); }
    if (a === 'unpre') { V.pre = null; return paint(); }
    if (a === 'held' && V.held) { V.held = null; return paint(); }
    if (!pin()) { V.msg = 'Sign in as administrator first.'; return paint(); }
    if (a === 'start') run('start', { per: V.per || V.s.per || 100 }, 'Starting…', function (x) { stat(x); V.msg = 'Started. The first posts appear in a few minutes.'; });
    if (a === 'stop') run('stop', null, 'Stopping after the post in hand…', function (x) { stat(x); V.msg = 'Stopped. You can go on at any time.'; });
    if (a === 'preview') run('preview', null, 'Making the next post. Nothing is sent…', function (x) { V.pre = x; });
    if (a === 'held') run('held', null, 'Fetching the list…', function (x) { V.held = x.held; });
    if (a === 'any' || a === 'again') run('retry', a === 'any' ? { id: id, any: 1 } : { id: id }, 'Putting it back in the line…', function (x) { stat(x); V.held = (V.held || []).filter(function (y) { return y.id !== id; }); V.msg = x.on ? 'It is in the line again.' : 'It is in the line again. Press Start publishing to send it.'; });
  }
  function mount(h) {
    if (h.shadowRoot) return; var r = h.attachShadow({ mode: 'open' }); r.innerHTML = '<style>' + CSS + '</style><div id="o"></div>';
    r.addEventListener('click', click); r.addEventListener('change', function (ev) { if (ev.target.matches('[data-per]')) { V.per = +ev.target.value; paint(); } });
    paint(); if (!V.s) look();
    if (!timer) timer = setInterval(function () { if (!D.hidden && !V.busy && shown()) look(); }, 60000);
  }
  var tk = 0; function seek() { if (!tk) tk = setTimeout(function () { tk = 0; D.querySelectorAll('[data-rl-bulk]').forEach(mount); }, 120); }
  new MutationObserver(seek).observe(D.documentElement, { childList: true, subtree: true }); seek();
})(window, document);
