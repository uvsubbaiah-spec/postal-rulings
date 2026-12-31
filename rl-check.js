/* Postal Rulings: the check of spelling, fonts, tables and alignment, made when the administrator asks for it.
   One file for the Classic, Cozy, Fireside and Sapphire looks; loaded by rl-forms.js.
   A look uses:
     <div data-rl-check="1"></div>         the administrator's page: check all rulings or a department, see and correct what was found
     <div data-rl-check="<id>"></div>      on an open ruling, for the administrator: check this one
     RLCore / RLClassic .paper(html, text)  how this look shows a post (the check reads what readers see)
     RLCore / RLClassic .saved(id, {html, text}, correction)  after a correction was saved
   How it stays safe: a point is marked "certain" only when two signs agree. Before anything is saved the post is read
   from the server again, the change is made on that copy, the result is checked for lost words, numbers and table
   rows, and the check is run once more; if any of these fails, nothing is saved. Every save can be taken back. */
(function (W, D) {
  'use strict';
  if (W.RLCheck) return;
  var SRC = D.currentScript && D.currentScript.src, BASE = SRC ? SRC.replace(/rl-check\.js.*$/, '') : '';
  var one = function (s) { return String(s || '').replace(/[\u200b\u200c\u200d\u2060\ufeff\u00ad]/g, '').replace(/[\s\u00a0]+/g, ' ').trim(); };
  var own = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };

  // ══════════ Words ══════════
  // rl-words.json is made from all rulings: how many rulings use a word (u), real words (ok), names (nm), common
  // misreadings (no) and how often two words stand side by side (b).
  var M = null, getM = null, ENDS = /(?:'s|s'|es|s|ed|d|ing|ly|er|ers|ment|ness|able|al|ally|wise|like|less|ship|hood|ful)$/, HEADS = /^(?:un|re|non|sub|pre|co|inter|mis|over|under|dis|multi|semi|anti|self|post|super|intra|e)(?=[a-z]{4})/;
  function shape(w) { return w.replace(/rn|nr|ni|in/g, 'm').replace(/cl/g, 'd').replace(/vv/g, 'w').replace(/[il1jtfr|!]/g, 'i').replace(/[ceoas0]/g, 'o').replace(/[nuhb]/g, 'n').replace(/[gq9]/g, 'g').replace(/[vy]/g, 'v'); }
  function prep(m) {
    m.sh = new Map(); m.dl = new Map(); m.sl = new Map();
    Object.keys(m.ok).forEach(function (w) {
      var u = m.u[w] || 0; if (u < 12 || w.length < 3) return;
      var s = shape(w); if (!m.sh.has(s)) m.sh.set(s, []); m.sh.get(s).push(w);
      if (w.length > 4) cuts(w).forEach(function (d) { if (!m.dl.has(d)) m.dl.set(d, []); m.dl.get(d).push(w); });
    });
    return m;
  }
  function fold(w) { return w.replace(/rn|nr/g, 'm').replace(/cl/g, 'd').replace(/vv/g, 'w'); }
  // how many letters differ (stops counting beyond mx)
  function apart(a, b, mx) {
    var x = a.length, y = b.length; if (Math.abs(x - y) > mx) return mx + 1; var p = [], i, j; for (j = 0; j <= y; j++) p[j] = j;
    for (i = 1; i <= x; i++) { var q = [i], lo = i; for (j = 1; j <= y; j++) { q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (q[j] < lo) lo = q[j]; } if (lo > mx) return mx + 1; p = q; }
    return p[y];
  }
  function cuts(w) { var L = [w]; for (var i = 0; i < w.length; i++) L.push(w.slice(0, i) + w.slice(i + 1)); return L; }
  function near1(a, b) {   // one letter more, less or other, or two neighbours changed places
    if (a === b) return true; var i = 0, x = a.length, y = b.length; if (Math.abs(x - y) > 1) return false;
    while (i < x && i < y && a[i] === b[i]) i++;
    if (x === y) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
    return x > y ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  }
  function load() {
    return getM || (getM = fetch(BASE + 'rl-words.json').then(function (r) { if (!r.ok) throw new Error('The word list could not be fetched.'); return r.json(); }).then(function (m) { return (M = prep(m)); }).catch(function (x) { getM = null; throw x; }));
  }
  var mine = {};   // words the administrator said are right
  function known(k) {
    if (own(M.no, k)) return false;
    if (own(M.ok, k) || own(M.nm, k) || own(mine, k) || (own(M.u, k) && M.u[k] >= 12 && !slip(k))) return true;
    var s = k.replace(/['’]s?$/, ''); if (s !== k && known(s)) return true;
    var t = k.replace(ENDS, ''); if (t !== k && t.length > 3 && (own(M.ok, t) || own(M.ok, t + 'e') || (t.slice(-1) === t.slice(-2, -1) && own(M.ok, t.slice(0, -1))) || (/i$/.test(t) && own(M.ok, t.slice(0, -1) + 'y')))) return true;
    var h = k.replace(HEADS, ''); if (h !== k && own(M.ok, h)) return true;
    var z = /ise|isa|yse/.test(k) ? k.replace(/is(e|a)/, 'iz$1').replace(/yse/, 'yze') : k.replace(/iz(e|a)/, 'is$1').replace(/yze/, 'yse'); return z !== k && own(M.ok, z);
  }
  // used in many rulings, but one letter away from a word used forty times as often: "goverment"
  function slip(k) { if (k.length < 6) return false; if (M.sl.has(k)) return M.sl.get(k); var u = M.u[k], r = cuts(k).some(function (d) { return (own(M.ok, d) && (M.u[d] || 0) > 40 * u) || (M.dl.get(d) || []).some(function (c) { return (M.u[c] || 0) > 40 * u && near1(k, c) && c.length > 5; }); }); M.sl.set(k, r); return r; }
  function side(a, b) { return (a && b && M.b[a + ' ' + b]) || 0; }
  var PAIR = [['n', 'fi'], ['n', 'll'], ['n', 'rr'], ['h', 'fl'], ['h', 'fi']];
  function touch(k) { var o = {}; PAIR.forEach(function (q) { for (var i = k.indexOf(q[0]); i >= 0; i = k.indexOf(q[0], i + 1)) { var c = k.slice(0, i) + q[1] + k.slice(i + 1); if (own(M.ok, c)) o[c] = 1; } }); return Object.keys(o); }
  function guess(w, k, p, n) {
    var seen = {}, L = [], add = function (c, sh) { if (c === k || own(seen, c)) return; seen[c] = 1; var u = M.u[c] || 0, sup = side(p, c) + side(c, n); L.push({ w: c, u: u, sup: sup, sh: sh, v: Math.log(u + 1) + 1.6 * Math.log(1 + sup) + (sh ? 2 : 0) - (!sh && c[0] !== k[0] ? 2.5 : 0) }); };
    var kf = fold(k), mx = k.length < 5 ? 1 : k.length < 9 ? 2 : 3;
    (M.sh.get(shape(k)) || []).forEach(function (c) { if (Math.abs(c.length - k.length) < 3 && apart(kf, fold(c), mx) <= mx) add(c, true); });
    // two letters that touch in print are read as one: fi and ll as n, fl as h
touch(k).forEach(function (c) { if ((M.u[c] || 0) >= 20) add(c, true); });
    if (k.length === 4) edits(k).forEach(function (c) { if ((M.u[c] || 0) >= 40 && side(p, c) + side(c, n) > 3) add(c, false); });
    if (k.length > 4) cuts(k).forEach(function (d) { (M.dl.get(d) || []).forEach(function (c) { if (near1(k, c)) add(c, false); }); if (own(M.ok, d) && (M.u[d] || 0) >= 12 && near1(k, d)) add(d, false); });
    return L.sort(function (a, b) { return b.v - a.v; });
  }
  // every real word one letter away: with these the check asks itself "could it be another word?"
  function edits(k) {
    var o = {}, A = 'abcdefghijklmnopqrstuvwxyz', i, j, add = function (c) { if (c !== k && c.length > 2 && own(M.ok, c)) o[c] = 1; };
    for (i = 0; i <= k.length; i++) { var a = k.slice(0, i), b = k.slice(i); if (b) add(a + b.slice(1)); if (b.length > 1) add(a + b[1] + b[0] + b.slice(2)); for (j = 0; j < 26; j++) { add(a + A[j] + b); if (b) add(a + A[j] + b.slice(1)); } }
    return Object.keys(o);
  }
  // another word fits its neighbours where the chosen one does not, or as well
  function rival(k, best, p, n) {
    var L0 = side(p, best), R0 = side(best, n), tc = touch(k), nb = near1(k, best) || tc.indexOf(best) >= 0;
    return edits(k).concat(tc).some(function (c) { if (c === best) return false; var l = side(p, c), r = side(c, n), u = M.u[c] || 0; if (!l && !r) return !nb && u >= 40 && c.length > 4; return (l && !L0) || (r && !R0) || !nb || (l + r + 0.5) * 8 > L0 + R0; });
  }
  // a piece of a longer word that the scanner cut: "applic anle", "red.uced"
  function piece(t, at, w, p, n) {
    var k = w.toLowerCase(), b = t.slice(0, at), e = t.slice(at + w.length), join = function (j) { return j.length > 5 && (known(j) || (j.length > 6 && edits(j).some(function (c) { return (M.u[c] || 0) >= 12; }))); };
    if (/[A-Za-z][.,;:'’|\/]$/.test(b) || /^[.,;:'’|][A-Za-z]/.test(e)) return true;
    if (!p && !b.trim() && /^[a-z]/.test(w) && edits('ava' + k).length + (own(M.ok, 'ava' + k) ? 1 : 0)) return true;   // "ilable" at the start of a line
    if (p && (!known(p) || (p.length < 3 && !own(M.ok, p)) || (/^[b-hj-z]$/.test(p)) || (!LITTLE.test(p) && join(p + k)))) return true;
    return !!(n && ((n.length < 3 && !own(M.ok, n)) || /^[b-z]$/.test(n) || (!LITTLE.test(n) && join(k + n))));
  }
  function like(w, c) { return w === w.toUpperCase() && w.length > 1 ? c.toUpperCase() : /^[A-Z]/.test(w) ? c.charAt(0).toUpperCase() + c.slice(1) : c; }

  // ══════════ Reading the page ══════════
  var BLK = /^(?:P|DIV|H[1-6]|LI|TD|TH|BLOCKQUOTE|PRE|SECTION|ARTICLE|CENTER|DT|DD|UL|OL|TABLE|TBODY|THEAD|TFOOT|TR|HR|FIGURE|CAPTION|HEADER|FOOTER)$/;
  function skipEl(n) { return /^(?:SCRIPT|STYLE|TEMPLATE|BUTTON|SVG|svg)$/.test(n.nodeName) || (n.hasAttribute && (n.hasAttribute('data-rl-jump') || n.hidden || n.hasAttribute('data-rl-jumpnav') || n.hasAttribute('data-rl-formbar'))); }
  // The lines of a post: [{ el: the block, t: its words, i: which line of the block, of: how many, nodes }], a line break starts a new line
  function lines(root) {
    var L = [], cur = null;
    function end() { if (cur) { cur.t = one(cur.raw); L.push(cur); } cur = null; }
    function walk(n, blk, tb) {
      for (var c = n.firstChild; c; c = c.nextSibling) {
        if (c.nodeType === 3) { if (!cur) cur = { el: blk, raw: '', nodes: [], tb: tb, img: 0 }; cur.raw += c.nodeValue; cur.nodes.push(c); continue; }
        if (c.nodeType !== 1 || skipEl(c)) continue;
        if (c.nodeName === 'BR') { if (!cur) cur = { el: blk, raw: '', nodes: [], tb: tb, img: 0 }; cur.br = c; end(); continue; }
        if (c.nodeName === 'IMG') { if (!cur) cur = { el: blk, raw: '', nodes: [], tb: tb, img: 0 }; cur.img++; continue; }
        if (BLK.test(c.nodeName) || (c.style && c.style.display === 'block')) { end(); var a = L.length; walk(c, c, c.nodeName === 'TABLE' ? c : tb); end(); if (L.length === a && /^(?:P|DIV|H\d|LI)$/.test(c.nodeName) && !c.querySelector('img,table,hr') && !tb) L.push({ el: c, raw: '', t: '', nodes: [], tb: tb, img: 0, empty: 1 }); continue; }
        walk(c, blk, tb);
      }
    }
    walk(root, root, null); end();
    var by = new Map(); L.forEach(function (x) { if (!by.has(x.el)) by.set(x.el, []); by.get(x.el).push(x); });
    by.forEach(function (a) { while (a.length > 1 && !a[a.length - 1].t && !a[a.length - 1].img) { a[a.length - 1].drop = 1; a.pop(); } a.forEach(function (x, i) { x.i = i; x.of = a.length; }); });
    return L.filter(function (x) { return !x.drop && (x.t || x.img || x.br || x.empty) && (x.t || x.img || /^(?:P|DIV|H\d|LI)$/.test(x.el.nodeName)); });
  }
  // Which cell stands where: a table as rows of cells, merged cells counted in
  function grid(tb) {
    var R = Array.prototype.filter.call(tb.rows, function (r) { return r.closest('table') === tb; }), G = [], hold = [], w = 0;
    R.forEach(function (tr, y) {
      var row = [], x = 0; hold = hold.map(function (h) { return h; });
      Array.prototype.forEach.call(tr.cells, function (c) {
        while (hold[x] > 0) { row[x] = 'up'; hold[x]--; x++; }
        var cs = Math.min(60, c.colSpan || 1), rs = c.rowSpan || 1; if (rs > R.length - y) rs = R.length - y;
        for (var k = 0; k < cs; k++) { row[x] = k ? 'left' : c; hold[x] = rs - 1; x++; }
      });
      while (hold[x] > 0 || hold.slice(x).some(function (q) { return q > 0; })) { if (hold[x] > 0) { row[x] = 'up'; hold[x]--; } x++; }
      row.tr = tr; G.push(row); w = Math.max(w, row.length);
    });
    G.w = w; return G;
  }

  // ══════════ The four checks ══════════
  // A finding: { k: spell|font|table|align, c: its sort, t: what is wrong, x: where, sure: certain, fix: {f, …}, n: how often }
  var MAXF = 30;
  function cutAt(s, n) { s = one(s); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; }
  function around(t, at, len) { var a = Math.max(0, at - 34), b = Math.min(t.length, at + len + 34); if (a) a = t.indexOf(' ', a) + 1; if (b < t.length) { var q = t.lastIndexOf(' ', b); if (q > at + len) b = q; } return [(a ? '…' : '') + t.slice(a, at), t.slice(at, at + len), t.slice(at + len, b) + (b < t.length ? '…' : '')]; }

  // the offices themselves often write these so; offered, never changed by itself
  var KEEP = {}; 'seperate seperately exemple preceeding occured occurence recieve recieved recieving calender privilage allowence independant pursuence accomodation recommandation reffered refered benificiary beneficary committe commitee personel cadar labor maintenence discrepency discrepencies guidence employes attache acknowledgement judgement'.split(' ').forEach(function (w) { KEEP[w] = 1; });
  var LITTLE = /^(?:the|of|to|in|an|a|is|be|by|on|or|at|as|it|if|no|so|do|he|we)$/;
  function fits(l, r, s, n) { return l > 0 && r > 0 || (n > 4 && l + r > 0 && (l > 0 || !s.p) && (r > 0 || !s.n)); }
  function spelling(L, F) {
    var all = 0, bad = 0, U = {}, W2 = [];
    L.forEach(function (ln, li) {
      if (!ln.t) return; var t = ln.t, re = /[A-Za-z][A-Za-z'’]*/g, m, T = [], cap = (t.match(/[A-Z]/g) || []).length > (t.match(/[a-z]/g) || []).length;
      while ((m = re.exec(t))) {
        var c0 = t.lastIndexOf(' ', m.index) + 1, c1 = t.indexOf(' ', m.index), ch = t.slice(c0, c1 < 0 ? t.length : c1);
        T.push({ w: m[0].replace(/['’]+$/, ''), at: m.index, ch: ch });
      }
      T.forEach(function (o) { o.k = o.w.toLowerCase().replace(/’/g, "'"); });
      T.forEach(function (o, i) {
        var w = o.w, k = o.k; if (w.length < 3) return;
        if (/@|www|https?:|\.(?:com|gov|org|nic|net|pdf|co|in|aspx?|html?)\b|[\\_=<>]|\d/i.test(o.ch) || /[^\x00-\x7f’“”‘–—…•₹]/.test(o.ch)) return;
        if (w === w.toUpperCase() && (!cap || w.length < 6)) return;
        if (/[a-z][A-Z]/.test(w)) return;                                   // eOffice, McCamish
        all++; if (known(k)) return; bad++;
        if (!own(U, k)) U[k] = { w: w, k: k, n: 0, S: [] }; var u = U[k]; u.n++;
        var gp = i ? t.slice(T[i - 1].at + T[i - 1].w.length, o.at) : '|', gn = i + 1 < T.length ? t.slice(o.at + w.length, T[i + 1].at) : '|';
        if (u.S.length < 4) u.S.push({ ln: ln, li: li, at: o.at, w: w, hy: /[-–]\s*$/.test(t.slice(0, o.at)) || /^\s*[-–]/.test(t.slice(o.at + w.length)), p: /^\s+$/.test(gp) ? T[i - 1].k : '', n: /^\s+$/.test(gn) ? T[i + 1].k : '', nw: /^\s+$/.test(gn) ? T[i + 1].w : '', t: t, up: /^[A-Z]/.test(w) && !cap, first: !ln.tb && (!i || (/[.;!?]\s*$/.test(t.slice(0, o.at)) && T[i - 1].w.length > 3)) });
      });
      // a word printed twice
      var dd = /\b(the|of|to|in|and|for|is|be|by|with|from|on|or|shall|will|which|at|this|are|as|has|have|been|not|may|should)\s+\1\b/g, d;
      while ((d = dd.exec(t))) W2.push({ ln: ln, at: d.index, len: d[0].length, w: d[1] });
      // letters in a date or a year
      var yy = /\b(?:[0-3]?[0-9lIO][.\/-][01lIO]?[0-9lIO][.\/-](?:19|2[0O])?[0-9lIO]{2}|(?:19[0-9O]|2[0O][0-9O])[0-9O])\b/g, y;
      while ((y = yy.exec(t))) {
        if (!/[lIO]/.test(y[0]) || !/\d/.test(y[0]) || /[A-Za-z]$/.test(t.slice(0, y.index)) || /^[A-Za-z]/.test(t.slice(y.index + y[0].length))) continue;
        var to = y[0].replace(/O/g, '0').replace(/[lI]/g, '1'), q = to.split(/[.\/-]/), good = q.length === 3 ? +q[0] > 0 && +q[0] < 32 && +q[1] > 0 && +q[1] < 13 && (q[2].length === 2 || (+q[2] > 1939 && +q[2] < 2036)) : +to > 1939 && +to < 2036;
        var had = good && F.filter(function (f) { return f.c === 'digit' && f.fix.from === y[0]; })[0]; if (had) had.n++; else if (good) F.push({ k: 'spell', c: 'digit', w: y[0], t: 'A letter stands in place of a number', x: around(t, y.index, y[0].length), to: to, sure: (y[0].match(/\d/g) || []).length * 2 >= y[0].replace(/\W/g, '').length, fix: { f: 'word', from: y[0], to: to }, n: 1 });
      }
    });
    var rate = all ? bad / all : 0, poor = all >= 40 && rate > 0.12;
    if (poor) F.forEach(function (f) { f.sure = false; });
    if (poor) F.push({ k: 'spell', c: 'poor', t: Math.round(rate * 100) + '% of the words cannot be read: the scan itself is too poor. It needs a clearer copy or typing by hand.', sev: 3, n: bad });
    var odd = [];
    Object.keys(U).forEach(function (k) {
      var u = U[k], best = null, sure = false, s0 = u.S[0], other = M.u[k] || 0;
      if (u.S.every(function (s) { return s.up && !s.first; }) && !poor) {        // a name, unless it is plainly a common word misread
        var g1 = guess(s0.w, k, s0.p, s0.n)[0]; if (!g1 || !g1.sh || g1.u < 100 || g1.sup < 4 || other > 2) { odd.push(u); return; }
      }
      u.S.forEach(function (s) { guess(s.w, k, s.p, s.n).slice(0, 3).forEach(function (g, i, A) { if (!best || g.v > best.v) best = { w: g.w, v: g.v, u: g.u, sh: g.sh, sup: g.sup, gap: i + 1 < A.length ? g.v - A[i + 1].v : 9, s: s }; }); });
      // two words run together
      var sp = null; for (var a = 2; a <= k.length - 2; a++) { var A1 = k.slice(0, a), B1 = k.slice(a), b = side(A1, B1); if (b >= 8 && own(M.ok, A1) && own(M.ok, B1) && (M.u[A1] || 0) >= 40 && (M.u[B1] || 0) >= 40 && (!sp || b > sp.b)) sp = { a: a, b: b }; }
      // one word broken in two
      var jn = null; if (s0.n && !/^[A-Z]/.test(s0.nw)) { var J = k + s0.n; if (own(M.ok, J) && (M.u[J] || 0) >= 25 && (!own(M.ok, s0.n) || s0.n.length < 5)) jn = J; }
      var f = { k: 'spell', c: 'word', w: s0.w, s: s0.s, x: around(s0.ln.t, s0.at, s0.w.length), n: u.n, t: 'Not a known word' };
      if (jn) { f.to = like(s0.w, jn); f.fix = { f: 'word', from: s0.w + ' ' + s0.nw, to: f.to, sp: 1 }; f.t = 'A word broken in two'; f.x = around(s0.ln.t, s0.at, s0.ln.t.slice(s0.at).search(/\s/) + 1 + s0.nw.length); f.sure = !own(M.ok, s0.n) && k.length > 2 && !poor && !s0.hy && !(s0.p && !known(s0.p)); }
      else if (sp && (!best || !best.sh || best.sup < 3)) { f.to = k.slice(0, sp.a) === k.slice(sp.a) ? s0.w.slice(0, sp.a) : s0.w.slice(0, sp.a) + ' ' + s0.w.slice(sp.a); f.fix = { f: 'word', from: s0.w, to: f.to }; f.t = 'Two words run together'; f.sure = sp.b >= 25 && other < 3 && !poor && !s0.up && !s0.hy && !(k.slice(0, sp.a) === 'the' && LITTLE.test(k.slice(sp.a))) && !piece(s0.t, s0.at, s0.w, s0.p, s0.n) && (k.length > 6 || fits(side(s0.p, k.slice(0, sp.a)), side(k.slice(sp.a), s0.n), s0, k.length)); }
      else if (best) {
        f.to = like(s0.w, best.w); f.fix = { f: 'word', from: s0.w, to: f.to };
        sure = best.sh && k.length >= 4 && best.sup >= (k.length < 6 ? 12 : 4) && best.gap > 1.5 && best.u >= 40 && other <= 2 && !poor && !(s0.up && !s0.first) && !s0.hy && !own(KEEP, k);
        if (sure) sure = !u.S.some(function (s) { return piece(s.t, s.at, s.w, s.p, s.n) || rival(k, best.w, s.p, s.n); });
        f.sure = sure; f.t = best.sh ? 'Looks like a scanner\'s misreading' : 'Looks like a typing slip';
        if (!best.sh && best.sup < 1 && best.u < 60) { delete f.fix; delete f.to; f.t = 'Not a known word'; }
      }
      if (poor && !f.sure) return;
      if (!f.fix || (!f.sure && s0.up && !s0.first && !(best && best.sh && best.sup > 3))) { odd.push(u); return; }
      F.push(f);
    });
    if (odd.length && !poor) F.push({ k: 'spell', c: 'odd', t: odd.length + (odd.length > 1 ? ' words' : ' word') + ' not in the word list (often names)', x: [odd.slice(0, 40).map(function (u) { return u.w; }).join(', ') + (odd.length > 40 ? ' …' : ''), '', ''], W: odd.map(function (u) { return u.k; }).slice(0, 200), n: odd.length, low: true });
    W2.slice(0, 8).forEach(function (d) { F.push({ k: 'spell', c: 'twice', t: 'The same word twice', x: around(d.ln.t, d.at, d.len), to: d.ln.t.substr(d.at, d.w.length), fix: { f: 'word', from: d.ln.t.substr(d.at, d.len), to: d.ln.t.substr(d.at, d.w.length) }, n: 1 }); });
    return { all: all, bad: bad, rate: rate, poor: poor };
  }

  // Signs of the Wingdings and Symbol fonts, which show as empty boxes on most devices
  var SIGNS = { '\uf0b7': '•', '\uf0a7': '▪', '\uf0d8': '➢', '\uf076': '❖', '\uf0fc': '✓', '\uf0fb': '✗', '\uf06e': '■', '\uf071': '❑', '\uf0a8': '◻', '\uf06f': '□', '\uf0e0': '→', '\uf0e8': '➔', '\uf0de': '➤', '\uf0f0': '⇨', '\uf02d': '−', '\uf03d': '=', '\uf02b': '+', '\uf0b4': '×', '\uf0b1': '±', '\uf0b3': '≥', '\uf0a3': '≤', '\uf0b0': '°', '\uf0ae': '→', '\uf0be': '—', '\uf0bd': '|', '\uf0a0': ' ', '\uf020': ' ', '\uf028': '(', '\uf029': ')', '\uf02e': '.', '\uf02c': ',', '\uf0da': '▸' };
  var OLDHI = /Hkkjr|ljdkj|foHkkx|ea=ky;|dk;kZy;|funs'kky;|Hkou|fnukad|egkfuns'kd|vf\/kdkjh|deZpkjh/;
  function fonts(L, root, F, exact) {
    var pua = {}, puaN = 0, fam = {}, siz = {}, tot = 0, hi = null, fffd = 0, st = new Map(), dim = [];
    var cs = function (el) { var s = st.get(el); if (!s) { var c = getComputedStyle(el); s = { f: one(c.fontFamily.split(',')[0]).replace(/["']/g, ''), z: parseFloat(c.fontSize), a: c.textAlign, b: +c.fontWeight >= 600, col: c.color, u: /underline/.test(c.textDecorationLine), ind: parseFloat(c.textIndent) || 0, pl: parseFloat(c.paddingLeft) + parseFloat(c.marginLeft) }; st.set(el, s); } return s; };
    L.forEach(function (ln) {
      ln.sz = 0; ln.bold = 0; ln.n = 0; ln.f = {};
      ln.nodes.forEach(function (n) { var len = one(n.nodeValue).length; if (!len) return; var s = cs(n.parentElement); ln.n += len; ln.sz += s.z * len; if (s.b) ln.bold += len; ln.f[s.f] = (ln.f[s.f] || 0) + len;
        var p = n.nodeValue.match(/[\ue000-\uf8ff]/g); if (p) p.forEach(function (c) { pua[c] = pua[c] || { n: 0, ln: ln }; pua[c].n++; puaN++; });
        if (/\ufffd/.test(n.nodeValue)) fffd += n.nodeValue.split('\ufffd').length - 1; });
      if (ln.n) ln.sz /= ln.n; ln.al = cs(ln.el).a; ln.st = cs(ln.el);
      if (!ln.tb && ln.n) { Object.keys(ln.f).forEach(function (k) { fam[k] = (fam[k] || 0) + ln.f[k]; }); var z = Math.round(ln.sz * 2) / 2; siz[z] = (siz[z] || 0) + ln.n; tot += ln.n; }
      if (!hi && OLDHI.test(ln.t)) hi = ln;
    });
    var kn = {}, un = [], kk = 0; Object.keys(pua).forEach(function (c) { if (own(SIGNS, c)) { kn[c] = SIGNS[c]; kk += pua[c].n; } else un.push(c); });
    if (kk) { var c1 = Object.keys(kn)[0], l1 = pua[c1].ln; F.push({ k: 'font', c: 'sign', t: 'Bullets and signs of an old Windows font: they show as empty boxes', x: [cutAt(l1.t, 90).replace(/[\ue000-\uf8ff]/g, '□'), '', ''], to: Object.keys(kn).map(function (c) { return kn[c]; }).filter(function (v, i, a) { return v.trim() && a.indexOf(v) === i; }).join(' '), sure: true, fix: { f: 'signs' }, n: kk }); }
    if (un.length) { var l2 = pua[un[0]].ln; F.push({ k: 'font', c: 'sign2', t: 'Signs that no font on the reader\'s device has: they show as empty boxes', x: [cutAt(l2.t, 90).replace(/[\ue000-\uf8ff]/g, '□'), '', ''], fix: { f: 'dropsigns', s: un.join('') }, n: puaN - kk }); }
    if (fffd) F.push({ k: 'font', c: 'lost', t: 'Letters lost when the file was read (shown as �)', x: (function () { var l = L.filter(function (x) { return x.t.indexOf('\ufffd') >= 0; })[0]; return l ? around(l.t, l.t.indexOf('\ufffd'), 1) : ['', '', '']; })(), n: fffd });
    if (hi) F.push({ k: 'font', c: 'oldhindi', t: 'Hindi typed in an old font (Kruti Dev): readers see it as English letters', x: [cutAt(hi.t, 90), '', ''], n: L.filter(function (x) { return OLDHI.test(x.t); }).length, sev: 2 });
    var top = function (o) { return Object.keys(o).sort(function (a, b) { return o[b] - o[a]; })[0]; }, mf = top(fam), mz = +top(siz) || 16;
    root.__mz = mz;
    if (!exact && tot > 200) {
      var odd = L.filter(function (l) { return !l.tb && l.n > 2 && (l.f[mf] || 0) < l.n * 0.2 && /[A-Za-z]/.test(l.t); }), on = odd.reduce(function (a, l) { return a + l.n; }, 0);
      if (odd.length && fam[mf] > tot * 0.55 && on < tot * 0.45) F.push({ k: 'font', c: 'family', t: 'Written in another font (' + top(odd[0].f) + ') than the rest of the post (' + mf + ')', x: [cutAt(odd[0].t, 90), '', ''], fix: { f: 'family', L: odd.slice(0, 60).map(ref) }, n: odd.length });
      var big = L.filter(function (l, i) { return !l.tb && l.n > 38 && (l.sz > mz * 1.45 || l.sz < mz * 0.72) && !(l.sz > mz && l.sz < mz * 2.1 && l.n < 90 && (/center/.test(l.al) || i < 14)) && !/^H[1-6]$/.test(l.el.nodeName) && siz[mz] > tot * 0.4; });
      if (big.length) F.push({ k: 'font', c: 'size', t: 'Letters much ' + (big[0].sz > mz ? 'larger' : 'smaller') + ' than the rest of the post (' + Math.round(big[0].sz / mz * 100) + '%)', x: [cutAt(big[0].t, 90), '', ''], fix: { f: 'size', L: big.slice(0, 60).map(ref), z: mz }, n: big.length });
    }
    var tiny = L.filter(function (l) { return l.n > 12 && l.sz < 9.5; }); if (tiny.length) F.push({ k: 'font', c: 'tiny', t: 'Letters too small to read on a phone', x: [cutAt(tiny[0].t, 90), '', ''], n: tiny.length, fix: { f: 'size', L: tiny.slice(0, 80).map(ref), z: tiny[0].tb ? 12 : mz } });
    var body = L.filter(function (l) { return !l.tb && l.n > 110; }), bb = body.filter(function (l) { return l.bold > l.n * 0.9; });
    if (!exact && body.length >= 4 && bb.length >= 3 && bb.length > body.length * 0.15 && bb.length < body.length * 0.6 && 0) F.push({ k: 'font', c: 'bold', t: 'Whole paragraphs in bold', x: [cutAt(bb[0].t, 90), '', ''], n: bb.length });
    // white on white, black on black
    if (W.RLRead && W.RLRead.ground) { var seen = new Set(); L.forEach(function (l) { l.nodes.forEach(function (n) { var e = n.parentElement; if (seen.has(e) || !one(n.nodeValue)) return; seen.add(e); var g = W.RLRead.ground(e), c = /rgba?\(([^)]+)\)/.exec(cs(e).col); if (g === null || g === undefined || !c) return; var p = c[1].split(/[\s,\/]+/).map(parseFloat), v = function (q) { q /= 255; return q <= 0.03928 ? q / 12.92 : Math.pow((q + 0.055) / 1.055, 2.4); }, y = 0.2126 * v(p[0]) + 0.7152 * v(p[1]) + 0.0722 * v(p[2]), r = (Math.max(y, g) + 0.05) / (Math.min(y, g) + 0.05); if (r < 2.2) dim.push(l); }); }); if (dim.length) F.push({ k: 'font', c: 'dim', t: 'Letters hardly stand out from their background', x: [cutAt(dim[0].t, 90), '', ''], n: dim.length }); }
    return { mf: mf, mz: mz };
  }
  function ref(l) { return { t: l.t.slice(0, 160), n: l.nth, e: l.t.slice(-60), b: l.t.replace(/\s+/g, '').length }; }

  function tables(L, root, F, exact) {
    var T = Array.prototype.filter.call(root.querySelectorAll('table'), function (t) { return !t.querySelector('table'); }), noLine = [], noLine2 = [], uneven = [], boxed = [], blankC = [], gaps = [], parts = [], ragged = 0;
    T.forEach(function (tb, ti) {
      var G = grid(tb), h = G.length, w = G.w; if (!h) return;
      var cells = []; G.forEach(function (r) { r.forEach(function (c) { if (c && c.nodeType) cells.push(c); }); });
      var full = cells.filter(function (c) { return one(c.textContent) || c.querySelector('img'); }), name = cutAt(full.slice(0, 5).map(function (c) { return one(c.textContent); }).join(' | '), 90);
      var R = { t: tb, i: ti, G: G, name: name, full: full.length }; tb.__r = R;
      if (h >= 2 && w >= 2 && full.length >= 4) {
        var bare = full.filter(function (c) { var s = getComputedStyle(c); return !['Top', 'Right', 'Bottom', 'Left'].some(function (e) { return parseFloat(s['border' + e + 'Width']) && !/none|hidden/.test(s['border' + e + 'Style']); }); });
        if (bare.length > full.length * 0.5) (h >= 3 && full.length >= cells.length * 0.6 && one(tb.textContent).length < full.length * 90 ? noLine : noLine2).push(R);
      }
      var short = G.filter(function (r) { var n = 0; for (var i = 0; i < w; i++) if (r[i]) n++; return n < w; });
      if (w >= 2 && h >= 2 && short.length) { R.short = short.length; uneven.push(R); }
      if (w === 1 && h <= 2 && one(tb.textContent).length > 400 && !/background|border-radius/.test(tb.getAttribute('style') || '')) boxed.push(R);
      if (h >= 3 && w >= 2) for (var x = 0; x < w; x++) { var e = true; for (var y = 0; y < h && e; y++) { var c = G[y][x]; if (c === 'left' || (c && c.nodeType && (c.colSpan > 1 || one(c.textContent) || c.querySelector('img')))) e = false; } if (e) { R.col = x; blankC.push(R); break; } }
      // the serial numbers of the first column must run on: 1, 2, 3 …
      if (h >= 5 && w >= 2) { var N = [], ok = true; G.forEach(function (r) { var c = r[0]; if (!c || !c.nodeType) return; var m = /^\(?(\d{1,4})[.)]?$/.exec(one(c.textContent)); if (m) N.push(+m[1]); }); if (N.length >= 5 && N[0] === 1) { var miss = []; for (var q = 1; q < N.length; q++) { if (N[q] === N[q - 1] + 2) miss.push(N[q] - 1); else if (N[q] !== N[q - 1] + 1) ok = false; } if (ok && miss.length && miss.length <= 3) { R.miss = miss; gaps.push(R); } } }
      // a table cut in two by a page end: the next one stands right after it with as many columns
      if (ti) { var p = T[ti - 1], P = p.__r; if (P && P.G.w === w && w >= 3 && h >= 1 && nothingBetween(p, tb)) { var last = lastNo(P.G), first = firstNo(G); var on = last && first && first === last + 1; if (on || (sameHead(P.G, G) && !(first === 1 && last))) { R.prev = P; R.on = on; parts.push(R); } } }
    });
    var tr = function (R) { return { i: R.i, x: one(R.t.textContent).slice(0, 80) }; };
    if (noLine.length) F.push({ k: 'table', c: 'lines', t: noLine.length > 1 ? noLine.length + ' tables without grid lines' : 'A table without grid lines', x: [noLine[0].name, '', ''], sure: true, fix: { f: 'gridlines', T: noLine.map(tr) }, n: noLine.length });
    if (noLine2.length) F.push({ k: 'table', c: 'lines2', t: 'A table without grid lines (it may be only a layout)', x: [noLine2[0].name, '', ''], fix: { f: 'gridlines', T: noLine2.map(tr) }, n: noLine2.length });
    parts.slice(0, 6).forEach(function (R, i) { F.push({ k: 'table', c: 'split', t: 'One table cut in two at a page end', x: [R.name, '', ''], sure: !!R.on, fix: { f: 'join', T: [tr(R.prev), tr(R)] }, n: i === 5 ? parts.length - 5 : 1 }); });
    uneven.slice(0, 6).forEach(function (R) { F.push({ k: 'table', c: 'uneven', t: R.short + (R.short > 1 ? ' rows have' : ' row has') + ' fewer cells than the table has columns', x: [R.name, '', ''], fix: { f: 'even', T: [tr(R)] }, n: R.short }); });
    blankC.slice(0, 4).forEach(function (R) { F.push({ k: 'table', c: 'blankcol', t: 'An empty column', x: [R.name, '', ''], fix: { f: 'dropcol', T: [tr(R)], col: R.col }, n: 1 }); });
    gaps.slice(0, 4).forEach(function (R) { F.push({ k: 'table', c: 'serial', t: 'Serial number ' + R.miss.join(', ') + ' is missing: a row may be lost', x: [R.name, '', ''], n: R.miss.length, sev: 2 }); });
    if (boxed.length) F.push({ k: 'table', c: 'boxed', t: 'Ordinary text stands in a table box', x: [boxed[0].name, '', ''], fix: { f: 'unbox', T: boxed.map(tr) }, n: boxed.length });
    // a table that lost its lines: many short lines of figures one under the other
    var run = [], best = null; L.concat([{ t: '', tb: 1 }]).forEach(function (l) { var fig = !l.tb && l.t && l.t.length < 60 && ((l.t.match(/(?:^|\s)[\d,]+(?:\.\d+)?(?:\/-)?(?=\s|$)/g) || []).length >= 3 || (/^[\d,.\/\-\s₹%]+$/.test(l.t) && /\d{3}|\d\.\d\d/.test(l.t))); if (fig) run.push(l); else { if (run.length >= 6 && (!best || run.length > best.length)) best = run; run = []; } });
    if (best) F.push({ k: 'table', c: 'flat', t: 'Rows of figures without a table: a table may have lost its columns', x: [best.slice(0, 3).map(function (l) { return l.t; }).join(' / ').slice(0, 90), '', ''], n: best.length, sev: 2 });
    return T.length;
  }
  function nothingBetween(a, b) { var r = document.createRange(); r.setStartAfter(a); r.setEndBefore(b); var f = r.cloneContents(); return !one(f.textContent) && !(f.querySelector && f.querySelector('img,hr')); }
  function numOf(c) { var m = c && c.nodeType ? /^\(?(\d{1,4})[.)]?$/.exec(one(c.textContent)) : null; return m ? +m[1] : 0; }
  function lastNo(G) { for (var y = G.length - 1; y >= 0; y--) { var n = numOf(G[y][0]); if (n) return n; } return 0; }
  function firstNo(G) { for (var y = 0; y < Math.min(3, G.length); y++) { var n = numOf(G[y][0]); if (n) return n; } return 0; }
  function rowText(r) { return r.map(function (c) { return c && c.nodeType ? one(c.textContent).toLowerCase() : ''; }).join('|'); }
  function sameHead(A, B) { var a = rowText(A[0]), b = rowText(B[0]); return a === b && a.replace(/[|\s\d]/g, '').length > 6; }

  var HEAD = /^(?:government\s+of\s+india|bharat\s+sarkar|भारत\s*सरकार|ministry\s+of\s+[a-z ,&()\/-]+|(?:o\/o|office\s+of)\s+the\s+[a-z ,&()\/-]+|department\s+of\s+(?:posts?|telecommunications?|personnel|expenditure|pension)[a-z ,&()\/-]*|संचार\s+मंत्रालय|डाक\s+विभाग|\([a-z .&-]+(?:section|division|branch|cell|wing)\))\W*$/i;
  var TITLE = /^(?:office\s+memorandum|memorandum|circular|notification|corrigendum|order|office\s+order|resolution)\W*$/i;
  var DATEL = /^(?:(?:new\s+)?delhi[\s,\-–:.]*)?(?:the\s+)?(?:dated?\s*[:\-–.]*\s*)?(?:the\s+)?\d{1,2}(?:st|nd|rd|th)?[\s.,\/\-]+(?:\d{1,2}|jan\w*|feb\w*|mar\w*|apr\w*|may|june?|july?|aug\w*|sep\w*|oct\w*|nov\w*|dec\w*)[\s.,\/\-]+(?:19|20)\d\d[^A-Za-z0-9\u0900-\u097f]*$/i;
  var PLACE = /^(?:dak\s+bhawan?|north\s+block|sansad\s+marg|sanchar\s+bhawan|nirvachan\s+sadan|lok\s+nayak\s+bhawan|nirman\s+bhawan)[\s,\-–a-z]*(?:\d{6}|new\s+delhi[\s\-–\d]*)\W*$/i;
  var TOL = /^(?:to|copy\s+(?:to|for|forwarded)|copy\s+by\s+mail\s+to|प्रति|सेवा\s+में)\b[\s,:.\-–]*/i;
  var MARKS = /^(?:page\s*[|:]?\s*\d{1,4}\s*(?:of|\/)\s*\d{1,4}|\d{1,4}\s*\|\s*page|generated\s+from\s+e-?office\b.*|(?:file\s+no\.?.{3,60})?\(?computer\s+no\.?\s*\d+\)?|scanned\s+(?:by|with)\s+\w+.*|p\.?\s?t\.?\s?o\.?|contd\.*\s*(?:on\s+page)?\s*\d*[.\-–\/]*)$/i;
  function alignment(L, F, exact, W0) {
    var clean = !W0.poor && W0.rate < 0.05;
    var head = [], date = [], date2 = [], mid2 = [], toR = [], mid = [], cut = [], cut2 = [], bul = [], gap = 0, gapE = [], mk = [], seenBody = 0, upto = 0;
    var P = L.filter(function (l) { return !l.tb; });
    P.forEach(function (l, i) {
      var nx = P[i + 1], pv = P[i - 1];
      if (l.empty || (!l.t && !l.img)) { if (pv && pv.t && nx && (nx.empty || (!nx.t && !nx.img))) { gap++; } if (nx && (nx.empty || (!nx.t && !nx.img))) gapE.push(i); return; }
      if (!l.t) return;
      if (MARKS.test(l.t)) { mk.push(l); return; }
      var ce = l.al === 'center' || l.al === '-webkit-center', ri = l.al === 'right' || l.al === 'end' || l.al === '-webkit-right';
      if (!seenBody && upto < 16) { upto++;
        if (/^(?:subject|sub\s*[:.\-]|sir|madam|to\b|ref)/i.test(l.t) || l.t.length > 150) seenBody = 1;
        else if (HEAD.test(l.t) || TITLE.test(l.t)) { if (!ce && !exact) { l.want = 'center'; head.push(l); } }
        else if ((DATEL.test(l.t) || PLACE.test(l.t)) && !ri && !exact && l.t.length < 80 && !/^(?:3[2-9]|[4-9]\d)\b/.test(l.t)) { l.want = 'right'; (/dat|dt|delhi|bhaw|block|marg/i.test(l.t) ? date : date2).push(l); }
      }
      if (/^(?:to|copy\s+(?:to|for|forwarded\s+to))\W*$/i.test(l.t) && (ce || ri) && !exact) { l.want = 'left'; toR.push(l); }
      if (l.t.length > 190 && (ce || ri) && !exact && !/^(?:sub|subject|विषय)\b/i.test(l.t)) { l.want = 'justify'; (ri || l.t.length > 300 ? mid : mid2).push(l); }
      if (/^[•▪➢❖■❑▸◻□→➔➤]\s/.test(l.t) && l.t.length > 70 && l.el.nodeName !== 'LI' && l.of === 1 && !(l.st.pl > 6) && !(l.st.ind < 0)) bul.push(l);
      // one sentence standing in two paragraphs
      if (nx && nx.t && nx.el !== l.el && l.t.length > 60 && /[a-z,]$/.test(l.t) && /^[a-z]{2,}/.test(nx.t) && !/^(?:etc|viz)\b|^[ivx]+[.):]/.test(nx.t) && !W0.poor && joins(l.t, nx.t) && !ce && !ri && nx.el.nodeName === l.el.nodeName && l.el.nodeName === 'P' && nx.el.previousElementSibling === l.el && l.of === 1 && nx.of === 1) { var a1 = /([a-z']+),?$/.exec(l.t)[1], b1 = /^[a-z']+/.exec(nx.t)[0]; (clean && nx.t.length > 24 && side(a1, b1) >= 6 ? cut : cut2).push([l, nx]); }
    });
    var A = function (c, list, t, sure) { if (list.length) F.push({ k: 'align', c: c, t: t, x: [cutAt(list[0].t, 90), '', ''], sure: sure, fix: { f: 'align', L: list.slice(0, 40).map(function (l) { var r = ref(l); r.a = l.want; return r; }) }, n: list.length }); };
    A('head', head, 'The heading of the letter is not in the centre', true);
    A('date', date, 'The date or office address is not at the right', true);
    A('date2', date2, 'A date stands alone and not at the right', false);
    A('to', toR, '“To” or “Copy to” is not at the left', true);
    A('mid', mid, 'A whole paragraph is ' + (mid[0] && /center/.test(mid[0].al) ? 'centred' : 'set to the right'), true);
    A('mid2', mid2, 'A long paragraph is centred', false);
    if (gap) F.push({ k: 'align', c: 'gap', t: 'Several blank lines one after the other', x: ['', '', ''], sure: true, fix: { f: 'gaps' }, n: gap });
    if (bul.length) F.push({ k: 'align', c: 'bullet', t: 'Bulleted lines are not set in from the margin', x: [cutAt(bul[0].t, 90), '', ''], sure: true, fix: { f: 'bullets', L: bul.slice(0, 80).map(ref) }, n: bul.length });
    [cut, cut2].forEach(function (cut, z) { if (cut.length) F.push({ k: 'align', c: z ? 'cut2' : 'cut', t: 'One sentence is broken into two paragraphs', x: ['…' + cut[0][0].t.slice(-46), ' ¶ ', cutAt(cut[0][1].t, 46)], fix: { f: 'joinp', L: cut.slice(0, 40).map(function (c) { return [ref(c[0]), ref(c[1])]; }) }, sure: !z, n: cut.length }); });
    if (mk.length) F.push({ k: 'align', c: 'marks', t: 'Page number or footer text left in the post', x: [cutAt(mk[0].t, 90), '', ''], fix: { f: 'dropline', L: mk.slice(0, 80).map(ref) }, sure: false, n: mk.length });
  }

  function joins(a, b) { var x = /([a-z']+),?$/.exec(a), y = /^[a-z']+/.exec(b); return !!x && !!y && known(x[1]) && known(y[0]); }

  // ---------- one post ----------
  var stage = null;
  function room() { if (stage && stage.isConnected) return stage; stage = D.createElement('div'); stage.setAttribute('aria-hidden', 'true'); stage.setAttribute('data-rl-jumpnav', 'x'); stage.style.cssText = 'position:absolute;left:-20000px;top:0;width:760px;visibility:hidden;contain:layout style;pointer-events:none'; D.body.appendChild(stage); return stage; }
  function nth(L) { var c = {}; L.forEach(function (l) { var k = l.t.slice(0, 160); l.nth = own(c, k) ? ++c[k] : (c[k] = 0); }); return L; }
  // rec = { html, text }: what is stored. Gives the findings on the post as readers see it.
  function check(rec, opt) {
    var F = [], R = room(), box = D.createElement('div'), html = String(rec.html || '').replace(/(<img\b[^>]*?\bsrc\s*=\s*)(["'])data:image\/[^"']*\2/gi, '$1$2data:image/gif;base64,R0lGODlhAQABAAAAACw=$2');
    var exact = /data-rl-exact|data-rl-scan/.test(html);
    box.innerHTML = API.paper(html, rec.text || ''); R.textContent = ''; R.appendChild(box);
    try {
      box.querySelectorAll('div').forEach(function (d) { if (d.childNodes.length === 1 && /^Links in this document$/.test(one(d.textContent)) && d.parentElement) d.parentElement.remove(); });
      try { if (W.RLRead && W.RLRead.light) W.RLRead.light(box); } catch (e) {}
      var L = nth(lines(box)), inf = {};
      inf.w = spelling(L, F); fonts(L, box, F, exact); inf.t = tables(L, box, F, exact); alignment(L, F, exact, inf.w);
      F.lines = L.length; F.words = inf.w.all; F.tables = inf.t; if (opt && opt.keep) F.L = L;
    } finally { if (!(opt && opt.keep)) R.textContent = ''; }
    return F;
  }

  // ══════════ Corrections ══════════
  // A correction is made on the stored copy. Whatever is taken out or put in is written down (rec), and afterwards every
  // letter, number, picture, link, row and cell of the post must be exactly what was there before, less and plus that record.
  function open(html) { var r = new DOMParser().parseFromString('<!DOCTYPE html><html><body></body></html>', 'text/html').body; r.innerHTML = html; return r; }
  function texts(root) { var w = root.ownerDocument.createTreeWalker(root, 4, null), a = [], n; while ((n = w.nextNode())) if (!/^(?:SCRIPT|STYLE|TEMPLATE)$/.test(n.parentNode.nodeName)) a.push(n); return a; }
  var bare = function (s) { return String(s || '').replace(/[\s\u00a0\u200b-\u200d\u2060\ufeff\u00ad]+/g, ''); };
  function tally(root) {
    var c = {}, all = ''; texts(root).forEach(function (n) { all += n.nodeValue + ' '; }); Array.prototype.forEach.call(bare(all), function (x) { c[x] = (c[x] || 0) + 1; });
    var q = function (s) { return root.querySelectorAll(s).length; };
    return { c: c, img: q('img'), a: q('a[href]'), tr: q('tr'), td: q('td,th'), tb: q('table'), num: (all.match(/\d+/g) || []).join(' ') };
  }
  function same(b, a, rec) {
    var c = {}; Object.keys(b.c).forEach(function (k) { c[k] = b.c[k]; });
    Array.prototype.forEach.call(bare(rec.out), function (x) { c[x] = (c[x] || 0) - 1; }); Array.prototype.forEach.call(bare(rec.add), function (x) { c[x] = (c[x] || 0) + 1; });
    var K = {}; Object.keys(c).concat(Object.keys(a.c)).forEach(function (k) { K[k] = 1; });
    if (!Object.keys(K).every(function (k) { return (c[k] || 0) === (a.c[k] || 0); })) return 'letters would be lost';
    if (b.img !== a.img) return 'a picture would be lost'; if (b.a !== a.a) return 'a link would be lost';
    if (b.tr - rec.tr !== a.tr || b.td - rec.td !== a.td || b.tb - rec.tb !== a.tb) return 'table rows would be lost';
    if (!rec.num && b.num !== a.num) return 'the numbers would change'; return '';
  }
  function swap(nodes, from, to, rec) {
    var re = new RegExp(from.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&').replace(/ /g, '[\\s\\u00a0]+'), 'g'), n = 0;
    nodes.forEach(function (t) { var v = t.nodeValue; t.nodeValue = v.replace(re, function (m, at) { if (/[A-Za-z0-9]/.test(v[at - 1] || '') || /[A-Za-z0-9]/.test(v[at + m.length] || '')) return m; n++; rec.out += m; rec.add += to; return to; }); });
    return n;
  }
  function at(L, r) { var c = L.filter(function (l) { return !l.gone && l.t && l.t.slice(0, 160) === r.t; }); return c.filter(function (l) { return l.nth === r.n; })[0] || (c.length === 1 ? c[0] : null); }
  // The app joins the wrapped lines of a post when it shows it, so one shown paragraph can be several stored ones: all of them
  function run(L, r) {
    var a = at(L, r); if (a) return [a]; var want = bare(r.t), found = [];
    for (var i = 0; i < L.length; i++) {
      if (L[i].tb || !L[i].t || want.indexOf(bare(L[i].t).slice(0, want.length)) !== 0) continue;
      var got = '', R = []; for (var j = i; j < L.length && !L[j].tb && got.length < want.length; j++) { if (!L[j].t) continue; got += bare(L[j].t); R.push(L[j]); if (want.indexOf(got.slice(0, want.length)) !== 0) { R = []; break; } }
      if (R.length && got.length >= want.length) { var len = got.length, full = r.b || 0; for (; j < L.length && !L[j].tb && full && len < full && L[j].t; j++) { len += bare(L[j].t).length; R.push(L[j]); } if (!full || Math.abs(len - full) < 4) found.push(R); }
    }
    return found.length === 1 ? found[0] : found[r.n] || [];
  }
  function seam(L, p) {   // where the first paragraph ends and the second begins
    var e = bare(p[0].e), b = bare(p[1].t), H = [];
    for (var i = 0; i + 1 < L.length; i++) { var x = bare(L[i].t), y = bare(L[i + 1].t); if (x.length < 8 || y.length < 8 || L[i].tb || L[i + 1].tb) continue; var m = Math.min(x.length, e.length), k = Math.min(y.length, b.length); if (x.slice(-m) === e.slice(-m) && y.slice(0, k) === b.slice(0, k)) H.push([L[i], L[i + 1]]); }
    return H.length === 1 ? H[0] : null;
  }
  function tbs(root) { return Array.prototype.filter.call(root.querySelectorAll('table'), function (t) { return !t.querySelector('table'); }); }
  function tbAt(root, r) { var T = tbs(root), c = []; T.forEach(function (t, i) { if (bare(t.textContent).slice(0, 60) === bare(r.x).slice(0, 60) || one(t.textContent).slice(0, 80) === r.x) c.push([Math.abs(i - r.i), t]); }); c.sort(function (a, b) { return a[0] - b[0]; }); return c.length ? c[0][1] : null; }
  // the lines of one block, set apart: each its own block
  function alone(el) {
    if (el.querySelector('p,div,table,ul,ol,li,h1,h2,h3,h4,h5,h6,blockquote') || !/^(?:P|DIV|H[1-6])$/.test(el.nodeName) || !el.parentNode || el === el.ownerDocument.body) return false;
    var B = el.querySelectorAll('br'), i, made = [];
    for (i = B.length - 1; i >= 0; i--) { var r = el.ownerDocument.createRange(); r.setStartAfter(B[i]); r.setEnd(el, el.childNodes.length); var n = el.cloneNode(false); n.removeAttribute('id'); n.appendChild(r.extractContents()); B[i].remove(); el.parentNode.insertBefore(n, el.nextSibling); made.unshift(n); }
    made = made.filter(function (n) { if (bare(n.textContent) || n.querySelector('img')) return true; n.remove(); return false; });
    [el].concat(made).forEach(function (n, k, A) { if (k) n.style.marginTop = '0'; if (k < A.length - 1) n.style.marginBottom = '0'; }); return true;
  }
  function plain(l, prop, tag) { var n = 0; l.nodes.forEach(function (t) { for (var e = t.parentElement; e; e = e.parentElement) { if (e.style && e.style[prop]) { e.style[prop] = ''; if (!e.getAttribute('style')) e.removeAttribute('style'); n++; } if (e.nodeName === 'FONT' && e.hasAttribute(tag)) { e.removeAttribute(tag); n++; } if (e === l.el || !e.parentElement) break; } }); return n; }
  function set(el, a) { el.style.setProperty('text-align', a); el.setAttribute('data-rl-ua', '1'); if (a === 'center' || a === 'right') { el.style.textIndent = '0'; el.style.paddingLeft = '0'; el.style.marginLeft = '0'; } }
  var DO = {
    word: function (S, f) { var n = swap(texts(S.r), f.from, f.to, S.rec); if (/\d/.test(f.from)) S.rec.num = 1; return n; },
    signs: function (S) { var n = 0; texts(S.r).forEach(function (t) { if (!/[\ue000-\uf8ff]/.test(t.nodeValue)) return; t.nodeValue = t.nodeValue.replace(/[\ue000-\uf8ff]/g, function (c) { if (!own(SIGNS, c)) return c; n++; S.rec.out += c; S.rec.add += SIGNS[c]; return SIGNS[c]; }); for (var e = t.parentElement; e && !BLK.test(e.nodeName); e = e.parentElement) { if (/wingdings|webdings|symbol/i.test(e.style.fontFamily)) e.style.fontFamily = ''; if (/wingdings|webdings|symbol/i.test(e.getAttribute('face') || '')) e.removeAttribute('face'); } }); return n; },
    dropsigns: function (S, f) { var n = 0; texts(S.r).forEach(function (t) { t.nodeValue = t.nodeValue.replace(/[\ue000-\uf8ff]/g, function (c) { if (f.s.indexOf(c) < 0) return c; n++; S.rec.out += c; return ''; }); }); return n; },
    family: function (S, f) { var n = 0; f.L.forEach(function (r) { var l = at(S.L(), r); if (l) n += plain(l, 'fontFamily', 'face'); }); return n; },
    size: function (S, f) { var n = 0; f.L.forEach(function (r) { var l = at(S.L(), r); if (l) n += plain(l, 'fontSize', 'size'); }); return n; },
    align: function (S, f) { var n = 0; f.L.forEach(function (r) { var A = run(S.L(), r); if (A.some(function (l) { return l.of > 1; })) { A.forEach(function (l) { if (l.of > 1) alone(l.el); }); S.fresh(); A = run(S.L(), r); } if (!A.length || A.some(function (l) { return l.of > 1 || l.el === S.r || l.tb; })) return; A.forEach(function (l) { set(l.el, r.a); }); n++; }); return n; },
    bullets: function (S, f) { var n = 0; f.L.forEach(function (r) { var A = run(S.L(), r); if (!A.length || A.some(function (l) { return l.of > 1 || l.el === S.r || l.tb; })) return; A.forEach(function (l, i) { l.el.style.paddingLeft = '1.5em'; l.el.style.textIndent = i ? '0' : '-1.1em'; }); n++; }); return n; },
    gaps: function (S) { var n = 0, was = false; S.L().forEach(function (l) { var e = !l.tb && !l.t && !l.img; if (e && was) { if (l.el !== S.r && !bare(l.el.textContent) && !l.el.querySelector('img,table,hr')) { l.el.remove(); n++; } else if (l.br) { l.br.remove(); n++; } } was = e; }); S.fresh(); return n; },
    joinp: function (S, f) { var n = 0; f.L.forEach(function (p) { var q = seam(S.L(), p), a = q && q[0], b = q && q[1]; if (!a || !b || a.of > 1 || b.of > 1 || b.el.previousElementSibling !== a.el || a.el.nodeName !== b.el.nodeName) return; a.el.appendChild(a.el.ownerDocument.createTextNode(' ')); while (b.el.firstChild) a.el.appendChild(b.el.firstChild); b.el.remove(); S.fresh(); n++; }); return n; },
    dropline: function (S, f) { var n = 0; f.L.forEach(function (r) { var l = at(S.L(), r); if (!l || l.img) return; S.rec.out += l.raw; S.rec.num = 1; if (l.of === 1 && l.el !== S.r && !l.el.querySelector('img,table')) l.el.remove(); else { l.nodes.forEach(function (t) { t.nodeValue = ''; }); if (l.br) l.br.remove(); } l.gone = 1; S.fresh(); n++; }); return n; },
    gridlines: function (S, f) { var n = 0; f.T.forEach(function (r) { var t = tbAt(S.r, r); if (!t) return; t.style.borderCollapse = 'collapse'; var H = t.querySelectorAll('th'), A = t.querySelectorAll('td,th');
      // every row was taken for a heading: only the first one is
      if (H.length > A.length * 0.5) Array.prototype.forEach.call(t.rows, function (tr, y) { if (y) Array.prototype.forEach.call(tr.querySelectorAll('th'), function (h) { var d = t.ownerDocument.createElement('td'); Array.prototype.forEach.call(h.attributes, function (q) { d.setAttribute(q.name, q.value); }); ['background', 'background-color', 'color', '-webkit-text-fill-color', 'font-weight'].forEach(function (p) { d.style.removeProperty(p); }); while (h.firstChild) d.appendChild(h.firstChild); h.parentNode.replaceChild(d, h); }); });
      Array.prototype.forEach.call(t.querySelectorAll('td,th'), function (c) { c.style.setProperty('border', '1px solid #777', 'important'); if (!c.style.padding) c.style.padding = '5px 8px'; }); n++; }); return n; },
    join: function (S, f) { var a = tbAt(S.r, f.T[0]), T = tbs(S.r), b = a && T[T.indexOf(a) + 1]; if (!b || bare(b.textContent).slice(0, 60) !== bare(f.T[1].x).slice(0, 60)) return 0; S.rec.num = 1;
      var A = grid(a), B = grid(b), body = A[A.length - 1].tr.parentNode; if (A.w !== B.w) return 0;
      B.forEach(function (r, i) { if (!i && sameHead(A, B)) { S.rec.out += r.tr.textContent; S.rec.num = 1; S.rec.tr++; S.rec.td += r.tr.cells.length; return; }
        // the first line of the second part may be the end of the last row, dressed as a heading: it goes back into that row
        var up = A[A.length - 1], C = [].slice.call(r.tr.cells), got = C.filter(function (c) { return one(c.textContent); }), whole = C.length === A.w && up.tr.cells.length === A.w && C.concat([].slice.call(up.tr.cells)).every(function (c) { return c.colSpan === 1 && c.rowSpan === 1; });
        if (!i && whole && !r.tr.querySelector('img,table') && got.length && got.length * 2 <= A.w && !one(C[0].textContent) && one(up.tr.cells[0].textContent) && got.every(function (c) { return one(up.tr.cells[C.indexOf(c)].textContent); })) {
          got.forEach(function (c) { var d = up.tr.cells[C.indexOf(c)]; d.appendChild(d.ownerDocument.createTextNode(' ')); while (c.firstChild) d.appendChild(c.firstChild); }); S.rec.tr++; S.rec.td += C.length; return; }
        C.forEach(function (c) { if (c.nodeName !== 'TH') return; var d = c.ownerDocument.createElement('td'); [].forEach.call(c.attributes, function (q) { if (q.name !== 'scope') d.setAttribute(q.name, q.name === 'style' ? q.value.replace(/(?:^|;)\s*(?:background(?:-color|-image)?|color|text-transform)\s*:[^;]*/gi, '') : q.value); }); while (c.firstChild) d.appendChild(c.firstChild); r.tr.replaceChild(d, c); });
        body.appendChild(r.tr); });
      var w = b.parentElement; b.remove(); S.rec.tb++; if (w && w !== S.r && w.hasAttribute('data-rl-tblwrap') && !one(w.textContent) && !w.children.length) w.remove(); return 1; },
    even: function (S, f) { var t = tbAt(S.r, f.T[0]), n = 0; if (!t) return 0; var G = grid(t); G.forEach(function (r) { var k = 0, i, c, last = r.tr.cells[r.tr.cells.length - 1]; for (i = 0; i < G.w; i++) if (r[i]) k++; for (; k < G.w; k++) { c = t.ownerDocument.createElement('td'); if (last && last.getAttribute('style')) c.setAttribute('style', last.getAttribute('style')); r.tr.appendChild(c); S.rec.td--; n++; } }); return n; },
    dropcol: function (S, f) { var t = tbAt(S.r, f.T[0]), n = 0; if (!t) return 0; var G = grid(t); if (G.some(function (r) { var c = r[f.col]; return c === 'left' || (c && c.nodeType && (c.colSpan > 1 || one(c.textContent) || c.querySelector('img'))); })) return 0; G.forEach(function (r) { var c = r[f.col]; if (c && c.nodeType) { c.remove(); S.rec.td++; n++; } }); var C = t.querySelectorAll('col'); if (C.length === G.w) C[f.col].remove(); return n; },
    unbox: function (S, f) { var n = 0; f.T.forEach(function (r) { var t = tbAt(S.r, r); if (!t || t.rows.length > 2 || t.caption) return; var c = t.querySelectorAll('td,th'), d = t.ownerDocument.createElement('div'); Array.prototype.forEach.call(c, function (x) { var p = t.ownerDocument.createElement('div'); while (x.firstChild) p.appendChild(x.firstChild); d.appendChild(p); }); S.rec.tb++; S.rec.tr += t.rows.length; S.rec.td += c.length; t.parentNode.replaceChild(d, t); n++; }); return n; }
  };
  var TEXTONLY = { word: 1, signs: 1, dropsigns: 1 };
  function key(f) { return f.k + '.' + f.c + '|' + (f.w || '') + '|' + (f.fix && f.fix.T ? f.fix.T.map(function (t) { return t.x; }).join('/') : (f.x || []).join('')).slice(0, 170); }
  function count(F) { var c = {}; F.forEach(function (f) { if (f.low) return; var k = f.k + '.' + f.c.replace(/2$/, ''); c[k] = (c[k] || 0) + f.n; }); return c; }
  // Makes the chosen corrections on a copy. Gives { html, text, did: [findings], no: [[finding, why]] }
  function mend(rec0, pick) {
    var cur = { html: String(rec0.html || ''), text: String(rec0.text || '') }, F = check(cur), did = [], no = [], want = {};
    pick.forEach(function (f) { want[key(f)] = f; });
    var todo = F.filter(function (f) { return f.fix && own(want, key(f)); }), here = {}; todo.forEach(function (f) { here[key(f)] = 1; });
    pick.forEach(function (f) { if (!own(here, key(f))) no.push([f, 'it is no longer in the post']); });
    function make(c, list) {
      var out = { html: c.html, text: c.text }, N = 0;
      if (c.html) {
        var S = { r: open(c.html), rec: null, _L: null }; S.L = function () { return S._L || (S._L = nth(lines(S.r))); }; S.fresh = function () { S._L = null; };
        for (var i = 0; i < list.length; i++) { S.rec = { out: '', add: '', tr: 0, td: 0, tb: 0 }; var b = tally(S.r), n = 0; n = DO[list[i].fix.f](S, list[i].fix); S.fresh(); if (!n) return { bad: 'the place was not found in the stored text' }; var w = same(b, tally(S.r), S.rec); if (w) return { bad: w }; N += n; }
        out.html = S.r.innerHTML;
      } else if (!list.every(function (f) { return TEXTONLY[f.fix.f]; })) return { bad: 'the post is stored without a layout' };
      if (c.text) { var T = open(''); T.textContent = c.text; list.forEach(function (f) { if (TEXTONLY[f.fix.f]) N += DO[f.fix.f]({ r: T, rec: { out: '', add: '' } }, f.fix); }); out.text = T.textContent; if (!c.html && out.text === c.text) return { bad: 'the place was not found in the stored text' }; }
      // the post, looked at once more as readers see it
      var G = check(out), a = count(F), z = count(G), sg = list.some(function (f) { return f.fix.f === 'signs'; }), worse = Object.keys(z).filter(function (k) { return z[k] > (a[k] || 0) && !(sg && k === 'align.bullet') && k !== 'spell.word'; })[0], left = {}; G.forEach(function (f) { left[key(f)] = 1; });
      if (worse) return { bad: 'something else in the post would go wrong' };
      if (list.some(function (f) { return own(left, key(f)) && z[f.k + '.' + f.c.replace(/2$/, '')] >= a[f.k + '.' + f.c.replace(/2$/, '')]; })) return { bad: 'it did not help' };
      if (G.words < F.words * 0.97 - 6 * list.length) return { bad: 'words would be lost' };
      out.F = G; return out;
    }
    if (!todo.length) return { html: cur.html, text: cur.text, did: did, no: no, F: F };
    var o = make(cur, todo);
    if (!o.bad) return { html: o.html, text: o.text, did: todo, no: no, F: o.F };
    if (todo.length === 1) return { html: cur.html, text: cur.text, did: did, no: no.concat([[todo[0], o.bad]]), F: F };
    todo.forEach(function (f) { var p = make(cur, [f]); if (p.bad) no.push([f, p.bad]); else { cur = { html: p.html, text: p.text }; F = p.F; did.push(f); } });
    // a table cut into many parts: once two are joined, the next part follows on the joined one
    var sp = function (f) { return f.c === 'split'; };
    if (did.some(sp) && no.some(function (x) { return sp(x[0]); })) {
      for (var g = 0; g < 40; g++) { var nx = F.filter(function (f) { return sp(f) && f.sure; })[0], q = nx && make(cur, [nx]); if (!q || q.bad) break; cur = { html: q.html, text: q.text }; F = q.F; }
      if (!F.some(function (f) { return sp(f) && f.sure; })) no = no.filter(function (x) { if (!sp(x[0])) return true; did.push(x[0]); return false; });
    }
    return { html: cur.html, text: cur.text, did: did, no: no, F: F };
  }

  // ══════════ The server and this device ══════════
  var EP = null, e = function (s) { return String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  function endpoint() { if (!EP) EP = fetch(BASE + 'config.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (c) { if (!c.endpoint) throw new Error('No server is set.'); return c.endpoint; }).catch(function (x) { EP = null; throw x; }); return EP; }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function get(q, n) { return endpoint().then(function (u) { return fetch(u + (u.indexOf('?') >= 0 ? '&' : '?') + q + '&_=' + Date.now()); }).then(function (r) { return r.json(); }).catch(function (x) { if ((n || 0) >= 2) throw new Error('The server did not answer. Check the connection.'); return wait(2500).then(function () { return get(q, (n || 0) + 1); }); }); }
  function post(o, n) { return endpoint().then(function (u) { return fetch(u, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(o) }); }).then(function (r) { return r.json(); }).then(function (d) { if (d && !d.ok && /busy/i.test(d.error || '') && (n || 0) < 3) return wait(3000).then(function () { return post(o, (n || 0) + 1); }); return d || { ok: false }; }); }
  function pin() { try { return W.RLClassic ? W.RLClassic.pin() || '' : localStorage.getItem('rl_admin_pin') || localStorage.getItem('rulings_pin') || ''; } catch (x) { return ''; } }
  var DBP = null;
  function db() { if (!DBP) DBP = new Promise(function (ok, no) { var q = indexedDB.open('rl_check', 1); q.onupgradeneeded = function () { q.result.createObjectStore('found'); q.result.createObjectStore('undo'); }; q.onsuccess = function () { ok(q.result); }; q.onerror = function () { no(q.error); }; }); return DBP; }
  function dbDo(st, mode, fn) { return db().then(function (d) { return new Promise(function (ok, no) { var t = d.transaction(st, mode), q = fn(t.objectStore(st)); t.oncomplete = function () { ok(q && q.result); }; t.onerror = function () { no(t.error); }; }); }).catch(function () { return null; }); }
  var hash = function (id) { var x = 5381; for (var i = 0; i < id.length; i++) x = ((x * 33) ^ id.charCodeAt(i)) >>> 0; return x % 40; };   // the server's bundle that holds a post

  function app() {
    var A = W.RLClassic, C = W.RLCore; if (!A && !C) return null;
    return { all: function () { return A ? A.items() : C.state.items || []; }, one: function (id) { return this.all().filter(function (x) { return x.id === id; })[0]; },
      info: function (x) { var v = A ? A.info(x) : C.view(x); return A ? { t: v.title, om: v.om, cat: v.cat, blog: v.blog } : { t: v.title, om: v.omNo, cat: v.depts[0] || x.category, blog: v.blogUrl }; },
      open: function (id) { if (A) A.open(id); else location.hash = '#read/' + encodeURIComponent(id); }, saved: function (id, res, ov) { var s = (A || C).saved; if (s) s(id, res, ov); } };
  }
  // The post as the server holds it now: the correction if there is one, else the text read from the file
  function stored(id, via) {
    var ov = via === 'doc' ? null : get('ov=' + encodeURIComponent(id)), tx = via === 'ov' ? null : get('text=' + encodeURIComponent(id)); if (tx) tx.catch(function () {});   // both are asked for at once
    return Promise.resolve(ov).then(function (d) {
      var o = (d && d.override) || {}; if (bare(String(o.html || '').replace(/<[^>]+>/g, '')) || bare(o.text)) return { via: 'ov', html: o.html || '', text: o.text || '', ov: o };
      return Promise.resolve(tx || get('text=' + encodeURIComponent(id))).then(function (t) { if (!t || t.ok === false || t.pending || !(t.html || t.text)) throw new Error('The text of this ruling is not ready on the server.'); return { via: 'doc', html: t.html || '', text: t.text || '', ov: o }; });
    });
  }
  function write(id, cur, res) {
    if (cur.via === 'ov' || !res.html) { var out = {}; Object.keys(cur.ov).forEach(function (k) { out[k] = cur.ov[k]; }); out.html = res.html; out.text = res.text; out.baseAt = cur.ov.editedAt || ''; out.editedAt = new Date().toISOString(); delete out._lean; return post({ action: 'saveOverride', pin: pin(), id: id, override: out }); }
    return post({ action: 'putDoc', pin: pin(), id: id, html: res.html, text: res.text });
  }
  function told(r) { if (r && r.ok) return r; throw new Error(r && r.error === 'unauthorized' ? 'The PIN was not accepted. Sign in again as administrator.' : (r && r.error) || 'The server did not answer.'); }
  // Corrects one post: read afresh, mend the copy, save, read back
  function correct(id, pick) {
    if (!pin()) return Promise.reject(new Error('Sign in as administrator first.'));
    var cur, res;
    return load().then(function () { return stored(id); }).then(function (c) {
      cur = c; res = mend(c, pick); if (!res.did.length) return null;
      var more = res.F.filter(function (f) { return f.sure && f.c === 'bullet'; }); if (more.length && res.did.some(function (f) { return f.fix.f === 'signs'; })) { var r2 = mend(res, more); if (r2.did.length) { r2.did = res.did.concat(r2.did); r2.no = res.no; res = r2; } }
      return dbDo('undo', 'readwrite', function (s) { return s.put({ at: Date.now(), html: cur.html, text: cur.text, n: res.did.length }, id); }).then(function () { return write(id, cur, res); }).then(told).then(function (r) {
        // what the server now holds must be what was sent (its own spelling corrector may still change a word)
        return stored(id, cur.via === 'ov' || !res.html ? 'ov' : 'doc').then(function (b) { var x = bare(b.html ? open(b.html).textContent : b.text).length, y = bare(res.html ? open(res.html).textContent : res.text).length; if (Math.abs(x - y) > 12 + y * 0.005) throw new Error('The server keeps another text than the one sent. Press Undo.'); app().saved(id, { html: b.html, text: b.text }, b.via === 'ov' ? b.ov : null); res = { html: b.html, text: b.text, did: res.did, no: res.no }; });
      });
    }).then(function () { var F = check({ html: res.html, text: res.text }); keep(id, F); return { did: res.did, no: res.no, F: F }; });
  }
  function undo(id) {
    var old, how; return dbDo('undo', 'readonly', function (s) { return s.get(id); }).then(function (u) { if (!u) throw new Error('No earlier copy is kept on this device.'); old = u; return stored(id); }).then(function (c) { how = c.via === 'ov' || !old.html ? 'ov' : 'doc'; return write(id, c, old); }).then(told).then(function () { return stored(id, how); })
      .then(function (b) { app().saved(id, { html: b.html, text: b.text }, b.via === 'ov' ? b.ov : null); return dbDo('undo', 'readwrite', function (s) { return s.delete(id); }).then(function () { delete UN[id]; return load(); }).then(function () { var F = check(b); keep(id, F); return F; }); });
  }

  // ══════════ What was found ══════════
  var R = null, UN = {}, meta = {}, getR = null;   // R: id → findings
  try { JSON.parse(localStorage.getItem('rl_check_right') || '[]').forEach(function (w) { mine[w] = 1; }); } catch (x) {}
  function slim(F) { return Array.prototype.map.call(F, function (f) { return f; }); }
  function keep(id, F) { if (!R) R = {}; R[id] = slim(F); dbDo('found', 'readwrite', function (s) { return s.put(R[id], id); }); }
  function recall() { return getR || (getR = dbDo('found', 'readonly', function (s) { return s.getAllKeys(); }).then(function (K) { return dbDo('found', 'readonly', function (s) { return s.getAll(); }).then(function (V) { R = R || {}; (K || []).forEach(function (k, i) { if (!own(R, k)) R[k] = V[i]; }); meta = R._ || {}; delete R._; return dbDo('undo', 'readonly', function (s) { return s.getAllKeys(); }); }).then(function (U) { (U || []).forEach(function (k) { UN[k] = 1; }); paint(); }); })); }
  function right(w) { mine[w] = 1; try { localStorage.setItem('rl_check_right', JSON.stringify(Object.keys(mine))); } catch (x) {} Object.keys(R || {}).forEach(function (id) { var ch = 0; R[id] = R[id].filter(function (f) { if (f.c === 'odd' && f.W && f.W.indexOf(w) >= 0) { f.W = f.W.filter(function (x) { return x !== w; }); f.n = f.W.length; f.t = f.n + (f.n > 1 ? ' words' : ' word') + ' not in the word list (often names)'; ch = 1; return f.n; } if (f.c === 'word' && f.w && f.w.toLowerCase() === w) { ch = 1; return false; } return true; }); if (ch) dbDo('found', 'readwrite', function (s) { return s.put(R[id], id); }); }); paint(); }

  // ---------- checking many ----------
  var job = null, KIND = { spell: 'Spelling', font: 'Fonts', table: 'Tables', align: 'Alignment' };
  var V = { cat: '', k: '', sure: false, open: {}, n: 30, tick: {}, msg: {}, busy: {}, note: '' };
  function checkAll() {
    var A = app(), by = {}, ids = A.all().filter(function (x) { return !V.cat || A.info(x).cat === V.cat; }).map(function (x) { return x.id; });
    var J = job = { what: 'check', on: true, at: 0, of: ids.length, bad: 0, none: 0, now: 'Fetching the word list…' }, few = ids.length <= 120, ov = {}, jobs = []; V.note = ''; paint();
    var has = function (o) { return o && (bare(String(o.html || '').replace(/<[^>]+>/g, '')) || bare(o.text)); };
    var run = function (L, docs) {   // checks in short steps, so that the page stays usable
      L = L.slice(); return new Promise(function (ok) { (function step() { var t0 = Date.now(); while (L.length && J.on && Date.now() - t0 < 60) { var id = L.shift(), d = docs[id]; J.at++; if (!has(d)) { J.none++; continue; } try { keep(id, check(d)); } catch (x) { J.bad++; if (W.console) console.warn('check', id, x); } }
        J.now = 'Checked ' + J.at.toLocaleString('en-IN') + ' of ' + J.of.toLocaleString('en-IN') + ' rulings'; bar(); if (L.length && J.on) next(step); else ok(); })(); });
    };
    if (few) for (var i = 0; i < ids.length; i += 10) jobs.push(ids.slice(i, i + 10)); else { ids.forEach(function (x) { (by[hash(x)] = by[hash(x)] || []).push(x); }); jobs = Object.keys(by); }
    var one2 = function (q) {
      if (!few) return get('pack=' + q + '&lite=1').then(function (d) { var docs = (d && d.docs) || {}; by[q].forEach(function (x) { if (has(ov[x])) docs[x] = ov[x]; }); return run(by[q], docs); });
      return get('texts=' + q.map(encodeURIComponent).join(',')).then(function (d) {   // corrected rulings are not among these: each is asked for by itself
        var docs = (d && d.docs) || {}, miss = q.filter(function (x) { return !docs[x]; });
        return miss.reduce(function (p, x) { return p.then(function () { return J.on && get('ov=' + encodeURIComponent(x)).then(function (o) { if (o && has(o.override)) docs[x] = o.override; }); }); }, Promise.resolve()).then(function () { return run(q, docs); }); });
    };
    return load().then(function () { J.now = 'Fetching the rulings…'; bar(); return few ? null : get('overrides=1&lite=1'); }).then(function (d) { ov = (d && d.overrides) || {};
      var worker = function () { var q = jobs.shift(); return q === undefined || !J.on ? Promise.resolve() : one2(q).then(worker); }; return Promise.all([worker(), worker(), worker()]);
    }).then(function () { if (J.on && !V.cat) { meta = { at: Date.now(), n: J.at - J.none - J.bad }; dbDo('found', 'readwrite', function (s) { return s.put(meta, '_'); }); } V.note = (J.on ? 'Finished: ' : 'Stopped: ') + (J.at - J.none).toLocaleString('en-IN') + ' rulings checked' + (J.none ? ', ' + J.none + ' have no text yet' : '') + (J.bad ? ', ' + J.bad + ' could not be checked' : '') + '.'; })
      .catch(function (x) { J.on = false; V.note = 'Stopped: ' + (x.message || x); }).then(function () { job = null; paint(); });
  }
  var next = function (f) { if (!D.hidden) return setTimeout(f, 0); var c = new MessageChannel(); c.port1.onmessage = f; c.port2.postMessage(0); };   // timers are slowed in a tab that is not in front
  function sureOf(id) { return (R[id] || []).filter(function (f) { return f.sure && f.fix && (!V.k || f.k === V.k); }); }
  function correctAll() {
    var L = shown().filter(function (id) { return sureOf(id).length; }), J = job = { what: 'fix', on: true, at: 0, of: L.length, ok: 0, no: 0, now: '' }; V.note = ''; paint();
    var one3 = function (id) { return correct(id, sureOf(id)).then(function (r) { J.ok += r.did.length; J.no += r.no.length; if (r.did.length) { UN[id] = 1; J.done = (J.done || 0) + 1; } V.msg[id] = said(r); }).catch(function (x) { V.msg[id] = 'Not saved: ' + (x.message || x); J.no++; if (/PIN|administrator|did not answer/.test(String(x.message))) { J.on = false; J.why = x.message; } }).then(function () { J.at++; J.now = 'Corrected ' + J.at + ' of ' + J.of + ' rulings'; paint(); }); };
    var q = L.slice(), worker = function () { return q.length && J.on ? one3(q.shift()).then(worker) : Promise.resolve(); };
    J.now = 'Correcting ' + J.of + ' rulings…'; bar(); return Promise.all([worker(), worker(), worker()])
      .then(function () { V.note = (J.why ? J.why + ' ' : '') + J.ok + ' corrections saved in ' + (J.done || 0) + ' rulings' + (J.no ? '; ' + J.no + ' left as they were' : '') + '.'; job = null; paint(); });
  }
  function said(r) { return (r.did.length ? r.did.length + (r.did.length > 1 ? ' corrections' : ' correction') + ' saved.' : 'Nothing was changed.') + (r.no.length ? ' Left as it was: ' + r.no.slice(0, 4).map(function (x) { return x[0].t.replace(/:.*/, '').toLowerCase() + ' (' + x[1] + ')'; }).join('; ') + '.' : ''); }

  // ══════════ The administrator's box ══════════
  var CSS = ':host{all:initial;display:block;--c:var(--card,var(--surface-card,#fff));--i:var(--ink,var(--text-primary,#1d1a16));--s:var(--ink-soft,var(--text-secondary,#5f574d));--l:var(--rule,var(--border-default,#ddd6cc));--a:var(--accent,var(--color-primary,#B30000));--f:var(--accent-fill,var(--color-primary,#B30000));--o:var(--accent-ink,#fff);font-family:var(--font-body,var(--font-sans,system-ui,sans-serif));font-size:15px;line-height:1.5;color:var(--i)}' +
    '*{box-sizing:border-box}button,select,input{font:inherit;color:inherit}:focus-visible{outline:3px solid #FFCB05;outline-offset:2px}p{margin:0}.sm{font-size:13.5px;color:var(--s)}.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.top>*+*{margin-top:12px}' +
    'select{min-height:44px;max-width:100%;flex:1 1 200px;padding:8px 12px;border:1.5px solid var(--l);border-radius:10px;background:var(--c);font-size:14.5px}option{color:#1d1a16;background:#fff}' +
    '.b{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:42px;padding:7px 16px;border-radius:999px;border:1.5px solid var(--l);background:var(--c);color:var(--i);font-weight:700;font-size:14px;line-height:1.25;text-decoration:none;cursor:pointer}.b:hover{border-color:var(--a)}.b.p{background:var(--f);border-color:var(--f);color:var(--o)}.b[aria-pressed="true"]{border-color:var(--a);box-shadow:inset 0 0 0 1px var(--a)}.b[disabled]{opacity:.55;cursor:default}.b small{font-weight:600;color:var(--s)}' +
    'progress{width:100%;height:10px;accent-color:var(--a)}ul{list-style:none;margin:14px 0 0;padding:0;border:1px solid var(--l);border-radius:12px;overflow:hidden}.r{padding:12px 14px;background:var(--c)}.r+.r{border-top:1px solid var(--l)}.h{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center}.w{flex:1 1 230px;min-width:0}.t{font-weight:700;font-size:14.5px;line-height:1.35;color:var(--i);text-decoration:none;overflow-wrap:anywhere}.t:hover{color:var(--a);text-decoration:underline}' +
    '.f{display:grid;grid-template-columns:22px 1fr;gap:4px 10px;padding:10px 0;border-top:1px solid var(--l)}.f:first-child{border-top:0}.f input{width:18px;height:18px;margin:3px 0 0;accent-color:var(--a)}.f b{font-size:14px;line-height:1.4}.f .q{grid-column:2;font-size:14px;color:var(--s);overflow-wrap:anywhere}.f mark{background:#FFE58A;color:#1d1a16;border-radius:3px;padding:0 3px}.f ins{text-decoration:none;font-weight:700;color:var(--i)}.tag{display:inline-block;margin-left:6px;padding:0 8px;border-radius:999px;border:1px solid var(--l);font-size:12px;font-weight:700;color:var(--s);white-space:nowrap}.tag.y{border-color:#1E7A3C;color:#1E7A3C}:host(.dk) .tag.y{border-color:#8BD8A4;color:#8BD8A4}' +
    '.ws{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 0}.ws button{min-height:34px;padding:3px 11px;border-radius:999px;border:1px solid var(--l);background:none;font-size:13.5px;cursor:pointer}.ws button:hover{border-color:var(--a)}.d{margin:10px 0 0}.d h4{margin:12px 0 0;font-size:13px;color:var(--s);font-weight:700}.act{margin:10px 0 0}.m{margin:10px 0 0;font-size:14px;font-weight:600}.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}';
  function shown() { var A = app(), all = {}; A.all().forEach(function (x) { all[x.id] = x; }); return Object.keys(R || {}).filter(function (id) { return all[id] && (!V.cat || A.info(all[id]).cat === V.cat) && R[id].some(function (f) { return hit(f); }); }).sort(function (a, b) { return weigh(b) - weigh(a); }); }
  function hit(f) { return (!V.k || f.k === V.k) && (V.sure ? f.sure && f.fix : !f.low); }
  function weigh(id) { return R[id].reduce(function (n, f) { return n + (!hit(f) ? 0 : (f.sev || 1) * (f.sure ? 3 : 1) * Math.min(3, 1 + Math.log(f.n || 1))); }, 0); }
  function card(id) {   // the findings of one ruling
    var F = R[id] || [], T = V.tick[id] = V.tick[id] || {}, h = '', any = false;
    Object.keys(KIND).forEach(function (k) { var L = F.filter(function (f) { return f.k === k; }); if (!L.length) return; h += '<h4>' + KIND[k] + '</h4>'; L.forEach(function (f) {
      var K = key(f), on = own(T, K) ? T[K] : !!f.sure; if (f.fix) { T[K] = on; any = true; }
      h += '<div class="f">' + (f.fix ? '<input type="checkbox" id="' + e('c' + id + K).replace(/[^\w-]/g, '_') + '" data-tick="' + e(id) + '" data-key="' + e(K) + '"' + (on ? ' checked' : '') + '>' : '<span></span>') + '<label' + (f.fix ? ' for="' + e('c' + id + K).replace(/[^\w-]/g, '_') + '"' : '') + '><b>' + e(f.t) + (f.n > 1 && f.c !== 'odd' ? ' · ' + f.n + ' places' : '') + '</b><span class="tag' + (f.sure ? ' y">certain' : f.fix ? '">please look' : '">by hand') + '</span></label>' +
        (f.c === 'odd' ? '<div class="q">Tap a word that is right; it is not asked again.<div class="ws">' + f.W.slice(0, 60).map(function (w) { return '<button type="button" data-right="' + e(w) + '">' + e(w) + '</button>'; }).join('') + '</div></div>' : (f.x && f.x.join('') || f.to) ? '<div class="q">' + e(f.x[0]) + (f.x[1] ? '<mark>' + e(f.x[1]) + '</mark>' : '') + e(f.x[2]) + (f.to ? ' → <ins>' + e(f.to) + '</ins>' : '') + (f.c === 'word' && !f.sure ? ' <span class="ws"><button type="button" data-right="' + e(f.w.toLowerCase()) + '">“' + e(f.w) + '” is right</button></span>' : '') + '</div>' : '') + '</div>'; }); });
    if (!h) h = '<p class="m">Nothing found: spelling, fonts, tables and alignment look right.</p>';
    var bz = V.busy[id];
    return '<div class="d">' + h + (V.msg[id] ? '<p class="m" role="status">' + e(V.msg[id]) + '</p>' : '') + '<div class="row act">' + (any ? '<button class="b p" type="button" data-fix="' + e(id) + '"' + (bz ? ' disabled' : '') + '>' + (bz || 'Correct the ticked ones') + '</button>' : '') + '<button class="b" type="button" data-again="' + e(id) + '"' + (bz ? ' disabled' : '') + '>Check again</button>' + (UN[id] ? '<button class="b" type="button" data-undo="' + e(id) + '"' + (bz ? ' disabled' : '') + '>Undo the last correction</button>' : '') + '</div>' + (UN[id] && blogged(id) ? '<p class="sm" style="margin-top:8px">This ruling is also on the blog. Publish it again to carry the correction there.</p>' : '') + '</div>';
  }
  function blogged(id) { try { var x = app().one(id); return W.RLBlogged && W.RLBlogged.url(id, app().info(x).blog); } catch (x2) { return ''; } }
  function bar() { hosts(function (h) { var p = h.shadowRoot.getElementById('pg'); if (!p || !job) return; p.max = job.of || 1; p.value = job.at; h.shadowRoot.getElementById('pt').textContent = job.now; }); }
  function all(h) {
    var A = app(), items = A ? A.all() : [], cats = {}; if (!items.length || !R) return '<p class="sm">Loading…</p>';
    items.forEach(function (x) { var c = A.info(x).cat; if (c) cats[c] = (cats[c] || 0) + 1; });
    var k0 = V.k, tot = {}, L, sure = 0, inR = 0; V.k = ''; L = shown(); L.forEach(function (id) { var s = {}; R[id].forEach(function (f) { if (hit(f) && !s[f.k]) { s[f.k] = 1; tot[f.k] = (tot[f.k] || 0) + 1; } }); }); var allN = L.length; V.k = k0; if (k0) L = shown();
    L.forEach(function (id) { var n = sureOf(id).length; if (n) { sure += n; inR++; } });
    var chip = function (k, t, n) { return '<button class="b" type="button" data-kind="' + k + '" aria-pressed="' + (V.k === k) + '">' + t + ' <small>' + (n || 0).toLocaleString('en-IN') + '</small></button>'; };
    return '<div class="top"><p class="sm">Reads every ruling as readers see it and lists wrong spellings, odd fonts, damaged tables and wrong alignment. Nothing is changed until you press a correct button. Each correction is tested on a copy first, and it can be undone.</p>' +
      '<div class="row"><label class="sr" for="cat">Department</label><select id="cat"' + (job ? ' disabled' : '') + '><option value="">All departments (' + items.length.toLocaleString('en-IN') + ')</option>' + Object.keys(cats).sort(function (a, b) { return a.localeCompare(b); }).map(function (c) { return '<option value="' + e(c) + '"' + (c === V.cat ? ' selected' : '') + '>' + e(c) + ' (' + cats[c] + ')</option>'; }).join('') + '</select>' +
      (job ? '<button class="b" type="button" data-stop="1">Stop</button>' : '<button class="b p" type="button" data-go="1">' + (meta.at ? 'Check again' : 'Check now') + '</button>') + '</div>' +
      (job ? '<div><progress id="pg" max="' + (job.of || 1) + '" value="' + job.at + '"></progress><p class="sm" id="pt" role="status">' + e(job.now) + '</p></div>' : '') + (V.note ? '<p class="m" role="status">' + e(V.note) + '</p>' : '') +
      (meta.at || Object.keys(R).length ? (meta.at ? '<p class="sm">Last full check: ' + new Date(meta.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) + '</p>' : '') +
        '<div class="row" role="group" aria-label="What to show">' + chip('', 'All', allN) + Object.keys(KIND).map(function (k) { return chip(k, KIND[k], tot[k]); }).join('') + '<button class="b" type="button" data-sure="1" aria-pressed="' + V.sure + '">Only the certain ones</button></div>' +
        (sure && !job ? '<div class="row"><button class="b p" type="button" data-fixall="1">Correct the ' + sure.toLocaleString('en-IN') + ' certain ones in ' + inR.toLocaleString('en-IN') + (inR === 1 ? ' ruling' : ' rulings') + '</button></div>' : '') : '') + '</div>' +
      (L.length ? '<ul>' + L.slice(0, V.n).map(function (id) { var x = A.one(id), v = A.info(x), c = {}; R[id].forEach(function (f) { if (!f.low) c[f.k] = (c[f.k] || 0) + 1; }); var op = V.open[id]; return '<li class="r"><div class="h"><div class="w"><a class="t" data-open="' + e(id) + '" href="?doc=' + encodeURIComponent(id) + '">' + e(String(v.t || x.name).replace(/\.pdf$/i, '')) + '</a><p class="sm">' + Object.keys(KIND).filter(function (k) { return c[k]; }).map(function (k) { return KIND[k] + ' ' + c[k]; }).join(' · ') + (V.msg[id] && !op ? ' · ' + e(V.msg[id]) : '') + '</p></div><button class="b" type="button" data-show="' + e(id) + '" aria-expanded="' + !!op + '">' + (op ? 'Close' : 'Show') + '</button></div>' + (op ? card(id) : '') + '</li>'; }).join('') + '</ul>' : (meta.at ? '<p class="m">Nothing to correct in this choice.</p>' : '')) +
      (L.length > V.n ? '<p style="margin:12px 0 0"><button class="b" type="button" data-more="1">Show more (' + (L.length - V.n).toLocaleString('en-IN') + ' left)</button></p>' : '');
  }
  function single(id) { var on = V.open['1' + id], bz = V.busy[id]; return '<button class="b" type="button" data-one="' + e(id) + '"' + (bz ? ' disabled' : '') + ' aria-expanded="' + !!on + '">' + (bz && !on ? e(bz) : on ? 'Close the check' : 'Check spelling, fonts, tables, alignment') + '</button>' + (on ? (R && R[id] && bz !== 'Checking…' ? card(id) : '<p class="m" role="status">' + e(bz || V.msg[id] || 'Checking…') + '</p>') : V.msg[id] ? '<p class="m" role="status">' + e(V.msg[id]) + '</p>' : ''); }
  function hosts(fn) { D.querySelectorAll('[data-rl-check]').forEach(function (h) { if (h.shadowRoot) fn(h); }); }
  function fill(h) { var id = h.getAttribute('data-rl-check'), o = h.shadowRoot.getElementById('o'), y = o.innerHTML, z = id && id !== '1' ? single(id) : all(h); if (o.__h === z) return; var a = h.shadowRoot.activeElement, k = a && a.id; o.innerHTML = o.__h = z; if (k) { a = h.shadowRoot.getElementById(k); if (a) a.focus({ preventScroll: true }); } }
  function paint() { hosts(fill); }
  function oneCheck(id) { V.busy[id] = 'Checking…'; paint(); return load().then(function () { return stored(id); }).then(function (c) { keep(id, check(c)); V.msg[id] = ''; }).catch(function (x) { V.msg[id] = 'Not checked: ' + (x.message || x); }).then(function () { delete V.busy[id]; paint(); }); }
  function mount(h) {
    if (h.shadowRoot) return; var r = h.attachShadow({ mode: 'open' }); r.innerHTML = '<style>' + CSS + '</style><div id="o"></div>';
    try { var bg = /rgba?\(([^)]+)\)/.exec(getComputedStyle(h.closest('.pcard,section') || h).backgroundColor), q = bg && bg[1].split(',').map(parseFloat); if (q && (q.length < 4 || q[3] > 0.5) && q[0] + q[1] + q[2] < 300) h.classList.add('dk'); } catch (x) {}
    r.addEventListener('change', function (ev) { var t = ev.target; if (t.id === 'cat') { V.cat = t.value; V.n = 30; paint(); } if (t.hasAttribute('data-tick')) V.tick[t.getAttribute('data-tick')][t.getAttribute('data-key')] = t.checked; });
    r.addEventListener('click', function (ev) {
      var b = ev.target.closest('button,a'); if (!b || b.disabled) return; var g = function (n) { return b.getAttribute('data-' + n); }, id;
      if (g('go')) return void checkAll(); if (g('stop')) { if (job) job.on = false; return; }
      if (b.hasAttribute('data-kind')) { V.k = g('kind'); V.n = 30; return paint(); } if (g('sure')) { V.sure = !V.sure; V.n = 30; return paint(); } if (g('more')) { V.n += 30; return paint(); }
      if (g('right')) return right(g('right'));
      if ((id = g('show'))) { V.open[id] = !V.open[id]; return paint(); }
      if ((id = g('open'))) { if (ev.ctrlKey || ev.metaKey || ev.shiftKey) return; ev.preventDefault(); V.open['1' + id] = true; return app().open(id); }
      if ((id = g('one'))) { if (V.open['1' + id]) { V.open['1' + id] = false; return paint(); } V.open['1' + id] = true; return void oneCheck(id); }
      if ((id = g('again'))) return void oneCheck(id);
      if (g('fixall')) { if (!pin()) { V.note = 'Sign in as administrator first.'; return paint(); } if (W.confirm(b.textContent + '? Each ruling is tested before it is saved, and each can be undone.')) correctAll(); return; }
      if ((id = g('undo'))) { V.busy[id] = 'Putting it back…'; paint(); undo(id).then(function () { V.msg[id] = 'The earlier text is back.'; }).catch(function (x) { V.msg[id] = 'Not put back: ' + (x.message || x); }).then(function () { delete V.busy[id]; paint(); }); return; }
      if ((id = g('fix'))) { var T = V.tick[id] || {}, P = (R[id] || []).filter(function (f) { return f.fix && T[key(f)]; }); if (!P.length) { V.msg[id] = 'Tick what should be corrected.'; return paint(); } V.busy[id] = 'Correcting…'; paint();
        correct(id, P).then(function (x) { if (x.did.length) UN[id] = 1; V.msg[id] = said(x); V.tick[id] = {}; }).catch(function (x) { V.msg[id] = 'Not saved: ' + (x.message || x); }).then(function () { delete V.busy[id]; paint(); }); }
    });
    fill(h); recall();
  }
  var tk = 0; function look() { if (!tk) tk = setTimeout(function () { tk = 0; D.querySelectorAll('[data-rl-check]').forEach(mount); }, 120); }
  new MutationObserver(look).observe(D.documentElement, { childList: true, subtree: true }); look();
  new MutationObserver(function () { paint(); }).observe(D.documentElement, { subtree: true, attributes: true, attributeFilter: ['data-rl-check'] });   // another ruling was opened in the same place
  setTimeout(paint, 2500); setTimeout(paint, 7000);   // the list of rulings can arrive after this box
  var API = W.RLCheck = { load: load, check: check, paper: function (h, t) { var A = W.RLClassic || W.RLCore; if (!A || !A.paper) throw new Error('This page cannot show the post.'); return A.paper(h, t); }, lines: lines, grid: grid, _M: function () { return M; }, known: known, guess: guess, mend: mend, key: key, correct: correct, undo: undo };
})(window, document);
