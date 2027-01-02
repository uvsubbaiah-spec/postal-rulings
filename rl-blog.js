/* The lists on the blog in the order of the OM dates: home page, labels, months, search and
   the Departments panel. Blogger itself can only list posts by the day they were published,
   a few at a time; here the whole list comes from rl-blog.json, and posts published or
   changed since it was made are read from the blog's own feed. The theme loads this file on
   every page that is not a single post. If anything fails, Blogger's own list stays. */
(function (W, D) {
  'use strict';
  if (W.RLBlogList) return;
  var grid = D.getElementById('rlGrid'); if (!grid) return;
  W.RLBlogList = 1;
  var me = D.currentScript && D.currentScript.src, BASE = me ? me.replace(/rl-blog\.js.*$/, '') : '';
  // the search box with the departments beside it
  if (BASE && !W.RLDept) { var jd = D.createElement('script'); jd.src = BASE + 'rl-dept.js'; jd.async = false; D.head.appendChild(jd); }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], STEP = 20;
  var ORIGIN = location.origin + '/', P = [], total = 0, cap = STEP, hits = null, hitQ = null, seq = 0;
  var esc = function (s) { return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var full = function (k) { return !!k && k.slice(-2) !== '00'; };
  var say = function (k) { return +k.slice(8) + ' ' + MON[+k.slice(5, 7) - 1] + ' ' + k.slice(0, 4); };
  var norm = function (s) { return String(s || '').toLowerCase(); };

  // the page: which posts belong on it
  var path = decodeURIComponent(location.pathname), qs = new URLSearchParams(location.search), Q = (qs.get('q') || '').trim(), m;
  var LABEL = (m = /^\/search\/label\/(.+?)\/?$/.exec(path)) ? m[1].replace(/\+/g, ' ').trim() : '', MONTH = (m = /^\/(\d{4}(?:\/\d\d)?)\/?$/.exec(path)) ? m[1] + '/' : '';
  if (!LABEL && !MONTH && path !== '/' && path !== '/index.html' && path !== '/search') return;
  var pager = D.querySelector('.pager'), empty = D.getElementById('rlDeptEmpty'), head = D.querySelector('#main .h1') || D.querySelector('.h1'), sub = D.querySelector('#main .sub') || D.querySelector('.sub');
  var HEAD = head ? head.textContent : '', SUB = sub ? sub.textContent.replace('most recent first', 'newest OM date first') : '';

  function feed(q, start, n) { return fetch('/feeds/posts/summary?alt=json&start-index=' + start + '&max-results=' + n + q).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (j) { return j.feed || {}; }); }
  // Blogger cuts an answer short when the posts in it are long, so the next one starts where it stopped.
  function pages(q, max, each) {
    var start = 1, n = 0;
    return (function next() {
      return feed(q, start, 100).then(function (f) {
        var e = f.entry || [], all = +((f.openSearch$totalResults || {}).$t || 0);
        e.forEach(each); start += Math.max(e.length, 1); n++;
        return start <= all && n < max ? next() : all;
      });
    })();
  }
  function idOf(e) { return e.id.$t.split('post-').pop(); }
  function add(e) {
    var u = ''; (e.link || []).forEach(function (l) { if (l.rel === 'alternate') u = l.href; }); if (!u || /\/all-rulings-by-year\.html/.test(u)) return;   // the list of all rulings is no ruling
    var t = (e.title || {}).$t || '', s = ((e.summary || {}).$t || '').replace(/<[^>]+>/g, ' '), O = W.RLOrder, id = idOf(e), old = P.filter(function (p) { return p.id === id; })[0];
    var b = /\bDate\s?(\d{1,2} [A-Z][a-z]{2} \d{4}|\d{1,2}[.\-\/]\d{1,2}[.\-\/]\d{2,4})/.exec(s.slice(0, 400));
    var k = O.lead(t) || (b ? O.iso(b[1]) : '') || O.title(t) || (old && old.k) || O.text(s, (e.published || {}).$t) || O.near(t) || '';
    var p = old || {}; p.id = id; p.u = u.replace(/^https?:\/\/[^\/]+\//, '').replace(/\.html$/, ''); p.t = t; p.l = (e.category || []).map(function (c) { return c.term.trim(); }); p.k = k;
    if (!old) { p.i = -1; P.unshift(p); }
  }
  function order(L, q) {
    var words = q ? q.split(/\s+/).filter(Boolean) : [];
    var tier = function (p) { var t = norm(p.t); return !q ? 0 : t.indexOf(q) >= 0 ? 2 : words.every(function (w) { return t.indexOf(w) >= 0; }) ? 1 : 0; };
    return L.map(function (p, i) { return { p: p, i: i, r: tier(p) }; }).sort(function (a, b) { return b.r - a.r || (a.p.k === b.p.k ? a.i - b.i : a.p.k < b.p.k ? 1 : -1); }).map(function (x) { return x.p; });
  }
  function card(p) {
    var u = ORIGIN + p.u + '.html', d = full(p.k) ? say(p.k) : '';
    return '<div class="card" data-pid="' + p.id + '"' + (d ? ' data-omd="' + p.k + '"' : '') + '><div class="card-top"><h2><a href="' + esc(u) + '">' + esc(p.t) + '</a></h2>' +
      '<button class="bm" data-date="' + (d ? 'OM dated ' + d : '') + '" data-title="' + esc(p.t) + '" data-url="' + esc(u) + '" onclick="rlSave(this)" title="Save this ruling" type="button"><svg fill="none" height="18" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" width="18"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path></svg></button></div><p class="snip"></p>' +
      '<div class="meta">' + p.l.map(function (l) { return '<span class="pill" data-l="' + esc(l) + '">' + esc(l) + '</span>'; }).join('') + '<span class="dot">·</span><span>' + (d ? 'OM dated ' + d : '') + '</span></div></div>';
  }
  // The theme's card styles read the OM date from the start of the title. Where the title has none,
  // the date is put there only while the card is being dressed.
  var dress = W.rlCards;
  if (dress) W.rlCards = function (style) {
    var L = [];
    [].forEach.call(grid.querySelectorAll('.card[data-omd]'), function (c) {
      var a = c.querySelector('h2 a'), k = c.getAttribute('data-omd'), t = a && a.textContent; if (!a) return;
      L.push([a, t]); a.textContent = k.slice(8) + '.' + k.slice(5, 7) + '.' + k.slice(0, 4) + ' - ' + t;
    });
    try { return dress.apply(this, arguments); } finally { L.forEach(function (x) { x[0].textContent = x[1]; }); }
  };

  var bar = D.createElement('div'); bar.className = 'pager'; bar.style.display = 'none'; bar.innerHTML = '<button class="btn" type="button"></button>';
  // the list of every ruling by year: one link that people and search engines can follow to all of them
  var all = D.createElement('div'); all.style.cssText = 'text-align:center;margin:14px 0 4px'; all.innerHTML = '<a data-rl-list href="' + ORIGIN + '2026/12/all-rulings-by-year.html">All rulings by year</a>';
  (pager || empty || grid).insertAdjacentElement('afterend', bar); bar.insertAdjacentElement('afterend', all);
  bar.firstChild.onclick = function () { var n = grid.children.length; cap += STEP; draw(); var a = grid.children[n] && grid.children[n].querySelector('a'); if (a) a.focus({ preventScroll: true }); };

  function picked() { return [].map.call(D.querySelectorAll('.rl-chip.on'), function (c) { return c.getAttribute('data-l'); }); }
  function draw() {
    var on = picked(), box = D.getElementById('rlSearchInput'), typed = on.length && box ? box.value.trim() : '', q = norm(typed || (LABEL || MONTH ? '' : Q));
    if (q && hitQ !== q) { find(q); return; }
    var L = P.filter(function (p) {
      if (q && !hits[p.id]) return false;
      if (on.length) return p.l.some(function (l) { return on.indexOf(l) >= 0; });
      return LABEL ? p.l.indexOf(LABEL) >= 0 : MONTH ? p.u.indexOf(MONTH) === 0 : true;
    });
    if (LABEL && !on.length && !L.length) return;   // a label this list does not know: Blogger's own list stays
    L = order(L, q);
    var st = 'classic'; try { st = localStorage.getItem('rl_card') || D.documentElement.getAttribute('data-rlcard') || st; } catch (e) {}
    grid.innerHTML = L.slice(0, cap).map(card).join('');
    if (W.rlCards) W.rlCards(st);
    if (W.rlPaint) W.rlPaint();
    if (pager) pager.style.display = 'none';
    bar.style.display = L.length > cap ? '' : 'none'; bar.firstChild.textContent = 'Show more (' + (L.length - cap) + ' left)';
    if (empty) { empty.style.display = L.length ? 'none' : 'block'; if (!L.length) empty.textContent = 'No rulings found' + (q ? ' for “' + (typed || Q) + '”' : '') + (on.length ? ' in the selected departments.' : '.'); }
    if (head) head.textContent = on.length ? on.join(', ') : HEAD;
    if (sub) sub.textContent = on.length ? L.length + (L.length === 1 ? ' ruling in ' : ' rulings in ') + on.join(', ') + (q ? ' matching “' + (typed || Q) + '”' : '') + ' · newest OM date first' : LABEL || MONTH || Q ? L.length + (L.length === 1 ? ' ruling' : ' rulings') + (Q && !LABEL ? ' for “' + Q + '” · title matches first, then newest OM date' : ' · newest OM date first') : SUB;
    if (total && total < P.length) gone();
  }
  // Searching stays Blogger's: it knows the full text. Its answer is put in order here.
  function find(q) {
    var n = ++seq, H = {}, words = q.split(/\s+/).filter(Boolean), any = false;
    P.forEach(function (p) { var t = norm(p.t); if (words.every(function (w) { return t.indexOf(w) >= 0; })) H[p.id] = any = true; });
    var show = function () { if (n !== seq) return; hits = H; hitQ = q; draw(); };
    pages('&q=' + encodeURIComponent(q), 8, function (e) { H[idOf(e)] = true; }).then(show, function () { if (any) show(); });
  }
  // The blog now has fewer posts than the list: a deleted one is not offered.
  var asked = {};
  function gone() {
    [].forEach.call(grid.children, function (c) {
      var id = c.getAttribute('data-pid'), a = c.querySelector('h2 a'); if (!id || !a || asked[id]) return; asked[id] = 1;
      fetch(a.href, { method: 'HEAD' }).then(function (r) { if (r.status === 404) { P = P.filter(function (p) { return p.id !== id; }); c.remove(); } }).catch(function () {});
    });
  }
  // the Departments panel
  W.rlDeptQuery = function () {
    try { localStorage.setItem('rl_depts', JSON.stringify(picked())); } catch (e) {}
    cap = STEP; if (P.length) draw();
  };

  // ---------- "Summary of rulings" on the home page: the order's own date, never the day it was added ----------
  W.rlSumDate = function (r) { return W.RLOrder ? W.RLOrder.date({ id: r.id, name: r.t }, { title: r.t, issueDate: r.d }) : r.d; };

  // In a browser the app is for the administrator. A ruling in the table opens its post on the blog (rl-onblog.json knows
  // which one, next to the address the theme has); one that is not on the blog is named without a link.
  function tie(on, n) {
    var b = D.getElementById('rs-body'); if (!b) { if (n < 80) setTimeout(function () { tie(on, n + 1); }, 250); return; }
    function fix() {
      b.querySelectorAll('a[href*="/postal-rulings/"]').forEach(function (a) {
        var m = /[?&]doc=([^&#]+)/.exec(a.getAttribute('href')), u = m && on[decodeURIComponent(m[1])]; if (!m) return;
        if (u) { a.href = ORIGIN + u + '.html'; return; }
        var s = D.createElement('span'); s.textContent = a.textContent; s.title = 'Not on the blog yet'; s.style.fontWeight = '700'; a.replaceWith(s);
      });
    }
    fix(); new MutationObserver(fix).observe(b, { childList: true });
  }
  fetch(BASE + 'rl-onblog.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (d) { tie(d.i || {}, 0); }).catch(function (e) { if (W.console) console.warn('rl-blog', e); });

  function need(src, ok) { return ok() ? Promise.resolve() : new Promise(function (res, rej) { var s = D.createElement('script'); s.src = BASE + src; s.onload = res; s.onerror = rej; D.head.appendChild(s); }); }
  need('rl-order.js', function () { return !!W.RLOrder; }).then(function () {
    if (W.rlSumRedraw) { W.rlSumRedraw(); W.RLOrder.on(W.rlSumRedraw); }
    return fetch(BASE + 'rl-blog.json').then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }).then(function (j) {
    P = j.p.map(function (a, i) { return { id: a[0], u: a[1], t: a[2], l: a[3].map(function (n) { return j.l[n].trim(); }), k: a[4], i: i }; });
    draw();
    var n = 0;
    // posts of the bulk run (rl-more.js) first, then what the blog's own feed has besides
    return need('rl-more.js', function () { return !!W.RLMore; }).then(function () { return W.RLMore(); }).then(function (m) {
      var have = {}; P.forEach(function (p) { have[p.id] = 1; });
      m.p.forEach(function (a) { if (!have[a[0]]) { P.push({ id: a[0], u: a[1], t: a[2], l: a[3], k: a[4], i: -1 }); n++; } }); if (n) draw();
    }).catch(function () {}).then(function () { return pages('&orderby=updated&updated-min=' + encodeURIComponent(j.at), 6, function (e) { add(e); n++; }); }).then(function () { return feed('', 1, 1); }).then(function (f) {
      total = +((f.openSearch$totalResults || {}).$t || 0); if (n || total < P.length) draw();
    });
  }).catch(function (e) { if (W.console) console.warn('rl-blog', e); });
})(window, document);
