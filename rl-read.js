/* Postal Rulings: keeps the tables and coloured bands of a post readable, in the Classic, Cozy,
   Fireside and Sapphire looks and on the blog. Loaded by rl-forms.js. It changes the page on
   screen only, never the saved post.
   1. Words in a table stay whole: one long entry that may not wrap no longer squeezes the
      other columns to a letter's width; a table too wide for the screen scrolls sideways.
      A table whose column widths were set by hand takes the width of the reader's screen.
   2. Text on a dark background is white.
   3. On a phone a blog post fills the whole screen: no side margins or boxes around it, and the
      bars slide away while reading down and come back on scrolling up a little. */
(function (W, D) {
  'use strict';
  if (W.RLRead) return;
  var AT = ':is(.post-body,[data-rl-doc]) ';
  var cut = function (s) { return s.replace(/([A-Za-z)]\/)(?=[A-Za-z(])/g, '$1\u0001').split('\u0001'); };   // after each stroke between names
  var one = function (s) { return String(s || '').replace(/[\s\u00a0\u200b]+/g, ' ').trim(); };

  // Changes are marks on the element plus the style sheet below, so nothing of them can end up in a saved post
  // as a colour or a width; every mark goes when the post is opened for editing or the colour theme changes.
  var A = 'data-rl-read', done = [];
  function mark(e, m, p, v) {
    var h = (e.getAttribute(A) || '').split(' ').filter(Boolean); if (h.indexOf(m) < 0) { h.push(m); e.setAttribute(A, h.join(' ')); }
    // a style written on the element as "important" is stronger than the sheet
    if (e.style.getPropertyPriority(p)) { done.push([e, p, e.style.getPropertyValue(p)]); e.style.setProperty(p, v, 'important'); }
  }
  function undo(root) {
    done = done.filter(function (d) { if (root && !root.contains(d[0])) return true; d[0].style.setProperty(d[1], d[2], 'important'); return false; });
    (root || D).querySelectorAll('[' + A + ']').forEach(function (e) { if (e.tagName === 'COLGROUP') { e.remove(); return; } e.removeAttribute(A); e.__rlw = 0; e.__rlf = 0; if (e.tagName === 'TABLE') e.style.removeProperty('--rl-z'); });
  }

  // ---------- 1. tables ----------
  function wrap(root) {
    root.querySelectorAll('td,th').forEach(function (c) {
      if (c.__rlw === c.textContent.length) return; c.__rlw = c.textContent.length;
      var t = one(c.textContent); if (t.length < 14) return;
      // a long entry marked "do not wrap" takes the room of all the others
      if (t.length > 22) [c].concat(Array.prototype.slice.call(c.querySelectorAll('*'))).forEach(function (e) {
        if (e.closest('[data-rl-formbar],button') || one(e.textContent).length <= 22) return;
        if (getComputedStyle(e).whiteSpace === 'nowrap') mark(e, 'wrap', 'white-space', 'normal');
      });
      // names joined by strokes may go to the next line after a stroke
      if (/[^\s\u00a0\/]\/[^\s\u00a0\/]/.test(t) && t.split(' ').some(function (w) { return w.length > 22; })) {
        var tw = D.createTreeWalker(c, 4), n, L = []; while ((n = tw.nextNode())) if (/[A-Za-z)]\/[A-Za-z(]/.test(n.nodeValue) && !/:\/\/|www\./.test(n.nodeValue)) L.push(n);
        L.forEach(function (n) { var p = cut(n.nodeValue); if (p.length < 2) return; var f = D.createDocumentFragment(); p.forEach(function (x, i) { if (i) f.appendChild(D.createElement('wbr')); f.appendChild(D.createTextNode(x)); }); n.parentNode.replaceChild(f, n); });
      }
      // only a web address or the like may be cut in the middle
      if (t.split(' ').some(function (w) { return !/[.\u2026_]{8,}/.test(w) && cut(w).some(function (q) { return q.length > 30; }); })) mark(c, 'long', 'overflow-wrap', 'anywhere');
    });
  }

  // Widths set by hand are those of the screen the post was edited on. On a wider one the columns grow in proportion;
  // on a narrower one they are shared out again: whole words where they fit, then so that the table is as short as can be.
  function sized(root) { return Array.prototype.filter.call(root.querySelectorAll('table[data-rl-sized="1"]'), function (t) { return /px$/.test(t.style.width) && !t.matches('.rl-fit,[data-rl-fit="1"]') && !t.parentElement.closest('table'); }); }
  var pen;
  function fit(t) {
    var w = t.parentElement.clientWidth; if (!w) return; t.__rlf = w;
    t.setAttribute(A, 'fit'); if (t.offsetWidth <= w + 1) return;
    // every cell with the column it stands in
    var L = [], held = [], N = 0;
    Array.prototype.forEach.call(t.rows, function (row, r) { var c = 0; Array.prototype.forEach.call(row.cells, function (x) { while (held[c] > r) c++; L.push([x, r, c, x.colSpan]); for (var k = 0; k < x.colSpan; k++) held[c + k] = r + x.rowSpan; c += x.colSpan; N = Math.max(N, c); }); });
    if (N < 2 || w / N < 44) { t.removeAttribute(A); return; }   // too many columns for this screen: it scrolls as before
    // the lengths of words and texts, in letters' heights
    pen = pen || D.createElement('canvas').getContext('2d');
    var word = [], text = [], i; for (i = 0; i < N; i++) word.push([]);
    L.forEach(function (q) {
      if (q[3] > 1) return; var s = getComputedStyle(q[0].querySelector('strong,b') || q[0]), v = q[0].innerText, m = 0; pen.font = s.fontWeight + ' 100px ' + s.fontFamily;
      v.split(/\s+/).forEach(function (x) { x.split(/(?<=[-\/])/).forEach(function (y) { if (y.length < 17) m = Math.max(m, pen.measureText(y).width / 100); }); });
      if (m) word[q[2]].push(m); text.push([q[1], q[2], pen.measureText(one(v)).width / 100, v.split('\n').filter(one).length]);
    });
    var Z = [12.5, 11.5, 11, 10.5], z, pad = 9, need;
    var least = function (z, cap) { return word.map(function (m) { return Math.min(cap, (m.length ? Math.max.apply(null, m) : 1) * z + pad + 1); }); };
    var sum = function (a) { return a.reduce(function (x, y) { return x + y; }, 0); };
    for (i = 0; i < Z.length; i++) { z = Z[i]; need = least(z, 1e4); if (sum(need) <= w) break; }
    for (i = 120; sum(need) > w && i > 24; i -= 4) need = least(z, i);
    if (sum(need) > w) need = need.map(function (x, k, a) { return x * w / sum(a); });
    // what is left goes, bit by bit, to the column that makes the table shortest
    var tall = function (W2) { var R = []; text.forEach(function (q) { var h = Math.max(q[3], Math.ceil(q[2] * z * 1.12 / Math.max(8, W2[q[1]] - pad))); if (h > (R[q[0]] || 0)) R[q[0]] = h; }); return sum(R.filter(Boolean)); };
    for (var left = w - sum(need), st = Math.max(6, left / 24); left > 1; left -= st) {
      var best = 0, bh = Infinity; st = Math.min(st, left); for (i = 0; i < N; i++) { var W3 = need.slice(); W3[i] += st * 2; var h = tall(W3) + i * 1e-6; if (h < bh) { bh = h; best = i; } } need[best] += st;
    }
    var g = D.createElement('colgroup'); g.setAttribute(A, 'cols'); need.forEach(function (x) { var c = D.createElement('col'); c.style.width = (x / w * 100).toFixed(2) + '%'; g.appendChild(c); }); t.insertBefore(g, t.firstChild);
    t.setAttribute(A, 'fit slim'); t.style.setProperty('--rl-z', z + 'px');
    L.forEach(function (q) { if (q[0].style.getPropertyPriority('padding-left')) mark(q[0], 'thin', 'padding', '4px'); });
    L.forEach(function (q) { if (q[0].offsetWidth < 170) [q[0]].concat(Array.prototype.slice.call(q[0].querySelectorAll('div,p'))).forEach(function (e) { if (getComputedStyle(e).textAlign === 'justify') mark(e, 'left', 'text-align', 'left'); }); });   // no wide gaps between words
  }

  // ---------- 2. white on dark ----------
  function rgba(s) { var m = /rgba?\(([^)]+)\)/.exec(s || ''); if (!m) return null; var p = m[1].split(/[\s,\/]+/).filter(Boolean).map(parseFloat); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; }
  function lum(c) { var f = function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); }
  function ratio(a, b) { return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); }
  // the lightness of an element's own background; null where it has none
  function ground(e, s) {
    s = s || getComputedStyle(e);
    if (/gradient/.test(s.backgroundImage)) {
      var st = (s.backgroundImage.match(/rgba?\([^)]+\)/g) || []).map(rgba).filter(function (c) { return c && c[3] > 0.6; });
      if (st.length && !/text/.test(s.webkitBackgroundClip || '')) return st.reduce(function (a, c) { return a + lum(c); }, 0) / st.length;
    }
    var b = rgba(s.backgroundColor); return b && b[3] > 0.6 ? lum(b) : null;
  }
  function own(e) { for (var n = e.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && /[^\s\u00a0\u200b]/.test(n.nodeValue)) return true; return false; }
  function light(root) {
    var seen = 0;
    root.querySelectorAll('[style*="background"],[bgcolor],[class],tr,th,td').forEach(function (d) {
      if (d.closest('[data-rl-jumpnav],[data-rl-formbar],button,svg')) return;
      var g = ground(d); if (g === null || g > 0.28) return;
      [d].concat(Array.prototype.slice.call(d.querySelectorAll('*'))).forEach(function (e) {
        if (!own(e) || e.closest('button,svg,select,input')) return;
        for (var n = e, k = null; n && n !== d; n = n.parentElement) { k = ground(n); if (k !== null) return; }   // it has a background of its own
        var s = getComputedStyle(e), c = rgba(s.webkitTextFillColor || s.color); if (!c) return;
        var r = ratio(lum(c), g); if (r >= 4.5 || ratio(1, g) <= r) return;
        // a light patch inside keeps its dark text
        e.querySelectorAll('*').forEach(function (p) { var q = ground(p); if (q !== null && q > 0.5 && getComputedStyle(p).color === s.color) mark(p, 'dark', 'color', '#15110d'); });
        mark(e, 'white', 'color', '#fff'); if (e.style.getPropertyPriority('-webkit-text-fill-color')) mark(e, 'white', '-webkit-text-fill-color', '#fff'); seen++;
      });
    });
    return seen;
  }

  // ---------- 3. a blog post on a phone: the whole screen ----------
  function phone() {
    if (!/(^|\.)blogspot\.[a-z.]+$/.test(location.hostname) || !/^\/(\d{4}\/\d\d|p)\/.+\.html$/.test(location.pathname)) return;
    var R = D.documentElement, st = D.createElement('style'), P = 'html[data-rl-full] ', L = 'max(12px,env(safe-area-inset-left,0px))', G = 'max(12px,env(safe-area-inset-right,0px))';
    st.textContent = '@media screen and (max-width:700px),screen and (max-height:500px) and (pointer:coarse){'
      + P + '.wrap{padding-left:0!important;padding-right:0!important;max-width:none!important}'
      + P + '.wrap>:not(.main){margin-left:12px!important;margin-right:12px!important}'
      + P + '.wrap>.main{margin-left:0!important;margin-right:0!important}'
      + P + '.main .post{box-sizing:border-box!important;width:auto!important;max-width:none!important;margin-left:0!important;margin-right:0!important;border-left:0!important;border-right:0!important;border-radius:0!important;padding-left:' + L + '!important;padding-right:' + G + '!important}'
      + P + '.post-body [data-rl-sec="document"]{margin-left:0!important;margin-right:0!important;padding-left:0!important;padding-right:0!important;border:0!important;border-radius:0!important;box-shadow:none!important}'
      + P + ':is(.rl-tabs,.rl-top,[data-rl-jumpnav]){transition:transform .25s ease,opacity .25s ease}'
      + P.replace(']', '][data-rl-away]') + '.rl-tabs{transform:translateY(calc(100% + 44px))}'
      + P.replace(']', '][data-rl-away]') + '[data-rl-jumpnav]{transform:translateY(-160%);opacity:0;pointer-events:none}'
      + P.replace(']', '][data-rl-away]') + '.rl-top{opacity:0!important;pointer-events:none!important}}'
      + '@media (prefers-reduced-motion:reduce){' + P + ':is(.rl-tabs,.rl-top,[data-rl-jumpnav]){transition:none}}';
    D.head.appendChild(st); R.setAttribute('data-rl-full', '1');
    var last = W.scrollY, run = 0;
    var show = function () { run = 0; if (R.hasAttribute('data-rl-away')) R.removeAttribute('data-rl-away'); };
    // the Jump to list stays while it is open
    var open = function () { return Array.prototype.some.call(D.querySelectorAll('[data-rl-jumpnav]'), function (h) { return h.shadowRoot && h.shadowRoot.querySelector('[aria-expanded="true"]'); }); };
    W.addEventListener('scroll', function () {
      var y = Math.max(0, W.scrollY), d = y - last; last = y;
      if (y < 160 || y + W.innerHeight > R.scrollHeight - 60) { show(); return; }
      if (!d) return; run = (run > 0) === (d > 0) ? run + d : d;
      if (run < -24) show(); else if (run > 48 && !R.hasAttribute('data-rl-away') && !open()) R.setAttribute('data-rl-away', '1');
    }, { passive: true });
    D.addEventListener('focusin', function (e) { if (e.target.closest && e.target.closest('.rl-tabs,[data-rl-jumpnav]')) show(); });
  }

  function roots() { return Array.prototype.filter.call(D.querySelectorAll('.post-body,[data-rl-doc]'), function (r) { return !(r.parentElement && r.parentElement.closest('.post-body,[data-rl-doc]')) && !r.closest('[data-rl-sheet]'); }); }
  function editing(r) { return !!(r.closest('[contenteditable="true"],[data-doc-editor]') || r.querySelector('[contenteditable="true"]')); }
  function read(r) { if (editing(r)) { if (r.querySelector('[' + A + ']')) undo(r); return; } try { var S = sized(r).filter(function (t) { return t.__rlf !== t.parentElement.clientWidth; }); S.forEach(function (t) { undo(t); t.removeAttribute(A); t.style.removeProperty('--rl-z'); }); wrap(r); S.forEach(fit); light(r); } catch (e) { if (W.console) console.warn('read', e); } }
  var timer, first = 0; function soon() { clearTimeout(timer); var now = Date.now(); if (!first) first = now; timer = setTimeout(function () { first = 0; roots().forEach(read); }, now - first > 900 ? 0 : 200); }
  function start() {
    var st = D.createElement('style');
    st.textContent = AT + ':is(td,th){word-break:normal!important;overflow-wrap:break-word!important}'
      + AT + '[' + A + '~="wrap"]{white-space:normal!important}'
      + AT + ':is(td,th)[' + A + '~="long"]{overflow-wrap:anywhere!important;min-width:150px}'
      + '@media screen{'   // paper is printed without the backgrounds
      + AT + '[' + A + '~="white"][' + A + ']{color:#fff!important;-webkit-text-fill-color:#fff!important}'
      + AT + '[' + A + '~="dark"][' + A + ']{color:#15110d!important;-webkit-text-fill-color:#15110d!important}}';
    var F = AT + 'table[data-rl-sized][' + A + '~="fit"]', G = F.replace('"fit"', '"slim"');
    st.textContent += F + '{width:100%!important;min-width:0!important;max-width:100%!important;table-layout:fixed!important}'
      + G + ' :is(td,th){width:auto!important;min-width:0!important;max-width:none!important;letter-spacing:0!important;font-size:var(--rl-z)!important;padding:4px!important;overflow-wrap:anywhere!important}' + G + ' th{text-transform:none!important}' + G + ' [' + A + '~="left"]{text-align:left!important}';
    D.head.appendChild(st); soon(); W.addEventListener('resize', soon); try { phone(); } catch (e) {}
    new MutationObserver(function (M) { for (var i = 0; i < M.length; i++) { var t = M[i].target; if (t.nodeType === 1 && !t.closest('[data-rl-jumpnav],[data-rl-formbar],[data-rl-sheet]') && (t.closest('.post-body,[data-rl-doc]') || t.querySelector('.post-body,[data-rl-doc]'))) { soon(); return; } } }).observe(D.body, { childList: true, subtree: true });
    new MutationObserver(function () { roots().forEach(function (r) { if (editing(r)) undo(r); }); soon(); }).observe(D.body, { attributes: true, attributeFilter: ['contenteditable', 'data-doc-editor'], subtree: true });
    var th = ''; var look = function () { var r = getComputedStyle(D.documentElement), t = r.getPropertyValue('--rl-grad') + r.getPropertyValue('--red-600') + D.documentElement.className + (D.documentElement.getAttribute('data-theme') || ''); if (t !== th) { if (th) { undo(); soon(); } th = t; } };
    look(); new MutationObserver(look).observe(D.documentElement, { attributes: true });
    W.addEventListener('load', function () { soon(); setTimeout(soon, 1500); });
  }
  W.RLRead = { wrap: wrap, sized: sized, light: light, ground: ground, read: read };
  if (D.body) start(); else D.addEventListener('DOMContentLoaded', start);
})(window, document);
