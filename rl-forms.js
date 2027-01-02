/* Postal Rulings: a Print and a Save PDF button on every form shown in a post, laid out for A4.
   One file for the Classic, Cozy, Fireside and Sapphire looks and for the blog. The buttons are
   added to the page on screen only: they are never part of the saved post. */
(function (W, D) {
  'use strict';
  if (W.RLForms) return;
  // the printed page lines go from a blog post first; the app looks have that code of their own
  var mf = D.currentScript && D.currentScript.src; if (mf && !W.RLPageClean) { var jf = D.createElement('script'); jf.src = mf.replace(/rl-forms\.js/, 'rl-foot.js'); jf.async = false; D.head.appendChild(jf); }
  // the "Jump to" list of a post travels with this file
  var me = D.currentScript && D.currentScript.src; if (me && !W.RLJump) { var js = D.createElement('script'); js.src = me.replace(/rl-forms\.js/, 'rl-jump.js'); js.async = false; D.head.appendChild(js); }
  // and so do the subject groups with the orders that refer to each other
  if (me && !W.RLGroups) { var jg = D.createElement('script'); jg.src = me.replace(/rl-forms\.js/, 'rl-groups.js'); jg.async = false; D.head.appendChild(jg); }
  // so do whole words in tables and white text on dark backgrounds
  if (me && !W.RLRead) { var jr = D.createElement('script'); jr.src = me.replace(/rl-forms\.js/, 'rl-read.js'); jr.async = false; D.head.appendChild(jr); }
  // and the "Flag an issue" button with the administrator's list
  if (me && !W.RLFlag) { var jx = D.createElement('script'); jx.src = me.replace(/rl-forms\.js/, 'rl-flag.js'); jx.async = false; D.head.appendChild(jx); }
  if (me && !W.RLBlogged && !/blogspot/.test(location.hostname)) { var jb = D.createElement('script'); jb.src = me.replace(/rl-forms\.js/, 'rl-blogged.js'); jb.async = false; D.head.appendChild(jb); }   // which rulings are on the blog
  // the check of spelling, fonts, tables and alignment: fetched only when the administrator's page shows its box
  if (me && !/blogspot/.test(location.hostname)) { var mc = new MutationObserver(function () { if (!D.querySelector('[data-rl-check]')) return; mc.disconnect(); var jc = D.createElement('script'); jc.src = me.replace(/rl-forms\.js/, 'rl-check.js'); D.head.appendChild(jc); }); mc.observe(D.documentElement, { childList: true, subtree: true }); }
  // and bulk publishing to the blog, in the same way
  if (me && !/blogspot/.test(location.hostname)) { var mb = new MutationObserver(function () { if (!D.querySelector('[data-rl-bulk]')) return; mb.disconnect(); var ju = D.createElement('script'); ju.src = me.replace(/rl-forms\.js/, 'rl-bulk.js'); D.head.appendChild(ju); }); mb.observe(D.documentElement, { childList: true, subtree: true }); }
  if (me && !W.RLDept && /blogspot/.test(location.hostname)) { var je = D.createElement('script'); je.src = me.replace(/rl-forms\.js/, 'rl-dept.js'); je.async = false; D.head.appendChild(je); }   // the departments beside the blog's search box
  // and what search engines read about a post on the blog
  if (me && !W.RLSeo && /blogspot/.test(location.hostname)) { var js2 = D.createElement('script'); js2.src = me.replace(/rl-forms\.js/, 'rl-seo.js'); js2.async = false; D.head.appendChild(js2); }
  var UI = '[data-rl-jumpnav],[data-rl-formbar],[data-rl-fitbar],[data-rl-anchor-btn],[data-rl-jump],.rltoc,.rl-side,.post-body .actions,script,style,template,button,svg';
  var BLOCK = 'p,div,table,ul,ol,li,h1,h2,h3,h4,h5,h6,section,blockquote';
  var one = function (s) { return String(s || '').replace(/[\u200b\u2060\ufeff]/g, '').replace(/[\s\u00a0]+/g, ' ').trim(); };

  // the words of a line, a line break counting as a space
  function words(c) { if (!c.querySelector('br,' + UI)) return one(c.textContent); var x = c.cloneNode(true); x.querySelectorAll(UI).forEach(function (n) { n.remove(); }); x.querySelectorAll('br').forEach(function (n) { n.replaceWith(' '); }); return one(x.textContent); }

  // ---------- which parts of a post are forms ----------
  // The post as a flat list of lines and tables, in reading order.
  function leaves(el, out) {
    Array.prototype.forEach.call(el.children, function (c) {
      if (c.matches(UI)) return;
      if (c.tagName === 'TABLE' || (c.children.length && c.querySelector('table') && !one(outside(c)))) { out.push({ el: c, t: '', table: c.tagName === 'TABLE' ? c : c.querySelector('table') }); return; }
      if (c.querySelector(BLOCK)) { leaves(c, out); return; }
      var t = words(c); if (t) out.push({ el: c, t: t });
    });
    return out;
  }
  function outside(c) { var x = c.cloneNode(true); x.querySelectorAll('table,' + UI).forEach(function (n) { n.remove(); }); return x.textContent; }
  var DOTS = /[._\u2026]{6,}|(?:\. ){5,}|_{3,}|(?:\u2026\s*){3,}/;
  var SIGN = /^[\W\d]*(?:signature|signed|name|designation|place|date|station|seal|office|address|account no|pin|mobile|dated|phone|e-?mail|accepted for|in the presence of)\b[^a-z]{0,3}(?:.{0,60})$/i;
  function blanks(tb) { var n = 0, all = 0; Array.prototype.forEach.call(tb.querySelectorAll('td'), function (c) { all++; if (!one(c.textContent) && !c.querySelector('img')) n++; }); return n >= 3 && n >= all * 0.25 ? n : 0; }
  function score(L, a, b) {
    var s = 0;
    for (var i = a; i < b; i++) { var x = L[i]; if (x.f == null) x.f = x.table ? (blanks(x.table) ? 3 : DOTS.test(x.table.textContent) ? 1 : 0) : DOTS.test(x.t) ? 1 : (x.t.length < 85 && SIGN.test(x.t)) ? 1 : 0; s += x.f; }
    return s;
  }
  function bold(el) { var b = el.querySelector('b,strong'); return /^H\d$/.test(el.tagName) || (!!b && one(b.textContent).length > one(el.textContent).length * 0.7) || +(el.style.fontWeight || 0) >= 600 || el.style.fontWeight === 'bold'; }
  function centred(el) { for (var n = el, i = 0; n && i < 3; n = n.parentElement, i++) if (n.style && n.style.textAlign) return n.style.textAlign === 'center'; return false; }
  var FILL = /\b(?:(?:undertaking|declaration|certificate|bond|nomination|indent|check ?list|claim)\b|(?:register|application) (?:of|for)\b|statement (?:of|showing)\b|proposal form\b)/i, FILLEND = /\b(?:undertaking|declaration|certificate|bond|nomination|indent|check ?list)$/i;
  // 'A' a line that names a form, 'B' an annexure or appendix, 'C' the title of a paper to be filled in, 'X' a new chapter
  function kind(x) {
    var t = x.t; if (!t || t.length > 130 || /^[(\["\u201c']/.test(t)) return '';
    var caps = t === t.toUpperCase() && /[A-Z]{3}/.test(t), hd = caps || centred(x.el) || bold(x.el);
    if (/(?:[._\u2026]\s*){4,}\d{1,4}$/.test(t) || /^(?:chapter|annexure|appendix|form)\b.{12,}\s\d{2,4}$/i.test(t) && !centred(x.el)) return /^chapter/i.test(t) ? 'X' : '';   // a line of the contents page
    if (/^(?:ch\.?|chapter|part)\s*[-\u2013]?\s*(?:\d+|[ivxl]+)\b/i.test(t) && t.length < 90) return 'X';
    if (/^(?:annex(?:ure)?|appendix|enclosure)\b[\s\-\u2013\u2014:.()]*(?:no\.?\s*)?[\dA-Za-z]{0,5}[\s\-\u2013\u2014.)]*(?:\([^)]*\))?$/i.test(t)) return 'B';
    if (/^(?:annexure|appendix)\b/i.test(t) && hd && t.length < 70 && !/\bpara\b|dated|\u2026/i.test(t)) return 'B';
    if (/[.;:]$/.test(t) && !caps && !/\b(?:no|form)\.$/i.test(t)) return '';
    if (/^of\b/.test(t)) return '';
    if (t.length < 60 && hd && /(?:आवेदन|निविदा|घोषणा|विकल्प)[\s-]*(?:पत्र|प्रपत्र|फॉर्म)$|^प्रपत्र\b/.test(t)) return 'A';
    if (/^(?:standard |revised |specimen )?(?:form|proforma|pro[- ]forma|format)\b/i.test(t) && (caps || /^\w+\s*(?:gfr|no\.?|t\.?r\.?|[a-z]{0,6})?[\s\-\u2013.]*\d+/i.test(t) || (hd && t.length < 100))) return 'A';
    if (/^GFR\s*[-\u2013]?\s*\d+\s*(?:[-\u2013]\s*[A-Z])?$/.test(t)) return 'A';
    if (/\b(?:form|proforma|pro[- ]forma)$/i.test(t) && hd && t.length < 90 && !/^\d+[.)]/.test(t)) return 'A';
    if (hd && !/^\d+[.)]|^\(?[ivx]+[.)]/i.test(t) && (FILL.test(t.split(' ').slice(0, 4).join(' ')) || FILLEND.test(t))) return 'C';
    return '';
  }
  var STRONG = /^(?:FORM\s+(?:[A-Z]{2,6}\s*[-\u2013]?\s*)?(?:\d+|[IVX]+)|GFR\s*[-\u2013]?\s*\d+)/;
  function find(root) {
    var L = leaves(root, []), rep = {}, K, S = [], i, j;
    // a file number repeated at the head of every page of the source is not part of the form
    L.forEach(function (x) { if (/^(?:file no|generated from|computer no)/i.test(x.t)) rep[x.t] = (rep[x.t] || 0) + 1; });
    Object.keys(rep).forEach(function (t) { if (rep[t] > 2) L.forEach(function (x) { if (x.t === t) x.run = 1; else if (x.t.indexOf(t) === 0) { x.cut = t; x.t = x.t.slice(t.length).trim(); } }); });
    // nor is a page number standing alone in the middle
    L.forEach(function (x) { if (!x.table && /^(?:\d{1,3}|[-\u2013\s]*:+[-\u2013\s]*\d{1,3}[-\u2013\s]*:+[-\u2013\s]*)$/.test(x.t) && centred(x.el)) x.run = 1; });
    K = L.map(function (x) { return x.run ? '' : kind(x); });
    for (i = 0; i < L.length; i++) if (K[i]) {
      var last = S[S.length - 1], in_ = last && last.k !== 'X', t = L[i].t;
      if (K[i] === 'X') { if (in_ && /^part\b/i.test(t) && (last.k === 'A' || last.sub) && i - last.a < 40) continue; S.push({ k: 'X', a: i }); continue; }
      // the title lines under a form's number belong to the same form
      if (in_ && i - last.h <= 4 && !score(L, last.a, i) && !(K[i] === last.k && K[i] !== 'C' && /\d|\b[ivxl]+\b/i.test(t))) { if (last.k !== K[i]) last.sub = true; if (K[i] === 'A') last.k = 'A'; last.h = i; last.n++; continue; }
      if (K[i] === 'C' && in_ && (last.k === 'A' || last.k === 'B' && !/^app/i.test(L[last.a].t)) && i - last.a < 60) continue;   // an undertaking or certificate inside a form
      S.push({ k: K[i], a: i, h: i, n: 1 });
    }
    var out = [];
    S.forEach(function (s, n) {
      if (s.k === 'X' || s.n > 5 || (s.k === 'B' && !s.sub && /^app/i.test(L[s.a].t))) return;
      var nx = S[n + 1], b = nx ? nx.a : L.length, sc = score(L, s.a, b), strong = STRONG.test(L[s.a].t) && b - s.a > 2;
      for (var z = b - 1, tail = 0; z > s.a && !L[z].f; z--) tail += L[z].table ? 0 : L[z].t.length;
      if (!(nx && nx.k !== 'C' && b - s.a <= 60) || (!strong && b - z > 9 && tail > 1200)) {
        // where nothing marks the end, the form ends with its last line to be filled in
        var e = s.a, gap = 0;
        for (j = s.a; j < b; j++) { if (L[j].f) { e = j; gap = 0; } else if (++gap > 18 && e > s.a) break; }
        for (j = e + 1; j < b && j <= e + 8 && L[j].t && L[j].t.length < 75 && !/^(?:\(?\d+[.)]\s*)?\[/.test(L[j].t) && !centred(L[j].el); j++); b = j;
        sc = score(L, s.a, b);
      }
      if (b - s.a < 3 && sc < 3) return;
      if (!strong && (sc < (s.k === 'A' ? 1 : 3) || sc < (b - s.a) * 0.1)) return;
      out.push({ L: L, a: s.a, b: b, title: title(L, s.a, b), k: s.k, score: sc });
    });
    return out;
  }
  function title(L, a, b) {
    var o = [];
    for (var i = a; i < Math.min(b, a + 9) && o.length < 2; i++) {
      var t = L[i].t; if (!t) break; if (L[i].run || /^[(\[]/.test(t) || /^(?:file no|government of|ministry of|department of|name of|office of|o\/o|no\.)/i.test(t)) continue;
      if (i > a && (t.length > 130 || L[i].f || /^\d+[.)]/.test(t))) break; t = t.replace(/\([^)]*\)/g, ' ').replace(DOTS, ' ').replace(/\s+/g, ' ').trim();
      if (!t || (o.length && (o[0].toLowerCase() === t.toLowerCase() || !(t === t.toUpperCase() && t.length > 5 || bold(L[i].el) || centred(L[i].el))))) continue; o.push(t.replace(/^subject\s*:\s*/i, ''));
    }
    return o.join(' - ').slice(0, 130) || 'Form';
  }

  // ---------- the sheet: the form alone, black on white, with its own lines ----------
  var KEEP = ['text-align', 'vertical-align', 'padding-left', 'margin-left', 'text-indent', 'font-style', 'text-decoration', 'text-decoration-line', 'display', 'writing-mode', 'transform', 'white-space', 'width', 'min-width'];
  var CSS = ':host{all:initial;display:block;color:#000;background:#fff}*{box-sizing:border-box}' +
    '.rl{--k:1;font:400 calc(14.4px*var(--k))/1.42 Arial,Helvetica,"Liberation Sans","Noto Sans","Noto Sans Devanagari",sans-serif;color:#000;background:#fff;-webkit-text-size-adjust:100%;text-size-adjust:100%;overflow-wrap:break-word;padding:0 1px}' +
    '.rl p,.rl div.b{margin:0 0 5px}.rl h1,.rl h2,.rl h3,.rl h4,.rl h5,.rl h6{font-size:calc(15px*var(--k));margin:0 0 5px}.rl .li{margin:0 0 4px;padding-left:26px;text-indent:-26px}.rl .mk{display:inline-block;width:26px;text-indent:0}' +
    '.rl table{border-collapse:collapse;width:100%;margin:8px 0 12px;font-size:calc(12.6px*var(--k));line-height:1.35}.rl th,.rl td{border:1px solid #000;padding:4px 5px;vertical-align:top;text-align:left;font-weight:400;color:#000;background:#fff}' +
    '.rl th{font-weight:700;text-align:center}.rl td p,.rl th p{margin:0 0 2px}.rl thead{display:table-header-group;break-after:avoid;page-break-after:avoid}.rl tr{break-inside:avoid;page-break-inside:avoid}.rl tr.e>td{height:var(--e,30px)}.rl tr.e1>td{height:var(--e1,90px)}' +
    '.rl table.pl th,.rl table.pl td{border:0;padding:2px 4px}.rl img{max-width:100%;height:auto}.rl .hw{white-space:nowrap;overflow:hidden}.rl b,.rl strong{font-weight:700}.rl .keep{break-after:avoid;page-break-after:avoid}' +
    '.rl.s1 table{font-size:calc(11.4px*var(--k))}.rl.s2 table{font-size:calc(10.2px*var(--k))}.rl.s2 th,.rl.s2 td{padding:3px 3px}.rl.s3 table{font-size:calc(9px*var(--k))}.rl.s3 th,.rl.s3 td{padding:2px 2px}.rl.s4 table{font-size:calc(7.8px*var(--k))}.rl.s4 th,.rl.s4 td{padding:2px 1px;overflow-wrap:anywhere}';
  function band(tr) { var c = tr.cells; if (!c.length) return false; if (/rl-grad|b30000/i.test(tr.getAttribute('style') || '')) return true; return Array.prototype.every.call(c, function (x) { return x.tagName === 'TH' || /background[^;]*(b30000|179,\s*0,\s*0|rl-grad)/i.test(x.getAttribute('style') || ''); }); }
  function sheet(f) {
    var gone = {}; f.L.slice(f.a, f.b).forEach(function (x) { if (x.run) gone[x.t] = 1; if (x.cut) gone.$ = x.cut; });
    var r = D.createRange(); r.setStartBefore(f.L[f.a].el); r.setEndAfter(f.L[f.b - 1].el);
    var box = D.createElement('div'); box.className = 'rl'; box.appendChild(r.cloneContents());
    box.querySelectorAll(UI).forEach(function (n) { n.remove(); });
    if (Object.keys(gone).length) { box.querySelectorAll('p,div,h1,h2,h3,h4').forEach(function (n) { if (!n.closest('table') && gone[words(n)]) n.remove(); }); if (gone.$) { var tw = D.createTreeWalker(box, 4), tn; while ((tn = tw.nextNode())) if (one(tn.nodeValue).indexOf(gone.$) === 0) { tn.nodeValue = one(tn.nodeValue).slice(gone.$.length); break; } } }
    var heads = []; box.querySelectorAll('table').forEach(function (tb) { var n = 0; while (n < tb.rows.length && band(tb.rows[n])) n++; heads.push(n === tb.rows.length ? 0 : n); });
    // a sheet of rows that only lays out names or signatures side by side has no lines
    var plain = Array.prototype.map.call(box.querySelectorAll('table'), function (tb) { var c = Array.prototype.slice.call(tb.querySelectorAll('td,th')); return !tb.hasAttribute('data-rl-src') && c.length > 0 && c.every(function (x) { var s = x.getAttribute('style') || ''; return /border/i.test(s) && !/solid|dotted|dashed|double/i.test(s); }); });
    box.querySelectorAll('ul,ol').forEach(function (l) {
      var none = /none/.test(l.style.listStyle + l.style.listStyleType), n = parseInt(l.getAttribute('start') || '1', 10);
      Array.prototype.slice.call(l.children).forEach(function (li) {
        if (li.tagName !== 'LI') return;
        var d = D.createElement('div'); d.className = 'li'; if (!none && !/none/.test(li.style.listStyle + li.style.listStyleType)) { var m = D.createElement('span'); m.className = 'mk'; m.textContent = l.tagName === 'OL' ? (n++) + '.' : '\u2022'; d.appendChild(m); }
        while (li.firstChild) d.appendChild(li.firstChild); l.replaceChild(d, li);
      });
      var w = D.createElement('div'); while (l.firstChild) w.appendChild(l.firstChild); l.parentNode.replaceChild(w, l);
    });
    box.querySelectorAll('*').forEach(function (n) {
      var st = n.style, k = {}, inTb = n.closest('table'), cell = /^T[DH]$/.test(n.tagName), line = '';
      if (!st) return;
      KEEP.forEach(function (p) { var v = st.getPropertyValue(p); if (v && !/var\(/.test(v)) k[p] = v; });
      var w = st.fontWeight, top = parseFloat(st.marginTop) || 0, clip = st.whiteSpace === 'nowrap' && st.overflow === 'hidden';
      if (!inTb && /^(P|DIV)$/.test(n.tagName)) { var d0 = k.display; delete k.width; delete k['min-width']; if (/flex|grid|block/.test(d0 || '')) delete k.display; }
      if (n.tagName === 'TABLE' || n.tagName === 'TR' || n.tagName === 'TBODY') k = {};
      if (cell) { delete k.display; delete k['white-space']; delete k['min-width']; if (/px/.test(k.width || '')) delete k.width; delete k['margin-left']; }
      if (n.tagName === 'COL') k = /%/.test(st.width) ? { width: st.width } : {};
      if (n.tagName === 'IMG') { k = {}; if (st.width) k.width = st.width; }
      if (!cell && !inTb && /solid|dotted|dashed/.test(st.borderBottomStyle || '') && /^SPAN$/.test(n.tagName)) line = st.borderBottomStyle;
      if (k['margin-left'] && parseFloat(k['margin-left']) < 0) delete k['margin-left'];
      var open = n.getAttribute('data-rl-open') || '', cs = n.getAttribute('colspan'), rs = n.getAttribute('rowspan'), src = n.getAttribute('src'), wd = n.getAttribute('width'), al = n.getAttribute('align');
      Array.prototype.slice.call(n.attributes).forEach(function (a) { if (a.name !== 'class' || !/^(li|mk)$/.test(a.value)) n.removeAttribute(a.name); });
      Object.keys(k).forEach(function (p) { st.setProperty(p, k[p]); });
      if (cs) n.setAttribute('colspan', cs); if (rs) n.setAttribute('rowspan', rs); if (src) n.setAttribute('src', src);
      if (n.tagName === 'IMG' && wd && !k.width) st.width = /%/.test(wd) ? wd : parseFloat(wd) + 'px';
      if (al && !k['text-align']) st.textAlign = al;
      if (st.textAlign === 'justify' && !n.querySelector('table') && DOTS.test(n.textContent)) st.textAlign = 'left';
      if (w === 'bold' || +w >= 600) st.fontWeight = '700'; else if (w === 'normal' || (+w && +w < 600)) st.fontWeight = '400';
      if (top >= 14 && !inTb) st.marginTop = Math.min(top, 44) + 'px';
      if (clip) n.classList.add('hw');
      if (line) st.borderBottom = '1px ' + line + ' #000';
      if (open) [['t', 'top'], ['r', 'right'], ['b', 'bottom'], ['l', 'left']].forEach(function (o) { if (open.indexOf(o[0]) >= 0) st.setProperty('border-' + o[1], 'none'); });
    });
    box.querySelectorAll('table').forEach(function (tb, i) {
      if (plain[i]) tb.classList.add('pl');
      var rows = Array.prototype.slice.call(tb.rows), h = heads[i], empty = rows.filter(function (tr, n) { return n >= h && !one(tr.textContent) && !tr.querySelector('img'); });
      empty.forEach(function (tr) { tr.classList.add(empty.length === 1 ? 'e1' : 'e'); });
      if (!tb.querySelector('col[style*="width"]') && !rows.some(function (tr) { return Array.prototype.some.call(tr.cells, function (c) { return /%/.test(c.style.width); }); })) {
        var grid = [], nc = 0; rows.forEach(function (tr, n) { var x = 0; Array.prototype.forEach.call(tr.cells, function (c) { grid[n] = grid[n] || []; while (grid[n][x]) x++; for (var a = 0; a < c.rowSpan; a++) for (var b = 0; b < c.colSpan; b++) { grid[n + a] = grid[n + a] || []; grid[n + a][x + b] = c; } x += c.colSpan; nc = Math.max(nc, x); }); });
        for (var q = 0; q < nc && nc < 8; q++) { var cells = grid.slice(h).map(function (g) { return g[q]; }).filter(Boolean); if (cells.length && cells.every(function (c) { return c.colSpan === 1 && !one(c.textContent) && !c.querySelector('img'); })) cells[0].style.width = Math.round(Math.max(12, 84 / nc)) + '%'; }
      }
      if (!h) return;
      var th = D.createElement('thead'), inHead = rows.slice(0, h).every(function (tr, n) { return Array.prototype.every.call(tr.cells, function (c) { return n + c.rowSpan <= h; }); });
      rows.slice(0, h).forEach(function (tr) { Array.prototype.slice.call(tr.cells).forEach(function (c) { if (c.tagName === 'TH') return; var x = D.createElement('th'); if (c.colSpan > 1) x.colSpan = c.colSpan; if (c.rowSpan > 1) x.rowSpan = c.rowSpan; x.style.cssText = c.style.cssText; while (c.firstChild) x.appendChild(c.firstChild); tr.replaceChild(x, c); }); if (inHead) th.appendChild(tr); });
      if (inHead) { var cg = tb.querySelector('colgroup'); tb.insertBefore(th, cg ? cg.nextSibling : tb.firstChild); }
    });
    // empty shells left by the clone
    box.querySelectorAll('p,div').forEach(function (n) { if (!n.querySelector('img,table') && !one(n.textContent)) n.remove(); });
    var first = box.querySelectorAll('p,h1,h2,h3,h4'); for (var q = 0; q < Math.min(3, first.length); q++) first[q].classList.add('keep');
    return box;
  }
  var MM = 96 / 25.4, MARGIN = 12, FULL = { portrait: [210, 297], landscape: [297, 210] };
  // Puts the sheet on an A4 page off screen: upright where it fits, sideways for wide tables, then smaller letters.
  function mount(f) {
    var host = D.createElement('div'); host.setAttribute('data-rl-sheet', '1'); host.style.cssText = 'position:absolute;left:-20000px;top:0;contain:layout';
    var root = host.attachShadow({ mode: 'open' }), css = D.createElement('style'), box = sheet(f), tabs, dir, over, i;
    css.textContent = CSS; root.appendChild(css); root.appendChild(box); D.body.appendChild(host);
    box.querySelectorAll('p,div').forEach(function (n) { var c = getComputedStyle(n), t = parseFloat(c.textIndent) || 0; if (t >= 0 || n.classList.contains('li')) return; var pad = parseFloat(c.paddingLeft) || 0, room = pad; for (var q = n; q && q !== box; q = q.parentElement) { var cq = getComputedStyle(q); room += (parseFloat(cq.marginLeft) || 0) + (q === n ? 0 : parseFloat(cq.paddingLeft) || 0); } if (room + t < 0) n.style.paddingLeft = Math.ceil(pad - room - t) + 'px'; });
    tabs = Array.prototype.slice.call(box.querySelectorAll('table'));
    var width = function (o) { return Math.floor((FULL[o][0] - 2 * MARGIN) * MM); };
    var set = function (o, s) { dir = o; host.style.width = width(o) + 'px'; box.className = 'rl' + (s ? ' s' + s : ''); };
    over = function () { return tabs.some(function (t) { return t.getBoundingClientRect().width > width(dir) + 1.5; }); };
    var cols = tabs.reduce(function (m, t) { return Math.max(m, Array.prototype.reduce.call(t.rows, function (a, r) { return Math.max(a, Array.prototype.reduce.call(r.cells, function (n, c) { return n + c.colSpan; }, 0)); }, 0)); }, 0);
    set('portrait', 0); if (over() || cols >= 10) { set('portrait', 1); if (over() || cols >= 10) set('landscape', 0); }
    for (i = 1; i <= 4 && over(); i++) set(dir, i);
    var m = { host: host, box: box, dir: dir, w: width(dir), h: Math.floor((FULL[dir][1] - 2 * MARGIN) * MM) };
    m.turn = function (o, z) { set(o, z); m.dir = o; m.w = width(o); m.h = Math.floor((FULL[o][1] - 2 * MARGIN) * MM); return !over(); };
    return m;
  }
  // The last page never holds only a few lines, and a single empty entry row takes the rest of its page.
  var USE = 0.985;
  function fit(m) {
    var H = m.h, st = m.box.style, cls = m.box.className, lay = function () { H = m.h; var c = collect(m, true), P = paginate(c, H * USE), l = P[P.length - 1] || [], u = l.reduce(function (a, p) { return Math.max(a, p[2] + p[1] - p[0]); }, 0); return { n: P.length, used: u }; };
    var now = lay(), steps = [['--e1', '60px'], ['--e', '25px'], ['--e', '21px'], ['--k', '0.96'], ['--k', '0.92'], ['--k', '0.88']], i;
    if (now.n > 1 && now.used < H * (m.dir === 'landscape' ? 0.5 : 0.3)) {
      for (i = 0; i < steps.length; i++) { st.setProperty(steps[i][0], steps[i][1]); if (lay().n < now.n) { now = lay(); break; } }
      if (i === steps.length) { st.removeProperty('--e'); st.removeProperty('--e1'); st.removeProperty('--k'); now = lay(); }
    }
    if (now.n > 1 && m.dir === 'landscape') { if (m.turn('portrait', 1) && lay().n < now.n) now = lay(); else { m.turn('landscape', 0); m.box.className = cls; now = lay(); } }
    var ones = m.box.querySelectorAll('tr.e1').length, left = H * 0.97 - now.used, e1 = parseFloat(st.getPropertyValue('--e1')) || 90;
    if (ones && now.n === 1 && left > 30) { st.setProperty('--e1', Math.floor(e1 + left / ones) + 'px'); if (lay().n > 1) st.setProperty('--e1', Math.floor(e1 + left / ones * 0.8) + 'px'); if (lay().n > 1) st.setProperty('--e1', e1 + 'px'); }
    var oy = m.box.getBoundingClientRect().top, starts = paginate(collect(m, true), m.h * USE).slice(1).map(function (p) { return p[p.length - 1][0]; }), els = Array.prototype.filter.call(m.box.querySelectorAll('p,div,table,h1,h2,h3,h4'), function (n) { return !n.parentElement.closest('table'); });
    starts.forEach(function (y) { var e = els.filter(function (n) { return Math.abs(n.getBoundingClientRect().top - oy - y) < 3; })[0]; if (e) e.style.breakBefore = 'page'; });
    return m;
  }
  function ready(m) {
    var im = Array.prototype.slice.call(m.box.querySelectorAll('img'));
    return Promise.all(im.map(function (x) { return x.complete ? 1 : new Promise(function (res) { x.onload = x.onerror = res; setTimeout(res, 6000); }); })).then(function () { try { fit(m); } catch (e) {} return m; });
  }

  // ---------- Print ----------
  function print(f) {
    if (inApp()) return save(f, 'PDF saved to your Downloads folder. Open it there to print.');
    var m = mount(f), st = D.createElement('style'), was = D.title, done = false;
    st.setAttribute('media', 'print');
    st.textContent = '@page{size:A4 ' + m.dir + ';margin:' + MARGIN + 'mm}:root{color-scheme:light!important}html,body{height:auto!important;min-height:0!important;max-height:none!important;overflow:visible!important;background:#fff!important;margin:0!important;padding:0!important;display:block!important;position:static!important;width:auto!important;transform:none!important}' +
      'body>*:not([data-rl-sheet]){display:none!important}body>[data-rl-sheet]{position:static!important;left:0!important;width:auto!important;contain:none!important;display:block!important}';
    D.head.appendChild(st); D.title = fileName(f);
    var off = function () { if (done) return; done = true; D.title = was; st.remove(); m.host.remove(); W.removeEventListener('afterprint', later); };
    var phone = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
    // phones report the end of printing before the pages are drawn: there the sheet stays until the next touch
    var later = function () { if (!phone) setTimeout(off, 500); };
    return ready(m).then(function () { W.addEventListener('afterprint', later); W.__rlSheet = m; if (!W.__rlNoPrint) W.print(); setTimeout(function () { D.addEventListener('pointerdown', off, { once: true, capture: true }); }, 1500); });
  }

  // ---------- Save PDF: the same sheet written out as a real PDF, letters and lines ----------
  var AW = ['7q7q9vfgfgopij5b9999atg87q997q7qfgfgfgfgfgfgfgfgfgfg7q7qg8g8g8fgs7ijijk2k2ijgzlmk27qdwijfgn5k2lmijlmk2ijgzk2ijq8ijijgz7q7q7qd1fg99fgfgdwfgfg7qfgfg6666dw66n5fgfgfgfg99dw7qfgdwk2dwdwdw9a789ag8', '7q99d6fgfgopk26m9999atg87q997q7qfgfgfgfgfgfgfgfgfgfg9999g8g8g8gzr3k2k2k2k2ijgzlmk27qfgk2gzn5k2lmijlmk2ijgzk2ijq8ijijgz997q99g8fg99fggzfggzfg99gzgz7q7qfg7qopgzgzgzgzatfg99gzfglmfgfgdwat7satg8'];
  var EXT = { '\u2026': [0x85, 1000, 1000], '\u2018': [0x91, 222, 278], '\u2019': [0x92, 222, 278], '\u201c': [0x93, 333, 500], '\u201d': [0x94, 333, 500], '\u2022': [0x95, 350, 350], '\u2013': [0x96, 556, 556], '\u2014': [0x97, 1000, 1000], '\u00a7': [0xa7, 556, 556], '\u00b0': [0xb0, 400, 400], '\u00b7': [0xb7, 278, 278], '\u00bd': [0xbd, 834, 834], '\u00bc': [0xbc, 834, 834], '\u00be': [0xbe, 834, 834], '\u00d7': [0xd7, 584, 584], '\u00f7': [0xf7, 584, 584], '\u00a3': [0xa3, 556, 556], '\u00a9': [0xa9, 737, 737], '\u00ae': [0xae, 737, 737], '\u00b1': [0xb1, 584, 584] };
  function code(ch, b) { var c = ch.charCodeAt(0); if (c >= 32 && c < 127) return [c, parseInt(AW[b].substr((c - 32) * 2, 2), 36)]; var x = EXT[ch]; return x ? [x[0], x[1 + b]] : null; }
  function enc(t, b) { var s = '', w = 0; for (var i = 0; i < t.length; i++) { var c = code(t[i], b); if (!c) return null; w += c[1]; s += c[0] === 40 || c[0] === 41 || c[0] === 92 ? '\\' + String.fromCharCode(c[0]) : String.fromCharCode(c[0]); } return { s: s, w: w / 1000 }; }
  function collect(m, quick) {
    var o = m.box.getBoundingClientRect(), ox = o.left, oy = o.top, words = [], lines = [], pics = [], units = [], heads = [];
    var tw = D.createTreeWalker(m.box, 4), n, rg = D.createRange(), cache = new Map();
    var info = function (el) {
      var x = cache.get(el); if (x) return x; var c = getComputedStyle(el), clip = el.closest('.hw'), rot = 0;
      if (c.writingMode && c.writingMode !== 'horizontal-tb') { rot = 90; for (var p = el; p && p !== m.box; p = p.parentElement) { var tf = getComputedStyle(p).transform; if (tf && tf !== 'none' && parseFloat(tf.slice(7)) < 0) rot = -90; } }
      x = { b: +c.fontWeight >= 600 || c.fontWeight === 'bold' ? 1 : 0, i: c.fontStyle === 'italic' || c.fontStyle === 'oblique' ? 1 : 0, z: parseFloat(c.fontSize), u: /underline/.test(c.textDecorationLine || c.textDecoration || '') || !!el.closest('u'), rot: rot, clip: clip ? clip.getBoundingClientRect() : null, fam: c.fontFamily };
      cache.set(el, x); return x;
    };
    while ((n = tw.nextNode())) {
      var s = n.nodeValue, re = /[^\s\u00a0]+/g, w; if (!/[^\s\u00a0\u200b]/.test(s)) continue; var f = info(n.parentElement);
      while ((w = re.exec(s))) {
        var parts = [[w.index, w.index + w[0].length]], k, t; if (quick) { rg.selectNodeContents(n); Array.prototype.forEach.call(rg.getClientRects(), function (b) { words.push({ x: b.left - ox, y: b.top - oy, w: b.width, h: b.height, t: '', f: f }); }); break; } rg.setStart(n, w.index); rg.setEnd(n, w.index + w[0].length); var rc = rg.getClientRects(); if (!rc.length) continue;
        if (rc.length > 1) { // a long word carried over to the next line
          parts = []; var lastTop = null; for (k = w.index; k < w.index + w[0].length; k++) { rg.setStart(n, k); rg.setEnd(n, k + 1); var q = rg.getClientRects()[0]; if (!q) continue; var key = f.rot ? q.left : q.top; if (lastTop === null || Math.abs(key - lastTop) > 3) { parts.push([k, k + 1]); lastTop = key; } else parts[parts.length - 1][1] = k + 1; }
        }
        parts.forEach(function (p) {
          var e = p[1], b; rg.setStart(n, p[0]); rg.setEnd(n, e); b = rg.getBoundingClientRect();
          if (f.clip && !f.rot) { while (e > p[0] + 1 && b.right > f.clip.right + 0.5) { e--; rg.setEnd(n, e); b = rg.getBoundingClientRect(); } if (b.left >= f.clip.right - 1) return; }
          t = s.slice(p[0], e).replace(/[\u200b-\u200d\u2060\ufeff\u00ad]/g, ''); if (!t || !b.width) return;
          words.push({ x: b.left - ox, y: b.top - oy, w: b.width, h: b.height, t: t, f: f });
        });
      }
    }
    m.box.querySelectorAll('td,th,span').forEach(function (c) {
      if (c.tagName === 'SPAN' && !c.style.borderBottomStyle) return;
      var s = getComputedStyle(c), r = c.getBoundingClientRect(), x0 = r.left - ox, x1 = r.right - ox, y0 = r.top - oy, y1 = r.bottom - oy, hd = c.closest('thead') ? 1 : 0;
      if (s.borderTopStyle !== 'none' && parseFloat(s.borderTopWidth)) lines.push([x0, y0, x1, y0, hd]);
      if (s.borderBottomStyle !== 'none' && parseFloat(s.borderBottomWidth)) lines.push([x0, y1, x1, y1, hd, s.borderBottomStyle]);
      if (s.borderLeftStyle !== 'none' && parseFloat(s.borderLeftWidth)) lines.push([x0, y0, x0, y1, hd]);
      if (s.borderRightStyle !== 'none' && parseFloat(s.borderRightWidth)) lines.push([x1, y0, x1, y1, hd]);
    });
    m.box.querySelectorAll('img').forEach(function (g) { var r = g.getBoundingClientRect(); if (r.width > 2) { pics.push({ g: g, x: r.left - ox, y: r.top - oy, w: r.width, h: r.height }); units.push([r.top - oy, r.bottom - oy]); } });
    words.forEach(function (x) { if (!x.f.rot) units.push([x.y, x.y + x.h]); });
    // never one line of a paragraph alone at the foot or the head of a page
    m.box.querySelectorAll('p,div').forEach(function (p) { if (p.closest('table') || p.querySelector('p,div,table')) return; var r = p.getBoundingClientRect(); if (r.height > 34) { units.push([r.top - oy, r.top - oy + 36]); units.push([r.bottom - oy - 38, r.bottom - oy]); } });
    m.box.querySelectorAll('tr').forEach(function (tr) { var r = tr.getBoundingClientRect(); if (r.height < m.h * 0.45) units.push([r.top - oy, r.bottom - oy]); });
    m.box.querySelectorAll('.keep').forEach(function (k) { var nx = k.nextElementSibling, r = k.getBoundingClientRect(); if (nx) units.push([r.top - oy, Math.min(nx.getBoundingClientRect().top - oy + 20, r.bottom - oy + 60)]); });
    m.box.querySelectorAll('table').forEach(function (t) { var h = t.querySelector('thead'); if (!h) return; var a = h.getBoundingClientRect(), b = t.getBoundingClientRect(), rs = t.tBodies[0] ? t.tBodies[0].rows : [], r1 = null, top = a.top, q = t; for (var i = 0; i < Math.min(3, rs.length); i++) { r1 = rs[i]; if (!/^[\d\s().*]+$/.test(one(r1.textContent))) break; } while (q !== m.box && !q.previousElementSibling) q = q.parentElement; q = q === m.box ? null : q.previousElementSibling; if (q && !q.querySelector('table') && q.tagName !== 'TABLE' && one(q.textContent).length < 130) top = q.getBoundingClientRect().top; if (r1) { var r1b = r1.getBoundingClientRect().bottom; if (r1b - a.top < m.h * 0.7) units.push([(r1b - top < m.h * 0.8 ? top : a.top) - oy, r1b - oy]); } if (a.height < m.h * 0.4) heads.push([a.top - oy, a.bottom - oy, b.bottom - oy]); });
    return { words: words, lines: lines, pics: pics, units: units, heads: heads, end: o.height };
  }
  // page = pieces of the sheet: [from, to, where it starts on the page]
  function paginate(c, H) {
    var P = [], y = 0, guard = 0;
    while (y < c.end - 1 && guard++ < 200) {
      var pc = [], at = 0, hd = c.heads.filter(function (h) { return h[1] < y + 1 && h[2] > y + 4; })[0];
      if (P.length && hd) { pc.push([hd[0], hd[1], 0]); at = hd[1] - hd[0]; }
      var lim = y + H - at, to = Math.min(lim, c.end), moved = lim < c.end;
      while (moved) { moved = false; for (var i = 0; i < c.units.length; i++) { var u = c.units[i]; if (u[0] < to - 0.5 && u[1] > to + 0.5 && u[0] > y + 12) { to = u[0]; moved = true; } } }
      pc.push([y, to, at]); P.push(pc); y = to;
      // no page starts with blank space
      if (y < c.end) { var nx = Infinity; c.words.concat(c.pics).forEach(function (w) { if (w.y >= y - 1 && w.y < nx) nx = w.y; }); c.lines.forEach(function (l) { var t = Math.min(l[1], l[3]), b = Math.max(l[1], l[3]); if (b > y + 1) nx = Math.min(nx, Math.max(t, y)); }); if (nx === Infinity) break; if (nx > y + 6) y = nx - 1; }
    }
    return P;
  }
  function jpeg(src, w, h, draw) { var cv = D.createElement('canvas'), z = Math.min(4, 2400 / Math.max(w, h)); cv.width = Math.max(2, Math.ceil(w * z)); cv.height = Math.max(2, Math.ceil(h * z)); var x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.scale(z, z); draw(x); var u = cv.toDataURL('image/jpeg', 0.92); return { bin: atob(u.slice(u.indexOf(',') + 1)), w: cv.width, h: cv.height }; }
  function pdf(m, ttl) {
    var c = collect(m), A4 = FULL[m.dir], PW = A4[0] / 25.4 * 72, PH = A4[1] / 25.4 * 72, M = MARGIN / 25.4 * 72, S = 0.75, pages = paginate(c, m.h * USE), imgs = [], objs = [], num = function (v) { return (Math.round(v * 100) / 100).toString(); };
    var streams = pages.map(function (pc) {
      var o = ['0 g 0 G 0.6 w'], used = [];
      var place = function (p, x, y) { return [M + x * S, PH - M - (y - p[0] + p[2]) * S]; };
      var image = function (im, p, x, y, w, h, over) { var k = imgs.indexOf(im); if (k < 0) k = imgs.push(im) - 1; if (used.indexOf(k) < 0) used.push(k); var q = place(p, x, y + h); o.push((over ? 'q /M gs ' : 'q ') + num(w * S) + ' 0 0 ' + num(h * S) + ' ' + num(q[0]) + ' ' + num(q[1]) + ' cm /I' + k + ' Do Q'); };
      pc.forEach(function (p) {
        c.lines.forEach(function (l) {
          var y0 = Math.max(Math.min(l[1], l[3]), p[0]), y1 = Math.min(Math.max(l[1], l[3]), p[1]), flat = l[1] === l[3];
          if (flat ? (l[1] < p[0] - 1 || l[1] > p[1] + 1) : y1 - y0 < 0.5) return;
          if (flat) y0 = y1 = l[1]; var a = place(p, l[0], y0), b = place(p, l[2], y1);
          o.push((l[5] === 'dotted' ? '[1 2] 0 d ' : l[5] === 'dashed' ? '[3 2] 0 d ' : '') + num(a[0]) + ' ' + num(a[1]) + ' m ' + num(b[0]) + ' ' + num(b[1]) + ' l S' + (/d/.test(l[5] || '') && l[5] !== 'solid' ? ' [] 0 d' : ''));
        });
        c.words.forEach(function (w) {
          var mid = w.f.rot ? w.y + 1 : w.y + w.h / 2; if (mid < p[0] || mid >= p[1]) return;
          var e = enc(w.t, w.f.b), z = w.f.z * S, long = w.f.rot ? w.h : w.w;
          if (!e || !e.w) { // letters a standard PDF font does not hold (Hindi, the rupee sign) are drawn
            var up = w.h * 0.4, dn = w.h * 0.25, sd = 3; if (!w.pic) w.pic = jpeg(null, w.w + 2 * sd, w.h + up + dn, function (x) { x.fillStyle = '#000'; x.font = (w.f.i ? 'italic ' : '') + (w.f.b ? '700 ' : '400 ') + w.f.z + 'px ' + w.f.fam; x.textBaseline = 'alphabetic'; x.fillText(w.t, sd, up + w.h * 0.81, w.w); });
            image(w.pic, p, w.x - sd, w.y - up, w.w + 2 * sd, w.h + up + dn, 1); return;
          }
          var tz = Math.max(50, Math.min(150, long * S / (e.w * z) * 100)), F = '/F' + (1 + w.f.b + 2 * w.f.i), q, asc = 0.905 / 1.117;
          if (!w.f.rot) { q = place(p, w.x, w.y + w.h * asc); o.push('BT ' + F + ' ' + num(z) + ' Tf ' + num(tz) + ' Tz ' + num(q[0]) + ' ' + num(q[1]) + ' Td (' + e.s + ') Tj ET'); if (w.f.u) o.push(num(q[0]) + ' ' + num(q[1] - z * 0.11) + ' m ' + num(q[0] + w.w * S) + ' ' + num(q[1] - z * 0.11) + ' l S'); }
          else if (w.f.rot > 0) { q = place(p, w.x + w.w * (1 - asc), w.y); o.push('BT ' + F + ' ' + num(z) + ' Tf ' + num(tz) + ' Tz 0 -1 1 0 ' + num(q[0]) + ' ' + num(q[1]) + ' Tm (' + e.s + ') Tj ET'); }
          else { q = place(p, w.x + w.w * asc, w.y + w.h); o.push('BT ' + F + ' ' + num(z) + ' Tf ' + num(tz) + ' Tz 0 1 -1 0 ' + num(q[0]) + ' ' + num(q[1]) + ' Tm (' + e.s + ') Tj ET'); }
        });
        c.pics.forEach(function (g) {
          if (g.y + 2 < p[0] || g.y >= p[1] - 1) return;
          try { if (g.im === undefined) g.im = jpeg(null, g.w, g.h, function (x) { x.drawImage(g.g, 0, 0, g.w, g.h); }); } catch (e) { g.im = null; }
          if (g.im) image(g.im, p, g.x, g.y, g.w, g.h);
        });
      });
      return { s: o.join('\n'), used: used };
    });
    var fonts = ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique'], base = 3 + fonts.length, kids = [];
    objs[0] = '<< /Type /Catalog /Pages 2 0 R >>'; fonts.forEach(function (n, i) { objs[2 + i] = '<< /Type /Font /Subtype /Type1 /BaseFont /' + n + ' /Encoding /WinAnsiEncoding >>'; });
    imgs.forEach(function (im, i) { objs[base - 1 + i] = '<< /Type /XObject /Subtype /Image /Width ' + im.w + ' /Height ' + im.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + im.bin.length + ' >>\nstream\n' + im.bin + '\nendstream'; });
    streams.forEach(function (s) {
      var id = objs.length + 1; kids.push(id + ' 0 R');
      objs.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + num(PW) + ' ' + num(PH) + '] /Resources << /Font << ' + fonts.map(function (n, i) { return '/F' + (i + 1) + ' ' + (3 + i) + ' 0 R'; }).join(' ') + ' >> /ExtGState << /M << /Type /ExtGState /BM /Multiply >> >>' + (s.used.length ? ' /XObject << ' + s.used.map(function (k) { return '/I' + k + ' ' + (base + k) + ' 0 R'; }).join(' ') + ' >>' : '') + ' >> /Contents ' + (id + 1) + ' 0 R >>');
      objs.push('<< /Length ' + s.s.length + ' >>\nstream\n' + s.s + '\nendstream');
    });
    objs[1] = '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + kids.length + ' >>';
    var info = objs.push('<< /Title (' + ((enc(ttl.replace(/[^\x20-\x7e]/g, '-'), 0) || {}).s || 'Form') + ') /Producer (Postal Rulings) >>'), out = ['%PDF-1.4\n'], len = out[0].length, offs = [];
    objs.forEach(function (b, i) { offs.push(len); var t = (i + 1) + ' 0 obj\n' + b + '\nendobj\n'; out.push(t); len += t.length; });
    out.push('xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + offs.map(function (v) { return ('0000000000' + v).slice(-10) + ' 00000 n \n'; }).join('') + 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R /Info ' + info + ' 0 R >>\nstartxref\n' + len + '\n%%EOF');
    var all = out.join(''), by = new Uint8Array(all.length); for (var i = 0; i < all.length; i++) by[i] = all.charCodeAt(i) & 255;
    by.pages = pages.length; by.left = c.words.length; return by;
  }
  function inApp() { return /PostalRulingsApp/.test(navigator.userAgent || '') || !!(W.RLApp && typeof W.RLApp.savePdf === 'function'); }
  function fileName(f) { return (f.title.replace(/[\u2013\u2014]/g, '-').replace(/[^A-Za-z0-9._ ()-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90).replace(/[. -]+$/, '') || 'Form'); }
  function bytes(f) { var m = mount(f); return ready(m).then(function () { try { return pdf(m, f.title); } finally { m.host.remove(); } }); }
  function save(f, said) {
    return bytes(f).then(function (by) {
      var name = fileName(f) + '.pdf';
      if (inApp()) {
        try { var bin = ''; for (var i = 0; i < by.length; i += 8192) bin += String.fromCharCode.apply(null, by.subarray(i, i + 8192)); if (W.RLApp.savePdf(name, btoa(bin))) return note(said || 'PDF saved to your Downloads folder.'); } catch (e) {}
        return note('Could not save the PDF. Update the app from the menu (About \u203a Update) and try again.');
      }
      var blob = new Blob([by], { type: 'application/pdf' }), file = null;
      var down = function () { var a = D.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.rel = 'noopener'; D.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000); note('PDF saved: ' + name); };
      try { file = new File([blob], name, { type: 'application/pdf' }); } catch (e1) {}
      if (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '') && file && navigator.canShare && navigator.canShare({ files: [file] })) return navigator.share({ files: [file], title: f.title }).catch(function (e) { if (!e || e.name !== 'AbortError') down(); });
      down();
    }).catch(function () { note('Could not prepare this form. Please try again.'); });
  }
  var tip; function note(t) {
    if (tip) tip.remove(); tip = D.createElement('div'); tip.setAttribute('role', 'status'); tip.textContent = t;
    tip.style.cssText = 'position:fixed;left:50%;bottom:92px;transform:translateX(-50%);z-index:2147483000;max-width:88vw;background:#1c1a17;color:#fff;font:600 14px/1.4 system-ui,Arial,sans-serif;padding:11px 16px;border-radius:12px;box-shadow:0 6px 24px rgba(0,0,0,.3)';
    D.body.appendChild(tip); var me = tip; setTimeout(function () { me.remove(); }, 5000);
  }

  // ---------- the buttons ----------
  var ICO = { p: 'M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v7H6z', d: 'M12 3v12M7 10l5 5 5-5M4 21h16' };
  // the look's own main colour, where it reads well on white
  function ink(root) {
    var m, x; try { m = getComputedStyle(root).getPropertyValue('--rl-grad').match(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b|rgba?\([^)]*\)/gi) || []; } catch (e) { m = []; }
    var lum = function (v) { var p = D.createElement('span'); p.style.color = v; D.body.appendChild(p); var q = (getComputedStyle(p).color.match(/[\d.]+/g) || [0, 0, 0]).map(Number); p.remove(); return (q[0] * 0.3 + q[1] * 0.59 + q[2] * 0.11) / 255; };
    x = m.filter(function (v) { return lum(v) < 0.45; })[0]; return x || '#7a1010';
  }
  function btn(f, k, label, fill, col) {
    var b = D.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', label + ': ' + f.title + ' (A4)'); b.title = label + ' on A4: ' + f.title;
    b.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + ICO[k] + '"/></svg><span></span>'; b.lastChild.textContent = label;
    b.style.cssText = 'all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;gap:7px;min-height:38px;padding:7px 14px;border-radius:999px;font:700 13px/1 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;-webkit-text-fill-color:currentColor;' + (fill ? 'background:var(--rl-grad,#B30000);color:#fff;border:1.5px solid transparent' : 'background:#fff;color:' + col + ';border:1.5px solid ' + col);
    b.addEventListener('focus', function () { b.style.outline = '3px solid #FFCB05'; b.style.outlineOffset = '2px'; }); b.addEventListener('blur', function () { b.style.outline = ''; });
    b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); if (b.getAttribute('aria-busy')) return; b.setAttribute('aria-busy', '1'); b.style.opacity = '.6'; setTimeout(function () { Promise.resolve().then(function () { return k === 'p' ? print(f) : save(f); }).catch(function () { note('Could not prepare this form. Please try again.'); }).then(function () { b.removeAttribute('aria-busy'); b.style.opacity = ''; }); }, 30); });
    return b;
  }
  function editing(root) { return !!(root.closest('[contenteditable="true"],[data-doc-editor]') || root.querySelector('[contenteditable="true"]')); }
  function clear(root) { root.querySelectorAll('[data-rl-formbar]').forEach(function (n) { n.remove(); }); }
  function dress(root) {
    if (editing(root)) { clear(root); return; }
    var sig = root.childElementCount + ':' + root.textContent.length; if (root.__rlForms === sig && (!root.__rlN || root.querySelector('[data-rl-formbar]'))) return;
    clear(root); var F = find(root), col = F.length ? (root.closest('.post-body') ? 'var(--rl-chip-fg,' + ink(root) + ')' : ink(root)) : ''; root.__rlN = F.length;
    F.forEach(function (f) {
      var at = f.L[f.a].el, bar = D.createElement('div'); bar.setAttribute('data-rl-formbar', '1'); bar.setAttribute('contenteditable', 'false'); bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', f.title);
      bar.style.cssText = 'display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;margin:22px 0 8px;text-indent:0;user-select:none;-webkit-user-select:none';
      bar.appendChild(btn(f, 'p', 'Print', true, col)); bar.appendChild(btn(f, 'd', 'Save PDF', false, col)); at.parentNode.insertBefore(bar, at);
    });
    root.__rlForms = root.childElementCount + ':' + root.textContent.length;
  }
  function roots() {
    var a = Array.prototype.filter.call(D.querySelectorAll('[data-rl-doc],.post-body [data-rl-sec="document"]'), function (r) { return !r.closest('.sumbox,[data-rl-sec="summary"],[data-rl-sheet]') && !r.matches('.sumbox') && !(r.parentElement && r.parentElement.closest('[data-rl-doc]')); });
    if (!a.length) { var p = D.querySelector('.post-body'); if (p && !p.querySelector('[data-rl-sec]')) a = [p]; }
    return a;
  }
  // The Android app reloads the page when a finger pulls down at its top. While a post or its editor is open that would throw
  // the reader back to the start, so the page asks the app not to; the lists keep it.
  var pullT; function noPull() {
    pullT = 0; var H = D.documentElement, on = Array.prototype.some.call(D.querySelectorAll('[data-rl-doc],#rbody,#admEdit,[contenteditable="true"]'), function (e) { return e.getClientRects().length > 0; });
    if (on === H.hasAttribute('data-rl-nopull')) return;
    if (on) H.setAttribute('data-rl-nopull', 'post'); else H.removeAttribute('data-rl-nopull');
  }
  var timer; function soon() { if (!pullT) pullT = setTimeout(noPull, 150); clearTimeout(timer); timer = setTimeout(function () { roots().forEach(function (r) { try { dress(r); } catch (e) { if (W.console) console.warn('forms', e); } }); }, 250); }
  function start() {
    // tables written with "no border" on the header cells still get lines between them
    var ls = D.createElement('style'), no = ['border:0;', 'border: 0;', 'border: 0px;', 'border-width: 0px;'].map(function (x) { return '[style*="' + x + '"]'; }).join(','), at = ':is(.post-body,[data-rl-doc]) ', ln = ':1px solid var(--rl-th-bd,rgba(255,255,255,.6))!important}';
    ls.textContent = at + '[data-rl-tblwrap]{overflow-y:hidden!important}' + at + 'tr>th:is(' + no + '):not(:last-child){border-right' + ln + at + 'tr:has(+tr>th:nth-child(2))>th:is(' + no + ',[style*="border-width: 0px 0px 0px"]){border-bottom' + ln; D.head.appendChild(ls);
    if (D.querySelector('.post-body')) { var hs = D.createElement('style'); hs.textContent = '.post-body{--rl-th-bd:rgba(255,255,255,.6);--rl-th-ul:rgba(255,255,255,.6)}'; D.head.appendChild(hs); }
    soon();
    new MutationObserver(function (M) { for (var i = 0; i < M.length; i++) { var t = M[i].target; if (M[i].type === 'attributes') { roots().forEach(function (r) { if (editing(r)) clear(r); }); soon(); return; } if (t.nodeType === 1 && !t.closest('[data-rl-formbar],[data-rl-sheet]')) { soon(); return; } } }).observe(D.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['contenteditable'] });
  }
  W.RLForms = { find: find, sheet: sheet, mount: mount, bytes: bytes, print: print, save: save, dress: dress };
  if (D.body) start(); else D.addEventListener('DOMContentLoaded', start);
})(window, document);
