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
  var here = {};   // words that stand so in the original file of the ruling being checked
  function known(k) {
    if (own(M.no, k)) return false;
    if (own(M.ok, k) || own(M.nm, k) || own(mine, k) || own(here, k) || (own(M.u, k) && M.u[k] >= 12 && !slip(k))) return true;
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
  function skipEl(n) { return /^(?:SCRIPT|STYLE|TEMPLATE|BUTTON|SVG|svg)$/.test(n.nodeName) || (n.hasAttribute && (n.hasAttribute('data-rl-jump') || n.hidden || n.hasAttribute('data-rl-jumpnav') || n.hasAttribute('data-rl-formbar') || n.hasAttribute('data-rl-fitbar'))); }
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
  // a capital M or W in thick print is read as several strokes: "lt/ember", "[Vlember", "lVlarketing", "IVIINISTRY"
  var STROKES = /(^|[^A-Za-z0-9])((?:[\[(|]?[IlLt1|i]?t\/|[\[|(]V[Il1|]?|[Il1|]V[Il1|]?|[Il1|]v[Il1|]|[Il1|]\\\/[Il1|]|l\/(?=[a-z]{4}))([a-zA-Z]{2,}))(?![A-Za-z0-9])/g;
  // "NS-ll", "Part-l": the Roman one is a capital I
  var ROMAN = /(^|[^A-Za-z0-9])((?:[A-Z]{2,6}|Part|PART|Section|Annexure|Appendix|Class|Group|Schedule|Phase|Tier|Level|Estt|Table|Form)\s?[-–]\s?)([IVX]*l[IlVX]{0,3}(?: [lI](?=[),.;:]|$))?)(?![A-Za-z0-9\/])/g;
  function strokes(t, put) {
    t = t.replace(ROMAN, function (all, pre, h, r, at) { put(at + pre.length, h + r, h + r.replace(/ /g, '').replace(/l/g, 'I')); return pre + h + r.replace(/[^]/g, ' '); });
    return t.replace(STROKES, function (all, pre, w, rest, at) {
      var low = rest.toLowerCase(), up = rest === rest.toUpperCase(), c = 'm' + low; if (!(own(M.ok, c) || own(M.nm, c)) && !(low.length > 4 && known(c))) return all;
      if (low.length < 3 && (M.u[c] || 0) < 100) return all; if (own(M.ok, low) && (M.u[low] || 0) > (M.u[c] || 0)) return all;
      put(at + pre.length, w, 'M' + (up ? rest : low)); return pre + w.replace(/[^]/g, ' ');
    });
  }
  function spelling(L, F) {
    var all = 0, bad = 0, U = {}, W2 = [], ST = {};
    L.forEach(function (ln, li) {
      if (!ln.t) return; var t = strokes(ln.t, function (at, w, to) { var f = ST[w]; if (!f) { f = ST[w] = { k: 'spell', c: 'word', w: w, t: 'Looks like a scanner\'s misreading', x: around(ln.t, at, w.length), to: to, sure: true, fix: { f: 'word', from: w, to: to }, n: 0, P: [] }; F.push(f); } f.n++; f.P.push([ln, at, w.length]); }), re = /[A-Za-z][A-Za-z'’]*/g, m, T = [], cap = (t.match(/[A-Z]/g) || []).length > (t.match(/[a-z]/g) || []).length;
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
        if (!own(U, k)) U[k] = { w: w, k: k, n: 0, S: [], P: [] }; var u = U[k]; u.n++; if (u.P.length < 12) u.P.push([ln, o.at, w.length]);
        var gp = i ? t.slice(T[i - 1].at + T[i - 1].w.length, o.at) : '|', gn = i + 1 < T.length ? t.slice(o.at + w.length, T[i + 1].at) : '|';
        if (u.S.length < 4) u.S.push({ ln: ln, li: li, at: o.at, w: w, hy: /[-–]\s*$/.test(t.slice(0, o.at)) || /^\s*[-–]/.test(t.slice(o.at + w.length)), p: /^\s+$/.test(gp) ? T[i - 1].k : '', n: /^\s+$/.test(gn) ? T[i + 1].k : '', nw: /^\s+$/.test(gn) ? T[i + 1].w : '', t: t, up: /^[A-Z]/.test(w) && !cap, first: !ln.tb && (!i || (/[.;!?]\s*$/.test(t.slice(0, o.at)) && T[i - 1].w.length > 3)) });
      });
      // a word printed twice
      var dd = /\b(the|of|to|in|and|for|is|be|by|with|from|on|or|shall|will|which|at|this|are|as|has|have|been|not|may|should)\s+\1\b/g, d;
      while ((d = dd.exec(t))) W2.push({ ln: ln, at: d.index, len: d[0].length, w: d[1] });
      // letters in a date or a year
      var yy = /\b(?:[0-3]?[0-9lIO][.\/-][01lIO]?[0-9lIO][.\/-](?:19|2[0O])?[0-9lIO]{2}|(?:19[0-9O]|2[0O][0-9O])[0-9O])\b/g, y;
      while ((y = yy.exec(t))) {
        if (!/[lIO]/.test(y[0]) || !/\d/.test(y[0]) || /[A-Za-z]$/.test(t.slice(0, y.index)) || /^I[\/-]/.test(y[0]) && /[a-z]{3}[ -]$/.test(t.slice(0, y.index)) || /^[A-Za-z]/.test(t.slice(y.index + y[0].length))) continue;
        var to = y[0].replace(/O/g, '0').replace(/[lI]/g, '1'), q = to.split(/[.\/-]/), good = q.length === 3 ? +q[0] > 0 && +q[0] < 32 && +q[1] > 0 && +q[1] < 13 && (q[2].length === 2 || (+q[2] > 1939 && +q[2] < 2036)) : +to > 1939 && +to < 2036;
        var had = good && F.filter(function (f) { return f.c === 'digit' && f.fix.from === y[0]; })[0]; if (had) { had.n++; had.P.push([ln, y.index, y[0].length]); } else if (good) F.push({ P: [[ln, y.index, y[0].length]], k: 'spell', c: 'digit', w: y[0], t: 'A letter stands in place of a number', x: around(t, y.index, y[0].length), to: to, sure: (y[0].match(/\d/g) || []).length * 2 >= y[0].replace(/\W/g, '').length, fix: { f: 'word', from: y[0], to: to }, n: 1 });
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
      var f = { k: 'spell', c: 'word', w: s0.w, P: u.P, x: around(s0.ln.t, s0.at, s0.w.length), n: u.n, t: 'Not a known word' };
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
    if (odd.length && !poor) F.push({ k: 'spell', c: 'odd', t: odd.length + (odd.length > 1 ? ' words' : ' word') + ' not in the word list (often names)', x: [odd.slice(0, 40).map(function (u) { return u.w; }).join(', ') + (odd.length > 40 ? ' …' : ''), '', ''], W: odd.map(function (u) { return u.k; }).slice(0, 200), O: odd.slice(0, 60).map(function (u) { return [u.k, u.w, u.S[0].t, u.P[0], u.n]; }), n: odd.length, low: true });
    W2.slice(0, 8).forEach(function (d) { F.push({ P: [[d.ln, d.at, d.len]], k: 'spell', c: 'twice', t: 'The same word twice', x: around(d.ln.t, d.at, d.len), to: d.ln.t.substr(d.at, d.w.length), fix: { f: 'word', from: d.ln.t.substr(d.at, d.len), to: d.ln.t.substr(d.at, d.w.length) }, n: 1 }); });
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
    if (kk) { var c1 = Object.keys(kn)[0], l1 = pua[c1].ln; F.push({ P: [[l1]], k: 'font', c: 'sign', t: 'Bullets and signs of an old Windows font: they show as empty boxes', x: [cutAt(l1.t, 90).replace(/[\ue000-\uf8ff]/g, '□'), '', ''], to: Object.keys(kn).map(function (c) { return kn[c]; }).filter(function (v, i, a) { return v.trim() && a.indexOf(v) === i; }).join(' '), sure: true, fix: { f: 'signs' }, n: kk }); }
    if (un.length) { var l2 = pua[un[0]].ln; F.push({ P: [[l2]], k: 'font', c: 'sign2', t: 'Signs that no font on the reader\'s device has: they show as empty boxes', x: [cutAt(l2.t, 90).replace(/[\ue000-\uf8ff]/g, '□'), '', ''], fix: { f: 'dropsigns', s: un.join('') }, n: puaN - kk }); }
    if (fffd) F.push({ P: L.filter(function (l) { return l.t.indexOf('\ufffd') >= 0; }).slice(0, 12).map(function (l) { return [l, l.t.indexOf('\ufffd'), 1]; }), k: 'font', c: 'lost', t: 'Letters lost when the file was read (shown as �)', x: (function () { var l = L.filter(function (x) { return x.t.indexOf('\ufffd') >= 0; })[0]; return l ? around(l.t, l.t.indexOf('\ufffd'), 1) : ['', '', '']; })(), n: fffd });
    if (hi) F.push({ P: [[hi]], k: 'font', c: 'oldhindi', t: 'Hindi typed in an old font (Kruti Dev): readers see it as English letters', x: [cutAt(hi.t, 90), '', ''], n: L.filter(function (x) { return OLDHI.test(x.t); }).length, sev: 2 });
    var top = function (o) { return Object.keys(o).sort(function (a, b) { return o[b] - o[a]; })[0]; }, mf = top(fam), mz = +top(siz) || 16;
    root.__mz = mz;
    if (!exact && tot > 200) {
      var odd = L.filter(function (l) { return !l.tb && l.n > 2 && (l.f[mf] || 0) < l.n * 0.2 && /[A-Za-z]/.test(l.t); }), on = odd.reduce(function (a, l) { return a + l.n; }, 0);
      if (odd.length && fam[mf] > tot * 0.55 && on < tot * 0.45) F.push({ P: many(odd), k: 'font', c: 'family', t: 'Written in another font (' + top(odd[0].f) + ') than the rest of the post (' + mf + ')', x: [cutAt(odd[0].t, 90), '', ''], fix: { f: 'family', L: odd.slice(0, 60).map(ref) }, n: odd.length });
      var big = L.filter(function (l, i) { return !l.tb && l.n > 38 && (l.sz > mz * 1.45 || l.sz < mz * 0.72) && !(l.sz > mz && l.sz < mz * 2.1 && l.n < 90 && (/center/.test(l.al) || i < 14)) && !/^H[1-6]$/.test(l.el.nodeName) && siz[mz] > tot * 0.4; });
      if (big.length) F.push({ P: many(big), k: 'font', c: 'size', t: 'Letters much ' + (big[0].sz > mz ? 'larger' : 'smaller') + ' than the rest of the post (' + Math.round(big[0].sz / mz * 100) + '%)', x: [cutAt(big[0].t, 90), '', ''], fix: { f: 'size', L: big.slice(0, 60).map(ref), z: mz }, n: big.length });
    }
    var tiny = L.filter(function (l) { return l.n > 12 && l.sz < 9.5; }); if (tiny.length) F.push({ P: many(tiny), k: 'font', c: 'tiny', t: 'Letters too small to read on a phone', x: [cutAt(tiny[0].t, 90), '', ''], n: tiny.length, fix: { f: 'size', L: tiny.slice(0, 80).map(ref), z: tiny[0].tb ? 12 : mz } });
    var body = L.filter(function (l) { return !l.tb && l.n > 110; }), bb = body.filter(function (l) { return l.bold > l.n * 0.9; });
    if (!exact && body.length >= 4 && bb.length >= 3 && bb.length > body.length * 0.15 && bb.length < body.length * 0.6 && 0) F.push({ P: many(bb), k: 'font', c: 'bold', t: 'Whole paragraphs in bold', x: [cutAt(bb[0].t, 90), '', ''], n: bb.length });
    // white on white, black on black
    if (W.RLRead && W.RLRead.ground) { var seen = new Set(); L.forEach(function (l) { l.nodes.forEach(function (n) { var e = n.parentElement; if (seen.has(e) || !one(n.nodeValue)) return; seen.add(e); var g = W.RLRead.ground(e), c = /rgba?\(([^)]+)\)/.exec(cs(e).col); if (g === null || g === undefined || !c) return; var p = c[1].split(/[\s,\/]+/).map(parseFloat), v = function (q) { q /= 255; return q <= 0.03928 ? q / 12.92 : Math.pow((q + 0.055) / 1.055, 2.4); }, y = 0.2126 * v(p[0]) + 0.7152 * v(p[1]) + 0.0722 * v(p[2]), r = (Math.max(y, g) + 0.05) / (Math.min(y, g) + 0.05); if (r < 2.2) dim.push(l); }); }); if (dim.length) F.push({ P: many(dim), k: 'font', c: 'dim', t: 'Letters hardly stand out from their background', x: [cutAt(dim[0].t, 90), '', ''], n: dim.length }); }
    return { mf: mf, mz: mz };
  }
  function many(a) { return a.slice(0, 12).map(function (l) { return [l]; }); }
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
        if (bare.length > full.length * 0.5 && !tb.closest('[data-rl-pdf="1"]')) (h >= 3 && full.length >= cells.length * 0.6 && one(tb.textContent).length < full.length * 90 ? noLine : noLine2).push(R);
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
    var pl = function (a) { return a.slice(0, 12).map(function (R) { return [L.filter(function (l) { return l.tb === R.t && l.t; })[0]]; }).filter(function (p) { return p[0]; }); };
    var tr = function (R) { return { i: R.i, x: one(R.t.textContent).slice(0, 80) }; };
    if (noLine.length) F.push({ P: pl(noLine), k: 'table', c: 'lines', t: noLine.length > 1 ? noLine.length + ' tables without grid lines' : 'A table without grid lines', x: [noLine[0].name, '', ''], sure: true, fix: { f: 'gridlines', T: noLine.map(tr) }, n: noLine.length });
    if (noLine2.length) F.push({ P: pl(noLine2), k: 'table', c: 'lines2', t: 'A table without grid lines (it may be only a layout)', x: [noLine2[0].name, '', ''], fix: { f: 'gridlines', T: noLine2.map(tr) }, n: noLine2.length });
    parts.slice(0, 6).forEach(function (R, i) { F.push({ P: pl([R]), k: 'table', c: 'split', t: 'One table cut in two at a page end', x: [R.name, '', ''], sure: !!R.on, fix: { f: 'join', T: [tr(R.prev), tr(R)] }, n: i === 5 ? parts.length - 5 : 1 }); });
    uneven.slice(0, 6).forEach(function (R) { F.push({ P: pl([R]), k: 'table', c: 'uneven', t: R.short + (R.short > 1 ? ' rows have' : ' row has') + ' fewer cells than the table has columns', x: [R.name, '', ''], fix: { f: 'even', T: [tr(R)] }, n: R.short }); });
    blankC.slice(0, 4).forEach(function (R) { F.push({ P: pl([R]), k: 'table', c: 'blankcol', t: 'An empty column', x: [R.name, '', ''], fix: { f: 'dropcol', T: [tr(R)], col: R.col }, n: 1 }); });
    gaps.slice(0, 4).forEach(function (R) { F.push({ P: pl([R]), k: 'table', c: 'serial', t: 'Serial number ' + R.miss.join(', ') + ' is missing: a row may be lost', x: [R.name, '', ''], n: R.miss.length, sev: 2 }); });
    if (boxed.length) F.push({ P: pl(boxed), k: 'table', c: 'boxed', t: 'Ordinary text stands in a table box', x: [boxed[0].name, '', ''], fix: { f: 'unbox', T: boxed.map(tr) }, n: boxed.length });
    // a table that lost its lines: many short lines of figures one under the other
    var run = [], best = null; L.concat([{ t: '', tb: 1 }]).forEach(function (l) { var fig = !l.tb && l.t && l.t.length < 60 && ((l.t.match(/(?:^|\s)[\d,]+(?:\.\d+)?(?:\/-)?(?=\s|$)/g) || []).length >= 3 || (/^[\d,.\/\-\s₹%]+$/.test(l.t) && /\d{3}|\d\.\d\d/.test(l.t))); if (fig) run.push(l); else { if (run.length >= 6 && (!best || run.length > best.length)) best = run; run = []; } });
    if (best) F.push({ P: [[best[0]]], k: 'table', c: 'flat', t: 'Rows of figures without a table: a table may have lost its columns', x: [best.slice(0, 3).map(function (l) { return l.t; }).join(' / ').slice(0, 90), '', ''], n: best.length, sev: 2 });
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
    var head = [], date = [], date2 = [], mid2 = [], toR = [], mid = [], cut = [], cut2 = [], bul = [], gap = 0, gapE = [], gapP = [], mk = [], seenBody = 0, upto = 0;
    var P = L.filter(function (l) { return !l.tb; });
    P.forEach(function (l, i) {
      var nx = P[i + 1], pv = P[i - 1];
      if (l.empty || (!l.t && !l.img)) { if (pv && pv.t && nx && (nx.empty || (!nx.t && !nx.img))) { gap++; gapP.push([pv]); } if (nx && (nx.empty || (!nx.t && !nx.img))) gapE.push(i); return; }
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
    var A = function (c, list, t, sure) { if (list.length) F.push({ P: many(list), k: 'align', c: c, t: t, x: [cutAt(list[0].t, 90), '', ''], sure: sure, fix: { f: 'align', L: list.slice(0, 40).map(function (l) { var r = ref(l); r.a = l.want; return r; }) }, n: list.length }); };
    A('head', head, 'The heading of the letter is not in the centre', true);
    A('date', date, 'The date or office address is not at the right', true);
    A('date2', date2, 'A date stands alone and not at the right', false);
    A('to', toR, '“To” or “Copy to” is not at the left', true);
    A('mid', mid, 'A whole paragraph is ' + (mid[0] && /center/.test(mid[0].al) ? 'centred' : 'set to the right'), true);
    A('mid2', mid2, 'A long paragraph is centred', false);
    if (gap) F.push({ P: gapP.slice(0, 12), k: 'align', c: 'gap', t: 'Several blank lines one after the other', x: ['', '', ''], sure: true, fix: { f: 'gaps' }, n: gap });
    if (bul.length) F.push({ P: many(bul), k: 'align', c: 'bullet', t: 'Bulleted lines are not set in from the margin', x: [cutAt(bul[0].t, 90), '', ''], sure: true, fix: { f: 'bullets', L: bul.slice(0, 80).map(ref) }, n: bul.length });
    [cut, cut2].forEach(function (cut, z) { if (cut.length) F.push({ P: cut.slice(0, 12).map(function (c) { return [c[0], Math.max(0, c[0].t.length - 40), 40]; }), k: 'align', c: z ? 'cut2' : 'cut', t: 'One sentence is broken into two paragraphs', x: ['…' + cut[0][0].t.slice(-46), ' ¶ ', cutAt(cut[0][1].t, 46)], fix: { f: 'joinp', L: cut.slice(0, 40).map(function (c) { return [ref(c[0]), ref(c[1])]; }) }, sure: !z, n: cut.length }); });
    if (mk.length) F.push({ P: many(mk), k: 'align', c: 'marks', t: 'Page number or footer text left in the post', x: [cutAt(mk[0].t, 90), '', ''], fix: { f: 'dropline', L: mk.slice(0, 80).map(ref) }, sure: false, n: mk.length });
  }

  // ---------- list numbers cut off from their lines ----------
  // A scanner reads a list as two columns: first "1. 2. 3.", then the lines they belong to.
  var LONE = /^[(\[]?(\d{1,3}|[a-z]|[ivx]{2,5})\s*[.)\]:,]{0,2}$/, FRONT = /^[(\[]?(\d{1,3}|[a-z]|[ivx]{2,5})\s*[.)\]:]{1,2}\s*(?=\S)/, SIGNS_OFF = /^(?:\(.{3,60}\)\W*$|yours?\s|sd\/|copy\s+(?:to|for)|encl|note\b|\d{1,2}[.)]\s)/i, POSTN = /^(?:(?:asst|assistant|deputy|dy|joint|under|section|director|secretary|addl|additional|senior|sr)\b[\w .&()\-\/,]{0,60})$/i;
  var ROM = { ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12 };
  function rank(m) { return /^\d/.test(m) ? { t: 'n', v: +m } : own(ROM, m) && m.length > 1 ? { t: 'r', v: ROM[m] } : m.length === 1 ? { t: 'a', v: m.charCodeAt(0) - 96 } : null; }
  var TWIN = /^(\(?)(\d{1,3}|[ivxl]{1,6}|[a-z])[).]\s*(?=[^\s\d])/i;
  function twin(x) { if (/^\(?\d{1,3}[.)]/.test(x.m) && /^\d{1,2}(?:\.\d{1,2})+\.?\s+[A-Za-z]/.test(x.s)) return true; var a = x.m && TWIN.exec(x.m + ' x'), b = a && TWIN.exec(x.s), k = function (w) { return /^\d/.test(w) ? 'n' : /^[ivxl]+$/i.test(w) ? 'r' : 'a'; }; return b ? a[1] === b[1] && k(a[2]) === k(b[2]) : !!a && /^\d{6}/.test(x.s); }
  function pair(l) { var m = /^(\(?\w{1,5}[.)]+)\s*(\S.*)$/.exec(l.t || ''); return !!m && !l.tb && twin({ m: m[1], s: m[2] }); }
  function twins(F) {
    F.slice().forEach(function (f) {
      var X = f.sure && f.fix; if (!X || X.f !== 'relist' && X.f !== 'relists') return;
      if (X.f === 'relist') { if (X.I.some(twin)) f.sure = false; return; }
      var bad = X.A.map(function (a) { return a.I.some(twin); }), n = bad.filter(Boolean).length; if (!n) return; if (n === bad.length) { f.sure = false; return; }
      var g = {}, part = function (q, w) { var P = function (Z) { return Z.filter(function (y, i) { return bad[i] === w; }); }; q.fix = { f: 'relists', A: P(X.A) }; q.at = P(f.at); q.n = q.at.length; q.x = [q.fix.A[0].I[0].m, ' \u00b6 ', cutAt(q.fix.A[0].I[0].s, 70)]; };
      Object.keys(f).forEach(function (k) { g[k] = f[k]; }); part(g, true); g.sure = false; part(f, false); F.push(g);
    });
    return F;
  }
  function lone(l) { if (!l || !l.t || l.tb || l.t.length > 7) return null; var m = LONE.exec(l.t); return m && rank(m[1]); }
  function front(l) { if (!l || !l.t || l.tb) return null; var m = FRONT.exec(l.t); if (!m || l.t.length - m[0].length < 3) return null; var r = rank(m[1]); if (r) { r.rest = l.t.slice(m[0].length); r.m = m[0].trim(); } return r; }
  function mark(l) { return l.t.replace(/[\s:,]+$/, '').replace(/^(\w+)$/, '$1.'); }
  function rom1(r) { var v = r.t === 'a' ? { 9: 1, 22: 5, 24: 10 }[r.v] : 0; return v ? { t: 'r', v: v } : null; }   // i, v, x are letters and Roman numbers
  function next(a, b) { if (a.t === b.t && b.v === a.v + 1) return true; var x = rom1(a) || a, y = rom1(b) || b; return x.t === 'r' && y.t === 'r' && y.v === x.v + 1; }
  function numbers(L, F) {
    var P = L.filter(function (l) { return l.t || l.img || l.tb; }), i = 0, one1 = [];
    while (i < P.length) {
      var r = lone(P[i]); if (!r) { i++; continue; }
      var j = i, A = [r]; while (j + 1 < P.length) { var q = lone(P[j + 1]); if (!q || !next(A[A.length - 1], q)) break; A.push(q); j++; }
      if (A.length === 1) { one1.push(i); i++; continue; }
      var before = null; for (var b = i - 1; b >= 0 && b > i - 14 && !before; b--) { var z = front(P[b]); if (z && z.t === r.t && z.v === r.v - 1) before = z; }
      if (r.v !== 1 && !before && !(r.t === 'r' && r.v === 2)) { i = j + 1; continue; }
      // the lines after them; the first ones may still carry the last numbers of the column
      var T = [], n = A.length, k = j + 1, emb = 0, stop = '', last = A[A.length - 1].v;
      for (; k < P.length && T.length < n + 30; k++) {
        var l = P[k], f = front(l); if (l.tb || !l.t) { stop = 'x'; break; } if (lone(l)) { stop = 'n'; break; }
        if (f && f.t === r.t && f.v === last + 1 + emb && T.length === emb) { emb++; T.push({ l: l, s: f.rest, m: f.m }); continue; }
        if (SIGNS_OFF.test(l.t)) { stop = 's'; break; }
        T.push({ l: l, s: l.t });
      }
      if (k >= P.length) stop = 'e';
      var m = n + emb, exact = T.length === m && T.every(function (x) { return x.s.length > 2 && /^["“‘]?[A-Za-z\u0900-\u097f][^ ]?[^)]/.test(x.s); });
      if (emb && emb === T.length) { i = k; continue; }
      if (T.length < 2 || /^(?:year|page|sl|s\.?\s*no|col)/i.test(T[0].s)) { i = j + 1; continue; }
      var N = P.slice(i, j + 1), fx = null; N = N.map(mark).concat(T.slice(0, emb).map(function (x) { return x.m; }));
      if (exact) fx = { f: 'relist', w: P[i].w0, R: P.slice(i, k).map(function (l) { return bare(l.t); }).join(''), I: T.map(function (x, q) { return { m: N[q], s: x.s }; }) };
      F.push({ k: 'align', c: 'nums', t: 'The numbers of a list stand apart from their lines', x: [N.slice(0, 3).join(' ') + (N.length > 3 ? ' … ' + N[N.length - 1] : ''), ' ¶ ', cutAt(T[0].s, 70)], sure: exact && m > 2 && !T.some(function (x) { return /[\/,&-]$|\b(?:and|of|the|to|for|in|or)$/i.test(x.s) || /^[a-z]/.test(x.s); }) && !T.some(function (x) { return POSTN.test(x.s) && x.s === T[0].s && /^assistant director/i.test(x.s); }), fix: fx, n: m, N: N, lone: n, P: [[P[i]]], at: [P[i].ix, P[k - 1].ix] }); if (!fx) delete F[F.length - 1].fix;
      i = k;
    }
    // "5." above "(a) …": the number belongs before the first sub-item
    var under = function (nx, r, l) { var f = front(nx); return !!f && f.v === 1 && /^[(\[]/.test(nx.t) && !/^[(\[]/.test(l.t.trim()) || !!f && f.v === 1 && f.t !== r.t && /^[(\[]/.test(nx.t); };
    // one number alone, its line right below: only where the numbers before or after it show that it is a list
    var pnum = {}, sh = {}; P.forEach(function (l, i) { if (!l.t || l.tb) return; var m = /^\s*([(\[]?)\s*(\d{1,3})\s*([)\]]?)\s*$/.exec(l.t); if (!m || !m[1] && m[3]) return; var k = m[1] + '#' + m[3]; (sh[k] = sh[k] || []).push([i, +m[2]]); });
    Object.keys(sh).forEach(function (k) { var c = [], g = []; sh[k].forEach(function (x) { var z = c[c.length - 1]; if (!z || x[1] > z[1] && x[1] - z[1] < 4) { if (z) g.push(x[0] - z[0]); c.push(x); } }); if (c.length > 3 && g.sort(function (a, b) { return a - b; })[g.length >> 1] > 11) c.forEach(function (x) { pnum[x[0]] = 1; }); });
    var maybe = [], ok = one1.filter(function (i) { if (pnum[i] || P[i + 1] && /^(?:(?:OFFICE MEMORANDUM|NOTIFICATION|RESOLUTION|CORRIGENDUM|ADDENDUM|CIRCULAR)\W*$|S(?:l|r)?\.? ?No\b|Subject\s*[:-])/i.test(P[i + 1].t) || P[i - 1] && /\bGI\/\d{2,4}$/.test(P[i - 1].t)) return false; var r = lone(P[i]), nx = P[i + 1], pv = P[i - 1]; if (!nx || !nx.t || nx.tb || nx.img || (front(nx) && !under(nx, r, P[i])) || lone(nx) || nx.t.length < 4 || !/^["“(]?[A-Z\u0900-\u097f]/.test(front(nx) ? front(nx).rest || '' : nx.t) || SIGNS_OFF.test(nx.t) || r.t === 'a' && r.v > 12 && !rom1(r)) return false; if (pv && pv.t && !pv.tb && pv.t.length < 60 && /^[\d.,\/\s-]+$/.test(pv.t)) return false; if (P[i + 2] && P[i + 2].t && /^[\d.,\/\s-]+$/.test(P[i + 2].t) && !lone(P[i + 2])) return false;
      for (var d = -1; d < 2; d += 2) for (var q = 1, seen = 0; q < 40 && seen < 14; q++) { var l = P[i + d * q]; if (!l) break; if (!l.t) continue; seen++; var z = front(l) || lone(l); if (z && (d > 0 ? next(r, z) : next(z, r))) return true; if (l.tb) break; } if (/[.)\]]\s*$/.test(P[i].t) && r.v > 0 && nx.t.length > 12 && !/^(?:F\. ?)?No[. ]/i.test(nx.t)) maybe.push(i); return false; });
    var firm = {}; ok.forEach(function (i) {
      var r = lone(P[i]), a = null, b = null, q, l, z; if (!/\W$/.test(P[i].t)) return;
      for (q = i - 1; q >= 0 && q > i - 60; q--) { l = P[q]; if (!l.t) continue; if (l.tb) break; z = front(l); if (z && z.t === r.t) { a = z; break; } z = lone(l); if (z && z.t === r.t) { if (!firm[q]) return; a = z; break; } }
      for (q = i + 2; q < P.length && q < i + 60; q++) { l = P[q]; if (!l.t) continue; if (l.tb) break; z = front(l) || lone(l); if (z && z.t === r.t) { b = z; break; } }
      if (!b || !next(r, b)) return; if (a ? !next(a, r) : !(r.v === 2 && !lone(l) && P[i - 1] && String(P[i - 1].t).length > 60)) return; firm[i] = 1; });
    [ok.filter(function (i) { return firm[i]; }), ok.filter(function (i) { return !firm[i] && /\W$/.test(P[i].t); }), ok.filter(function (i) { return !/\W$/.test(P[i].t); }), maybe].forEach(function (ok, kind) { var plain = kind === 2;
      if (ok.length) F.push({ k: 'align', c: plain ? 'num12' : 'num1', t: 'A list number stands alone above its line', x: [P[ok[0]].t, ' ¶ ', cutAt(P[ok[0] + 1].t, 70)], may: kind === 3, sure: !kind || kind === 1 && ok.length > 1, n: Math.min(80, ok.length), at: ok.slice(0, 80).map(function (i) { return P[i].ix; }), P: many(ok.map(function (i) { return P[i]; })), fix: { f: 'relists', A: ok.slice(0, 80).map(function (i) { return { w: P[i].w0, R: bare(P[i].t) + bare(P[i + 1].t), I: [{ m: mark(P[i]), s: P[i + 1].t }] }; }) } });
    });
  }
  function joins(a, b) { var x = /([a-z']+),?$/.exec(a), y = /^[a-z']+/.exec(b); return !!x && !!y && known(x[1]) && known(y[0]); }

  // ---------- one post ----------
  var stage = null;
  function room() { if (stage && stage.isConnected) return stage; stage = D.createElement('div'); stage.setAttribute('aria-hidden', 'true'); stage.setAttribute('data-rl-jumpnav', 'x'); stage.style.cssText = 'position:absolute;left:-20000px;top:0;width:760px;visibility:hidden;contain:layout style;pointer-events:none'; D.body.appendChild(stage); return stage; }
  function nth(L) { var c = {}; L.forEach(function (l) { var k = l.t.slice(0, 160); l.nth = own(c, k) ? ++c[k] : (c[k] = 0); }); return L; }
  // Where a finding stands, written down as the letters before it, itself and after it: the same place is found again in
  // the open ruling and in the stored text, whatever the spaces and line breaks are
  function places(L, F) {
    var all = '', at = []; L.forEach(function (l) { at[l.ix] = all.length; all += bare(l.t); });
    F.ctx = function (l, a, len) { var t = l.t, s = at[l.ix] + bare(t.slice(0, a || 0)).length, w = len ? bare(t.substr(a, len)) : bare(t).slice(0, 80), e = s + w.length; return [all.slice(Math.max(0, s - 46), s), w, all.slice(e, e + 46), Math.min(46, len ? bare(t.slice(0, a || 0)).length : 0)]; };
    F.forEach(function (f) { if (f.O) f.O = f.O.map(function (o) { return [o[0], o[1], around(o[2], o[3][1], o[3][2]), F.ctx(o[3][0], o[3][1], o[3][2]), o[4]]; }); if (f.P) { var P = f.P.filter(function (p) { return p[0] && p[0].t; }); f.g = P.slice(0, 12).map(function (p) { return F.ctx(p[0], p[1], p[2]); }); if (!f.fix && P.length === 1 && f.k !== 'table' && f.c !== 'nums' && P[0][0].t.length < 300 && !P[0][0].tb) { f.raw = P[0][0].t; var s = at[P[0][0].ix]; f.g = [[all.slice(Math.max(0, s - 46), s), bare(f.raw), all.slice(s + bare(f.raw).length, s + bare(f.raw).length + 46), 0]]; } delete f.P; } });
    F.all = all;
  }
  // rec = { html, text }: what is stored. Gives the findings on the post as readers see it.
  function check(rec, opt) {
    here = {}; if (opt && opt.ok) opt.ok.forEach(function (w) { here[w] = 1; });
    var F = [], R = room(), box = D.createElement('div'), html = String(rec.html || '').replace(/(<img\b[^>]*?\bsrc\s*=\s*)(["'])data:image\/[^"']*\2/gi, '$1$2data:image/gif;base64,R0lGODlhAQABAAAAACw=$2');
    var exact = /data-rl-exact|data-rl-scan/.test(html);
    box.innerHTML = API.paper(html, rec.text || ''); R.textContent = ''; R.appendChild(box);
    try {
      box.querySelectorAll('div').forEach(function (d) { if (d.childNodes.length === 1 && /^Links in this document$/.test(one(d.textContent)) && d.parentElement) d.parentElement.remove(); });
      try { if (W.RLRead && W.RLRead.light) W.RLRead.light(box); } catch (e) {}
      var L = nth(lines(box)), inf = {}; var sum0 = 0; L.forEach(function (l, i) { l.ix = i; l.w0 = sum0; sum0 += bare(l.t).length; });
      inf.w = spelling(L, F); fonts(L, box, F, exact); inf.t = tables(L, box, F, exact); alignment(L, F, exact, inf.w); numbers(L, F); twins(F); places(L, F);
      F.pairs = L.filter(pair).length; F.lines = L.length; F.words = inf.w.all; F.tables = inf.t; if (opt && opt.keep) F.L = L;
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
    var c = {}, all = ''; texts(root).forEach(function (n) { all += n.nodeValue + ' '; }); var n1 = new Uint32Array(65536), u = [], ba = bare(all); for (var i = 0; i < ba.length; i++) { var y = ba.charCodeAt(i); if (!n1[y]++) u.push(y); } u.forEach(function (y) { c[String.fromCharCode(y)] = n1[y]; });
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
  // Every letter of a post with the place where it stands; spaces and line breaks do not count
  var GAP = /[\s\u00a0\u200b-\u200d\u2060\ufeff\u00ad]/;
  function ink(root, live) {
    var N = texts(root), s = '', a = [], b = []; if (live) N = N.filter(function (n) { return !n.parentElement.closest('[data-rl-jumpnav],[data-rl-formbar],[data-rl-fitbar],[data-rl-jump],[data-rl-anchor-btn],button,[hidden]'); });
    var P = []; N.forEach(function (n, i) { var v = n.nodeValue, from = -1; for (var j = 0; j < v.length; j++) { var x = v.charCodeAt(j), g = x === 32 || x < 14 || x === 160 || x > 172 && (x === 173 || x > 5759) && GAP.test(v[j]); if (g) { if (from >= 0) { P.push(v.slice(from, j)); from = -1; } } else { if (from < 0) from = j; a.push(i); b.push(j); } } if (from >= 0) P.push(v.slice(from)); }); s = P.join(''); return { N: N, s: s, a: a, b: b };
  }
  // Finds a place by its neighbours. For a correction it must be the only one of its kind.
  function seek(K, g, loose) {
    var T = [[g[0], g[2]], [g[0].slice(-26), g[2].slice(0, 26)], [g[0].slice(-26), ''], ['', g[2].slice(0, 26)]]; if (loose) T.push(['', '']);
    for (var i = 0; i < T.length; i++) { var t = T[i][0] + g[1] + T[i][1]; if (t.length < (loose ? 3 : g[1].length + 9)) continue; var p = K.s.indexOf(t); if (p < 0) continue; if (!loose && K.s.indexOf(t, p + 1) >= 0) return null; return [p + T[i][0].length, p + T[i][0].length + g[1].length]; }
    return null;
  }
  function blk(n) { for (var x = n.parentElement; x; x = x.parentElement) if (BLK.test(x.nodeName)) return x; return null; }
  function put(S, g, to) {   // puts "to" where g[1] stands
    var K = S.K || (S.K = ink(S.r)), p = seek(K, g); if (!p) return 0; S.K = null; var raw, n1, n2, v, s = p[0], e = p[1] - 1;
    if (!g[1]) { if (!s) return 0; n1 = K.N[K.a[s - 1]]; v = n1.nodeValue; e = K.b[s - 1] + 1; n1.nodeValue = v.slice(0, e) + ' ' + to + (/^\s|^$/.test(v.slice(e)) ? '' : ' ') + v.slice(e); raw = ''; }
    else {
      n1 = K.N[K.a[s]]; n2 = K.N[K.a[e]]; if (blk(n1) !== blk(n2)) return 0; v = n1.nodeValue;
      if (n1 === n2) { raw = v.slice(K.b[s], K.b[e] + 1); n1.nodeValue = v.slice(0, K.b[s]) + to + v.slice(K.b[e] + 1); }
      else { raw = v.slice(K.b[s]); n1.nodeValue = v.slice(0, K.b[s]) + to; for (var i = K.a[s] + 1; i < K.a[e]; i++) { raw += K.N[i].nodeValue; K.N[i].nodeValue = ''; } raw += n2.nodeValue.slice(0, K.b[e] + 1); n2.nodeValue = n2.nodeValue.slice(K.b[e] + 1); }
      if (!to) n1.nodeValue = n1.nodeValue.replace(/ {2,}/g, ' ');
    }
    S.rec.out += raw; S.rec.add += to; if (/\d/.test(raw + to)) S.rec.num = 1; return 1;
  }
  function said2(I) { return I.map(function (x) { return (x.m ? x.m + ' ' : '') + x.s; }); }
  // Puts the numbers of a list back in front of their lines
  function nearest(s, R, w) { var A = [], p = s.indexOf(R); while (p >= 0) { A.push(p); p = s.indexOf(R, p + 1); } if (A.length < 2) return A.length ? A[0] : -1; if (!(w >= 0)) return -1; A.sort(function (x, y) { return Math.abs(x - w) - Math.abs(y - w); }); return Math.abs(A[0] - w) * 2 < Math.abs(A[1] - w) ? A[0] : -1; }
  function relist(S, f) {
    var R = f.R, K0 = S.K || ink(S.r), K = K0; S.K = null; if (S.r.firstElementChild && K.s.indexOf(R) < 0) { var fu = S.L().filter(function (l) { return l.t && !l.tb && !(l.of > 1) && /^[-–—]\s*\d{1,3}\s*[-–—]$/.test(l.t.trim()) && l.el !== S.r; }).filter(function (l) { var q = K.s.indexOf(R.slice(0, 3)), b = bare(l.t), z = K.s.indexOf(b); while (z >= 0) { var T0 = K.s.slice(0, z) + K.s.slice(z + b.length), w = T0.indexOf(R); if (w >= 0 && w < z && w + R.length > z) return true; z = K.s.indexOf(b, z + 1); } return false; })[0]; if (fu) { S.rec.out += bare(fu.t); fu.el.remove(); S.fresh(); K = ink(S.r); } }
    // stray marks the app does not show (a lone "345", "-2-") standing among the numbers
    if (K.s.indexOf(R) < 0) {
      var stray = function (t) { return /^(?:[-–—]\s*\d{1,3}\s*[-–—]|\d{1,6}|[^\w\u0900-\u097f]{1,4})$/.test(t.trim()); }, el1 = !!S.r.firstElementChild, LL = el1 ? S.L().filter(function (l) { return l.t; }) : S.r.textContent.split('\n').map(function (t) { return { t: t }; }), ju = function (l) { return stray(l.t) && (!el1 || !l.tb && !(l.of > 1) && l.el !== S.r); }, pos = [], T0 = '';
      LL.forEach(function (l) { pos.push(T0.length); if (!ju(l)) T0 += bare(l.t); }); var w0 = T0.indexOf(R), gone = LL.filter(function (l, i) { return w0 >= 0 && ju(l) && pos[i] > w0 && pos[i] < w0 + R.length; });
      if (gone.length && gone.length < 8) { gone.forEach(function (l) { S.rec.out += bare(l.t); if (el1) l.el.remove(); }); if (!el1) S.r.textContent = LL.filter(function (l) { return gone.indexOf(l) < 0; }).map(function (l) { return l.t; }).join('\n'); if (S.fresh) S.fresh(); K = ink(S.r); }
    }
    // lines the app leaves out when it shows a post ("Page 2 of 9", "-Continued-", a heading repeated on every page) standing in the middle of it
    if (K.s.indexOf(R) < 0) {
      var L4 = S.r.firstElementChild ? S.L().filter(function (l) { return l.t; }) : S.r.textContent.split('\n').map(function (t) { return { t: t }; }), core = function (t) { return bare(t).replace(/\d+/g, '#').toLowerCase(); }, cn = {}, hit4 = [], el4 = !!S.r.firstElementChild;
      L4.forEach(function (l) { var c = core(l.t); cn[c] = (cn[c] || 0) + 1; });
      var ju4 = function (l) { var t = l.t.trim(); return t.length < 100 && (!el4 || !l.tb && !(l.of > 1) && l.el !== S.r && !l.img) && (/^(?:page\s*(?:no\.?)?\s*)?[-–—]?\s*\d{1,4}\s*(?:(?:of|\/)\s*\d{1,4})?\s*[-–—]?$/i.test(t) || /^[-–—.\s]*cont(?:inue|in|)d?\b[-–—.\s\d\/]*$/i.test(t) || /^[^\w\u0900-\u097f]{1,6}$/.test(t) || cn[core(t)] > 2 && core(t).length > 11); };
      var B4 = L4.map(function (l) { return bare(l.t); }), go4 = function (y, pos4, skip) { for (; y < L4.length; y++) { var x = B4[y]; if (!x) continue; var yes = R.substr(pos4, x.length) === x, may = pos4 > 0 && skip.length < 9 && ju4(L4[y]); if (yes && pos4 + x.length >= R.length) return skip; if (yes && may) return go4(y + 1, pos4 + x.length, skip) || go4(y + 1, pos4, skip.concat(L4[y])); if (yes) pos4 += x.length; else if (may) skip = skip.concat(L4[y]); else return null; } return null; };
      L4.forEach(function (l0, i) { if (!B4[i] || R.indexOf(B4[i]) !== 0) return; var g4 = go4(i, 0, []); if (g4 && g4.length) hit4.push(g4); });
      if (hit4.length === 1) { hit4[0].forEach(function (l) { S.rec.out += bare(l.t); if (el4) l.el.remove(); }); S.rec.num = 1; if (!el4) S.r.textContent = L4.filter(function (l) { return hit4[0].indexOf(l) < 0; }).map(function (l) { return l.t; }).join('\n'); if (S.fresh) S.fresh(); K = ink(S.r); }
    }
    if (K.s.indexOf(R) < 0 && R.length > 20) {
      var L2 = S.r.firstElementChild ? S.L().filter(function (l) { return l.t; }) : S.r.textContent.split('\n').map(function (t) { return { t: t }; }), A2 = [], sum2 = R.split('').sort().join(''), at2 = 0, hit2 = []; L2.forEach(function (l) { var x = bare(l.t); if (x) { A2.push([at2, x]); at2 += x.length; } });
      if (A2.map(function (x) { return x[1]; }).join('') === K.s) { A2.forEach(function (x, i) { var n = 0; for (var y = i; y < A2.length && n < R.length; y++) n += A2[y][1].length; if (n === R.length && y - i > 1) { var w = K.s.substr(x[0], n); if (w.split('').sort().join('') === sum2) hit2.push(w); } }); if (hit2.length === 1) R = hit2[0]; }
    }
    var p = nearest(K.s, R, f.w), e = p + R.length - 1, T = said2(f.I); if (p < 0 || !R) { S.K = K; return 0; }
    var sum = function (t) { return bare(t).replace(/[.]/g, '').split('').sort().join(''); }; if (!f.src && sum(R) !== sum(T.join(''))) return 0;
    if (!S.r.firstElementChild) { var n = K.N[K.a[p]]; if (n !== K.N[K.a[e]]) return 0; var v = n.nodeValue; S.rec.out += v.slice(K.b[p], K.b[e] + 1); S.rec.add += T.join('\n'); S.rec.num = 1; n.nodeValue = v.slice(0, K.b[p]) + T.join('\n') + v.slice(K.b[e] + 1); return 1; }
    for (var go = 0, E; go < 2; go++) {
      E = []; var many1 = 0, first = K.N[K.a[p]], last = K.N[K.a[e]], on = false; S.L().forEach(function (l) { if (l.nodes.indexOf(first) >= 0) on = true; if (on && l.t) { if (l.of > 1) many1 = 1; var el5 = l.el; while (el5.nodeName === 'SPAN' && el5.parentElement && el5.parentElement !== S.r && bare(el5.parentElement.textContent) === bare(el5.textContent)) el5 = el5.parentElement; if (E.indexOf(el5) < 0) E.push(el5); if (l.tb || l.img) E.bad = 1; } if (l.nodes.indexOf(last) >= 0) on = false; });
      if (!many1) break; if (go) return 0; E.forEach(function (x) { alone(x); }); S.fresh(); K = ink(S.r); p = nearest(K.s, R, f.w); e = p + R.length - 1; if (p < 0) return 0;
    }
    if (E.bad || !E.length || E.some(function (x) { return x === S.r || !/^(?:P|DIV|H[1-6])$/.test(x.nodeName) || x.querySelector('table,img,hr,ul,ol,p,div'); }) || bare(E.map(function (x) { return x.textContent; }).join('')) !== R) return 0;
    var doc = E[0].ownerDocument, par = E[0].parentNode, spot = E[0], long = T.some(function (t) { return t.length > 260; });
    S.rec.out += R; S.rec.add += T.join(''); S.rec.num = 1;
    var tpl = E.filter(function (x) { return bare(x.textContent).length > 12; })[0] || E[E.length - 1], used = [];
    f.I.forEach(function (x, i) {
      var o = E.filter(function (q) { return used.indexOf(q) < 0 && bare(q.textContent) === bare(x.s); })[0], n = (o || E.filter(function (q) { return bare(q.textContent).length > 12 && bare(q.textContent).indexOf(bare(x.s)) >= 0; })[0] || tpl).cloneNode(false); n.removeAttribute('id');
      if (o) { used.push(o); while (o.firstChild) n.appendChild(o.firstChild); if (x.m) n.insertBefore(doc.createTextNode(x.m + ' '), n.firstChild); } else n.textContent = T[i];
      if (x.al) { n.style.setProperty('text-align', x.al); n.setAttribute('data-rl-ua', '1'); n.style.textIndent = ''; n.style.paddingLeft = ''; } else if (f.src && !x.m && f.I.length > 1) { n.style.textIndent = ''; n.style.paddingLeft = ''; } if (f.I.length > 1 && !long && x.m) { n.style.setProperty('text-align', 'left'); n.setAttribute('data-rl-ua', '1'); n.style.paddingLeft = '2.2em'; n.style.textIndent = '-2.2em'; n.style.marginTop = '0'; n.style.marginBottom = '2px'; n.style.lineHeight = ''; }
      par.insertBefore(n, spot);
    });
    E.forEach(function (x) { x.remove(); }); S.fresh(); return 1;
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
    puts: function (S, f) { var n = 0; f.A.forEach(function (x) { n += put(S, x.g, x.to); }); return n; },
    relist: relist,
    addp: function (S, f) { var K = S.K || (S.K = ink(S.r)), p = seek(K, f.g); if (!p) return 0; S.K = null; if (!S.r.firstElementChild) { var n = K.N[K.a[p[1] - 1]], v = n.nodeValue, q = v.indexOf('\n', K.b[p[1] - 1]); if (q < 0) q = v.length; n.nodeValue = v.slice(0, q) + '\n' + f.s + v.slice(q); } else { var b = blk(K.N[K.a[p[1] - 1]]); if (!b || b === S.r) return 0; var t = b.closest('table'); while (t && t.parentElement.closest('table')) t = t.parentElement.closest('table'); if (t) { b = t; if (b.parentElement.hasAttribute('data-rl-tblwrap')) b = b.parentElement; } var o = b.ownerDocument.createElement(t || b.nodeName === 'LI' ? 'p' : b.nodeName); if (!t && b.getAttribute('style')) o.setAttribute('style', b.getAttribute('style')); if (b.nodeName === 'LI') b = b.parentElement; o.textContent = f.s; b.parentNode.insertBefore(o, b.nextSibling); } S.rec.add += f.s; S.rec.num = 1; return 1; },
    relists: function (S, f) { var n = 0, z = []; f.A.forEach(function (x, i) { var k = relist(S, x); if (k) n += k; else z.push(i); }); if (n && z.length) S.rec.lost = z; return n; },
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
  var TEXTONLY = { word: 1, signs: 1, dropsigns: 1, puts: 1, relist: 1, relists: 1, addp: 1 };
  function key(f) { return f.k + '.' + f.c + '|' + (f.w || '') + '|' + (f.fix && f.fix.T ? f.fix.T.map(function (t) { return t.x; }).join('/') : (f.x || []).join('')).slice(0, 170); }
  function count(F) { var c = {}; F.forEach(function (f) { if (f.low) return; var k = f.k + '.' + f.c.replace(/2$/, ''); c[k] = (c[k] || 0) + f.n; }); return c; }
  // Makes the chosen corrections on a copy. Gives { html, text, did: [findings], no: [[finding, why]] }
  // Picks with own (typed by the administrator) or src (read in the original file) need not be found again by the check
  function mend(rec0, pick) {
    var cur = { html: String(rec0.html || ''), text: String(rec0.text || '') }, F = check(cur), did = [], no = [], want = {};
    pick.forEach(function (f) { want[key(f)] = f; });
    var todo = F.filter(function (f) { return f.fix && own(want, key(f)) && !want[key(f)].own && !want[key(f)].src; }).concat(pick.filter(function (f) { return f.fix && (f.own || f.src); })), there = {}; todo.forEach(function (f) { there[key(f)] = 1; });
    pick.forEach(function (f) { if (!own(there, key(f))) no.push([f, 'it is no longer in the post']); });
    // lists first: a word inside a list that is set up again from the file is right already
    var prio = function (f) { return f.fix.f === 'relist' ? 0 : f.fix.f === 'relists' ? 1 : 2; }; todo = todo.map(function (f, i) { return [prio(f), i, f]; }).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).map(function (x) { return x[2]; });
    function inList(f, list) { var w = f.fix.f === 'word' ? bare(f.fix.from) : f.fix.f === 'puts' ? bare(f.fix.A[0].g[1]) : ''; return !!w && list.some(function (r) { return r.fix.f === 'relist' && r.fix.src && r.fix.R.indexOf(w) >= 0; }); }
    function make(c, list) {
      var out = { html: c.html, text: c.text, miss: [], part: [] }, N = 0;
      if (c.html) {
        var S = { r: open(c.html), rec: null, _L: null }; S.L = function () { return S._L || (S._L = nth(lines(S.r))); }; S.fresh = function () { S._L = null; }; var b = tally(S.r);
        for (var i = 0; i < list.length; i++) { S.rec = { out: '', add: '', tr: 0, td: 0, tb: 0 }; var n = 0, was = S.K; n = DO[list[i].fix.f](S, list[i].fix); if (!n && was && S.K === was) { if (inList(list[i], list)) continue; if (list.length === 1) return { bad: 'the place was not found in the stored text', at: i }; out.miss.push(i); continue; } S.fresh(); S.K = null; var z1 = tally(S.r), w = same(b, z1, S.rec); if (w) return { bad: w, at: i }; b = z1; if (!n) { if (inList(list[i], list)) continue; if (list.length === 1) return { bad: 'the place was not found in the stored text', at: i }; out.miss.push(i); continue; } if (S.rec.lost) out.part.push([i, S.rec.lost]); N += n; }
        out.html = S.r.innerHTML;
      } else if (!list.every(function (f) { return TEXTONLY[f.fix.f]; })) return { bad: 'the post is stored without a layout' };
      if (c.text) { var T = open(''); T.textContent = c.text; var ST = { r: T }; list.forEach(function (f, i) { if (!TEXTONLY[f.fix.f] || out.miss.indexOf(i) >= 0) return; ST.rec = { out: '', add: '' }; var n = DO[f.fix.f](ST, f.fix); if (!/^(?:relists?|puts|addp)$/.test(f.fix.f)) ST.K = null; N += n; }); out.text = T.textContent; if (!c.html && out.text === c.text) return { bad: 'the place was not found in the stored text' }; }
      // the post, looked at once more as readers see it
      var G = check(out), a = count(F), z = count(G), sg = list.some(function (f) { return f.fix.f === 'signs'; }), worse = Object.keys(z).filter(function (k) { return z[k] > (a[k] || 0) && !(sg && k === 'align.bullet') && k !== 'spell.word' && !(k === 'align.nums' && list.some(function (f) { return /^relist/.test(f.fix.f); })) && !(k === 'align.cut' && list.every(function (f) { return /^(word|puts)$/.test(f.fix.f); })); })[0], left = {}; G.forEach(function (f) { left[key(f)] = 1; });
      if (worse && !(list.every(function (f) { return f.own; }))) return { bad: 'something else in the post would go wrong', why: worse };
      if (list.some(function (f) { return !f.own && !f.src && own(left, key(f)) && z[f.k + '.' + f.c.replace(/2$/, '')] >= a[f.k + '.' + f.c.replace(/2$/, '')]; })) return { bad: 'it did not help' };
      if (G.words < F.words * 0.97 - 6 * list.length && !list.every(function (f) { return f.own === 2; })) return { bad: 'words would be lost' };
      if (G.pairs > (F.pairs || 0) && !list.every(function (f) { return f.own; })) return { bad: 'two numbers would stand before one line' };
      out.F = G; return out;
    }
    if (!todo.length) return { html: cur.html, text: cur.text, did: did, no: no, F: F };
    var group = function (f) { return f.fix.f === 'relists' && f.fix.A.length > 1; };
    function piece(f, i) { var g = {}, a = f.fix.A[i]; Object.keys(f).forEach(function (k) { g[k] = f[k]; }); g.fix = { f: 'relists', A: [a] }; g.n = 1; g.at = [f.at[i]]; g.x = [a.I[0].m, ' ¶ ', cutAt(a.I[0].s, 70)]; return g; }
    function single(f, p) {
      if (group(f)) return settle(f.fix.A.map(function (a, i) { return piece(f, i); }));
      if (inList(f, did)) did.push(f); else no.push([f, p.bad, p.why]);
    }
    // all together; those whose place is not there are tried again after the others; otherwise the two halves one after the other
    function settle(q) {
      var late = [], p;
      while (q.length) {
        p = make(cur, q); if (!p.bad) { cur = { html: p.html, text: p.text }; F = p.F; did = did.concat(q.filter(function (f, i) { return p.miss.indexOf(i) < 0; })); p.miss.forEach(function (i) { if (group(q[i])) q[i].fix.A.forEach(function (a, k) { late.push(piece(q[i], k)); }); else late.push(q[i]); }); p.part.forEach(function (z) { z[1].forEach(function (k) { late.push(piece(q[z[0]], k)); }); }); break; }
        if (q.length === 1) { single(q[0], p); return; }
        if (p.at >= 0) { late.push(q[p.at]); q = q.slice(0, p.at).concat(q.slice(p.at + 1)); continue; }
        settle(q.slice(0, q.length >> 1)); settle(q.slice(q.length >> 1)); break;
      }
      late.forEach(function (f) { settle([f]); });
    }
    settle(todo);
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
    }).then(function () { var F = again(id, { html: res.html, text: res.text }, res.did); keep(id, F); return { did: res.did, no: res.no, F: F }; });
  }
  // The check once more; what the reading of the original file showed stays, as far as it still stands in the post
  function again(id, rec, did) {
    var old = (R && R[id]) || [], rd = old.filter(function (f) { return f.c === 'read'; })[0]; if (!rd) return check(rec);
    var F = check(rec, { ok: rd.ok }), done = {}; did.forEach(function (f) { done[key(f)] = 1; });
    old.forEach(function (f) { if (!f.src || own(done, key(f)) || !f.g || !f.g.length) return; if (f.c === 'nums') { var n = F.filter(function (q) { return q.c === 'nums' && q.x[0] === f.x[0]; })[0]; if (n) F[F.indexOf(n)] = f; return; } var g = f.g[0]; if (F.all.indexOf(g[0].slice(-26) + g[1] + g[2].slice(0, 26)) >= 0) F.push(f); });
    F.push(rd); return F;
  }
  function undo(id) {
    var old, how; return dbDo('undo', 'readonly', function (s) { return s.get(id); }).then(function (u) { if (!u) throw new Error('No earlier copy is kept on this device.'); old = u; return stored(id); }).then(function (c) { how = c.via === 'ov' || !old.html ? 'ov' : 'doc'; return write(id, c, old); }).then(told).then(function () { return stored(id, how); })
      .then(function (b) { app().saved(id, { html: b.html, text: b.text }, b.via === 'ov' ? b.ov : null); return dbDo('undo', 'readwrite', function (s) { return s.delete(id); }).then(function () { delete UN[id]; return load(); }).then(function () { var F = again(id, b, []); keep(id, F); return F; }); });
  }

  // ══════════ What was found ══════════
  var R = null, UN = {}, meta = {}, getR = null;   // R: id → findings
  try { JSON.parse(localStorage.getItem('rl_check_right') || '[]').forEach(function (w) { mine[w] = 1; }); } catch (x) {}
  function slim(F) { return Array.prototype.map.call(F, function (f) { return f; }); }
  function keep(id, F) { if (!R) R = {}; R[id] = slim(F); dbDo('found', 'readwrite', function (s) { return s.put(R[id], id); }); }
  function recall() { return getR || (getR = dbDo('found', 'readonly', function (s) { return s.getAllKeys(); }).then(function (K) { return dbDo('found', 'readonly', function (s) { return s.getAll(); }).then(function (V) { R = R || {}; (K || []).forEach(function (k, i) { if (!own(R, k)) R[k] = V[i]; }); meta = R._ || {}; delete R._; return dbDo('undo', 'readonly', function (s) { return s.getAllKeys(); }); }).then(function (U) { (U || []).forEach(function (k) { UN[k] = 1; }); paint(); }); })); }
  function right(w) { mine[w] = 1; try { localStorage.setItem('rl_check_right', JSON.stringify(Object.keys(mine))); } catch (x) {} Object.keys(R || {}).forEach(function (id) { var ch = 0; R[id] = R[id].filter(function (f) { if (f.c === 'odd' && f.W && (f.W.indexOf(w) >= 0 || (f.O || []).some(function (o) { return o[0] === w; }))) { f.W = f.W.filter(function (x) { return x !== w; }); f.n = f.W.length; if (f.O) f.O = f.O.filter(function (o) { return o[0] !== w; }); if (V.odd[id] === w) V.odd[id] = ''; f.t = f.n + (f.n > 1 ? ' words' : ' word') + ' not in the word list (often names)'; ch = 1; return f.n; } if (f.c === 'word' && f.w && f.w.toLowerCase() === w) { ch = 1; return false; } return true; }); if (ch) dbDo('found', 'readwrite', function (s) { return s.put(R[id], id); }); }); paint(); }

  // ---------- checking many ----------
  var job = null, KIND = { spell: 'Spelling', font: 'Fonts', table: 'Tables', align: 'Alignment' };
  var V = { cat: '', k: '', sure: false, open: {}, n: 30, tick: {}, msg: {}, busy: {}, note: '', typed: {}, odd: {}, two: {}, fixed: {}, whole: {}, more: {} };
  function checkAll() {
    var A = app(), by = {}, ids = A.all().filter(function (x) { return !V.cat || A.info(x).cat === V.cat; }).map(function (x) { return x.id; });
    var J = job = { what: 'check', on: true, at: 0, of: ids.length, bad: 0, none: 0, now: 'Fetching the word list…' }, few = ids.length <= 120, ov = {}, jobs = []; V.note = ''; paint();
    var has = function (o) { return o && (bare(String(o.html || '').replace(/<[^>]+>/g, '')) || bare(o.text)); };
    var run = function (L, docs) {   // checks in short steps, so that the page stays usable
      L = L.slice(); return new Promise(function (ok) { (function step() { var t0 = Date.now(); while (L.length && J.on && Date.now() - t0 < 60) { var id = L.shift(), d = docs[id]; J.at++; if (!has(d)) { J.none++; continue; } try { keep(id, again(id, d, [])); } catch (x) { J.bad++; if (W.console) console.warn('check', id, x); } }
        J.now = 'Checked ' + J.at.toLocaleString('en-IN') + ' of ' + J.of.toLocaleString('en-IN') + ' rulings'; bar(); if (L.length && J.on) later(step); else ok(); })(); });
    };
    if (few) for (var i = 0; i < ids.length; i += 10) jobs.push(ids.slice(i, i + 10)); else { ids.forEach(function (x) { (by[hash(x)] = by[hash(x)] || []).push(x); }); jobs = Object.keys(by); }
    var one2 = function (q) {
      if (!few) return get('pack=' + q + '&lite=1').then(function (d) { var docs = (d && d.docs) || {}; by[q].forEach(function (x) { if (has(ov[x])) docs[x] = ov[x]; }); var big = by[q].filter(function (x) { return !docs[x] && d && d.big && d.big[x]; });   // long posts are not in the bundle
        return big.reduce(function (p, x) { return p.then(function () { return J.on && get('text=' + encodeURIComponent(x) + '&lite=1').then(function (t) { if (t && (t.html || t.text)) docs[x] = { html: t.html || '', text: t.text || '' }; }).catch(function () {}); }); }, Promise.resolve()).then(function () { return run(by[q], docs); }); });
      return get('texts=' + q.map(encodeURIComponent).join(',')).then(function (d) {   // corrected rulings are not among these: each is asked for by itself
        var docs = (d && d.docs) || {}, miss = q.filter(function (x) { return !docs[x]; });
        return miss.reduce(function (p, x) { return p.then(function () { return J.on && get('ov=' + encodeURIComponent(x)).then(function (o) { if (o && has(o.override)) docs[x] = o.override; }); }); }, Promise.resolve()).then(function () { return run(q, docs); }); });
    };
    return load().then(function () { J.now = 'Fetching the rulings…'; bar(); return few ? null : get('overrides=1&lite=1'); }).then(function (d) { ov = (d && d.overrides) || {};
      var worker = function () { var q = jobs.shift(); return q === undefined || !J.on ? Promise.resolve() : one2(q).then(worker); }; return Promise.all([worker(), worker(), worker()]);
    }).then(function () { if (J.on && !V.cat) { meta = { at: Date.now(), n: J.at - J.none - J.bad }; dbDo('found', 'readwrite', function (s) { return s.put(meta, '_'); }); } V.note = (J.on ? 'Finished: ' : 'Stopped: ') + (J.at - J.none).toLocaleString('en-IN') + ' rulings checked' + (J.none ? ', ' + J.none + ' have no text yet' : '') + (J.bad ? ', ' + J.bad + ' could not be checked' : '') + '.'; })
      .catch(function (x) { J.on = false; V.note = 'Stopped: ' + (x.message || x); }).then(function () { job = null; paint(); });
  }
  var later = function (f) { if (!D.hidden) return setTimeout(f, 0); var c = new MessageChannel(); c.port1.onmessage = f; c.port2.postMessage(0); };   // timers are slowed in a tab that is not in front
  // ---------- against the original file ----------
  var getS = null;
  function source() { return W.RLSource ? Promise.resolve(W.RLSource) : getS || (getS = new Promise(function (ok, no) { var s = D.createElement('script'); s.src = BASE + 'rl-source.js'; s.onload = function () { ok(W.RLSource); }; s.onerror = function () { getS = null; no(new Error('The reader could not be fetched.')); }; D.head.appendChild(s); })); }
  function original(id, say) {   // the original file of a ruling
    var A = app(), x = A.one(id) || { id: id }, X = W.RLScanX; if (X && X.isImage && X.isImage(x)) return Promise.resolve({ image: true, url: X.imageUrl(id) });
    if (!pin()) return Promise.reject(new Error('Sign in as administrator first.')); say('Fetching the original file…');
    return post({ action: 'pdfFile', pin: pin(), id: id }).then(function (d) { if (d && d.ok && d.b64) return { b64: d.b64 }; if (/pdf|type|kind/i.test((d && d.error) || '') && !/unauth/i.test(d.error) && X && X.imageUrl) return { image: true, url: X.imageUrl(id) }; return told(d); });
  }
  // Reads the file word by word, compares, and corrects what is certain. Gives up when nothing moves for four minutes.
  function readOne(id, say, fix, live) {
    var last = Date.now(), t0 = last, watch, out, over = false; say = (function (s0) { return function (t) { last = Date.now(); s0(t); return !over && (!live || live()); }; })(say);
    var quiet = new Promise(function (ok, no) { watch = setInterval(function () { if (Date.now() - last > 240000 || Date.now() - t0 > 1500000 || (live && !live())) { over = true; if (W.RLSource) W.RLSource.stop(); no(new Error(live && !live() ? 'stopped' : 'The reading of the original file came to a halt.')); } }, 1500); });
    var go = Promise.all([load(), source()]).then(function () { return Promise.all([original(id, say), stored(id)]); }).then(function (z) { z[0].say = say; return W.RLSource.read(z[0]).then(function (s) { say('Comparing the post with it…'); return W.RLSource.compare(z[1], s, say); }); })
      .then(function (F) { if (over) throw new Error('stopped'); if (!job) V.two[id] = F.two; V.fixed[id] = {}; keep(id, F); out = { F: F, did: [], no: [] }; var S = F.filter(function (f) { return f.sure && f.fix; }); if (!fix || !S.length) return out; say('Correcting…'); return correct(id, S).then(function (r) { if (r.did.length) { UN[id] = 1; wasDone(id, r); } return r; }); });
    return Promise.race([go, quiet]).then(function (r) { clearInterval(watch); return r; }, function (x) { clearInterval(watch); over = true; throw x; });
  }
  function wasDone(id, r) { var o = V.fixed[id] = V.fixed[id] || {}; r.did.forEach(function (f) { o[f.k0 || key(f)] = f.to === undefined ? '' : f.to; }); }
  function readSaid(r, id) { var i = (R[id] || []).filter(function (f) { return f.c === 'read'; })[0], n = (R[id] || []).filter(function (f) { return f.src && f.fix; }).length; return (i ? i.t + ' ' : '') + (r.did.length || r.no.length ? said(r) + ' ' : '') + (n ? n + (n > 1 ? ' entries are' : ' entry is') + ' left for you to look at.' : 'Nothing is left to look at from the original file.'); }
  function readAll() {   // one ruling after the other; those read already are left out, so it can be stopped and taken up again
    var A = app(), L = A.all().filter(function (x) { return !V.cat || A.info(x).cat === V.cat; }).map(function (x) { return x.id; }).filter(function (id) { return !(R[id] || []).some(function (f) { return f.c === 'read'; }); }), w = {}; L.forEach(function (id) { w[id] = R[id] ? weigh(id) : 0; }); L.sort(function (a, b) { return w[b] - w[a]; });
    var J = job = { what: 'read', on: true, at: 0, of: L.length, ok: 0, bad: 0, now: '', t0: Date.now() }; V.note = ''; paint();
    var say = function (t) { var m = J.at ? Math.round((Date.now() - J.t0) / J.at * (J.of - J.at) / 60000) : 0; J.now = 'Ruling ' + (J.at + 1).toLocaleString('en-IN') + ' of ' + J.of.toLocaleString('en-IN') + ' · ' + J.ok + ' corrections saved' + (m > 1 ? ' · about ' + (m > 90 ? Math.round(m / 60) + ' hours' : m + ' minutes') + ' left' : '') + ' · ' + t; bar(); };
    return L.reduce(function (p, id) { return p.then(function () { if (!J.on) return; return readOne(id, say, true, function () { return J.on; }).then(function (r) { J.ok += r.did.length; V.msg[id] = readSaid(r, id); }).catch(function (x) { if (!J.on) return; J.bad++; V.msg[id] = 'Not read: ' + (x.message || x); if (/PIN|administrator/.test(String(x.message))) { J.on = false; J.why = x.message; } }).then(function () { if (J.on) J.at++; if (J.at % 10 === 0) paint(); }); }); }, Promise.resolve())
      .then(function () { if (W.RLSource) W.RLSource.stop(); V.note = (J.why ? J.why + ' ' : J.on ? 'Finished: ' : 'Stopped: ') + J.at + ' original files read, ' + J.ok + ' corrections saved' + (J.bad ? ', ' + J.bad + ' files could not be read' : '') + '.' + (J.on ? '' : ' Press the button again to go on from here.'); job = null; paint(); });
  }
  function readThis(id) { V.open['1' + id] = V.open['1' + id] || false; V.busy[id] = 'Reading the original file…'; V.msg[id] = ''; paint(); return readOne(id, function (t) { V.busy[id] = t; paint(); }, true).then(function (r) { V.msg[id] = readSaid(r, id); V.tick[id] = {}; }).catch(function (x) { V.msg[id] = 'Not done: ' + (x.message || x); }).then(function () { if (W.RLSource) W.RLSource.stop(); delete V.busy[id]; paint(); }); }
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
    '.f{display:grid;grid-template-columns:22px 1fr;gap:4px 10px;padding:10px 0;border-top:1px solid var(--l)}.f:first-child{border-top:0}.f input[type=checkbox]{width:18px;height:18px;margin:3px 0 0;accent-color:var(--a)}.f b{font-size:14px;line-height:1.4}.f .q{grid-column:2;font-size:14px;color:var(--s);overflow-wrap:anywhere}.f mark{background:#FFE58A;color:#1d1a16;border-radius:3px;padding:0 3px}.f ins{text-decoration:none;font-weight:700;color:var(--i)}.tag{display:inline-block;margin-left:6px;padding:0 8px;border-radius:999px;border:1px solid var(--l);font-size:12px;font-weight:700;color:var(--s);white-space:nowrap}.tag.y{border-color:#1E7A3C;color:#1E7A3C}:host(.dk) .tag.y{border-color:#8BD8A4;color:#8BD8A4}' +
    '.ws{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 0}.ws button{min-height:34px;padding:3px 11px;border-radius:999px;border:1px solid var(--l);background:none;font-size:13.5px;cursor:pointer}.ws button:hover{border-color:var(--a)}.d{margin:10px 0 0;padding-bottom:14px}.two{gap:10px}.d h4{margin:12px 0 0;font-size:13px;color:var(--s);font-weight:700}.act{margin:10px 0 0}.m{margin:10px 0 0;font-size:14px;font-weight:600}.ed{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0 2px}.ed input,.ed textarea{flex:1 1 180px;min-width:0;max-width:100%;min-height:40px;padding:7px 12px;border:1.5px solid var(--l);border-radius:10px;background:var(--c);color:var(--i);font:inherit;font-size:15px}.ed input{max-width:420px}.ed textarea{flex-basis:100%;line-height:1.45;resize:vertical}.ed input:focus,.ed textarea:focus{border-color:var(--a)}.s{min-height:38px;padding:5px 14px;border-radius:999px;border:1.5px solid var(--l);background:var(--c);color:var(--i);font-weight:700;font-size:13.5px;cursor:pointer}.s:hover{border-color:var(--a)}.s.p{background:var(--f);border-color:var(--f);color:var(--o)}.s[disabled]{opacity:.55;cursor:default}.pic{display:block;max-width:100%;height:auto;margin:8px 0 0;border:1px solid var(--l);border-radius:8px;background:#fff}.od{margin:10px 0 0;padding:10px 12px;border:1px solid var(--l);border-radius:10px}.ws button[aria-expanded="true"]{border-color:var(--a);box-shadow:inset 0 0 0 1px var(--a)}.bx{margin:12px 0;padding:12px 14px;border:2px solid var(--a);border-radius:12px;background:var(--c);text-align:left}.bx b{font-size:14.5px}.bx .q{font-size:14px;color:var(--s);margin-top:4px;overflow-wrap:anywhere}.bx mark{background:#FFE58A;color:#1d1a16;border-radius:3px;padding:0 3px}.bx ins{text-decoration:none;font-weight:700;color:var(--i)}.tc{border:1px solid var(--l);border-radius:12px;overflow:hidden;margin:12px 0 0}.tr,.th{display:grid;grid-template-columns:1fr 1fr}.th{position:sticky;top:0;background:var(--c);z-index:1;border-bottom:1.5px solid var(--l)}.th b{padding:8px 12px;font-size:13.5px}.th b+b,.tr>div+div{border-left:1px solid var(--l)}.tr+.tr,.ask+.tr,.tr+.ask,.gap+.tr,.tr+.gap{border-top:1px solid var(--l)}.tr>div{padding:7px 12px;font-size:14px;line-height:1.5;overflow-wrap:anywhere;min-width:0}.tr .no{color:var(--s);font-style:italic}.tr mark{background:#FFE58A;color:#1d1a16;border-radius:3px;padding:0 2px}.tr mark.ok{background:#CDEFD6;color:#12381f}.tr .was{text-decoration:line-through;color:var(--s);margin-right:4px}.tr .un{text-decoration:underline dotted;text-underline-offset:3px}.ask{padding:8px 12px 12px;border-top:1px dashed var(--l)}.ask .m{margin:0;font-size:13.5px}.gap{padding:5px 12px;font-size:12.5px;color:var(--s);text-align:center}@media(max-width:560px){.tr>div,.th b{padding:6px 8px;font-size:13px}}.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}';
  function shown() { var A = app(), all = {}; A.all().forEach(function (x) { all[x.id] = x; }); return Object.keys(R || {}).filter(function (id) { return all[id] && (!V.cat || A.info(all[id]).cat === V.cat) && R[id].some(function (f) { return hit(f); }); }).sort(function (a, b) { return weigh(b) - weigh(a); }); }
  function hit(f) { return (!V.k || f.k === V.k) && (V.sure ? f.sure && f.fix : !f.low); }
  function weigh(id) { return R[id].reduce(function (n, f) { return n + (!hit(f) ? 0 : (f.sev || 1) * (f.sure ? 3 : 1) * Math.min(3, 1 + Math.log(f.n || 1))); }, 0); }
  // What stands in the box of an entry, and the correction that follows from it
  function start(f, w) { return w ? w[1] : f.fix && f.fix.f === 'relist' ? said2(f.fix.I).join('\n') : f.fix && f.fix.f === 'addp' ? f.fix.s : f.to !== undefined && f.fix && /^(?:word|puts)$/.test(f.fix.f) ? f.to : !f.fix && f.raw ? f.raw : null; }
  function pickOf(f, w, val) {
    if (w) return { k: 'spell', c: 'word', w: w[1], own: 1, t: 'Corrected by hand', x: w[2], to: val, fix: { f: 'word', from: w[1], to: val }, n: w[4] };
    var s = start(f), o = {}; if (s === null || val === s || val === undefined) return f; Object.keys(f).forEach(function (k) { o[k] = f[k]; }); o.own = 1; o.k0 = key(f); o.to = val;
    if (!f.fix) o.fix = { f: 'puts', A: [{ g: f.g[0], to: val }] };
    else if (f.fix.f === 'word') o.fix = { f: 'word', from: f.fix.from, to: val };
    else if (f.fix.f === 'puts') o.fix = { f: 'puts', A: f.fix.A.map(function (a) { return { g: a.g, to: val }; }) };
    else if (f.fix.f === 'addp') o.fix = { f: 'addp', g: f.fix.g, s: val };
    else o.fix = { f: 'relist', w: f.fix.w, R: f.fix.R, src: 1, I: val.split(/\n/).map(one).filter(Boolean).map(function (t) { var m = /^([(\[]?(?:\d{1,3}|[a-z]|[ivx]{2,5})\s?[.)\]:]{1,2})\s+(.+)$/.exec(t); return m ? { m: m[1], s: m[2] } : { m: '', s: t }; }) };
    return o;
  }
  function find(id, K) { var F = R[id] || [], w = null, f = K.indexOf('odd:') === 0 ? F.filter(function (q) { return q.c === 'odd'; })[0] : F.filter(function (q) { return key(q) === K; })[0]; if (f && f.c === 'odd') { w = (f.O || []).filter(function (o) { return 'odd:' + o[0] === K; })[0]; if (!w) return null; } return f ? { f: f, w: w } : null; }
  function editor(id, K, f, w, bz, inPost) {
    var v = start(f, w), T = V.typed[id + K], g = w ? [w[3]] : f.g || [], long = v !== null && (v.length > 60 || /\n/.test(v)), i = e('v' + id + K).replace(/[^\w-]/g, '_').slice(0, 90), at = ' data-id="' + e(id) + '" data-key="' + e(K) + '"', dis = bz ? ' disabled' : '';
    if (T !== undefined) v = T;
    return (f.pic && !w ? '<img class="pic" alt="This place in the original file" src="' + f.pic + '">' : '') +
      '<div class="ed">' + (v === null ? '' : '<label class="sr" for="' + i + '">Correct text</label>' + (long ? '<textarea id="' + i + '" rows="' + Math.min(12, Math.max(2, v.split('\n').length + Math.ceil(v.length / 90) - 1)) + '" data-val="1"' + at + '>' + e(v) + '</textarea>' : '<input type="text" id="' + i + '" data-val="1" autocomplete="off" spellcheck="true" size="' + Math.max(8, Math.min(40, v.length + 4)) + '" value="' + e(v) + '"' + at + '>')) +
      (v !== null || f.fix ? '<button class="s p" type="button" data-one1="1"' + at + dis + '>' + (bz && inPost ? e(bz) : 'Correct') + '</button>' : '') + (g.length && !inPost ? '<button class="s" type="button" data-goto="1"' + at + '>Show in the post</button>' : '') +
      (w || (f.c === 'word' && !f.sure) ? '<button class="s" type="button" data-right="' + e(w ? w[0] : f.w.toLowerCase()) + '">“' + e(w ? w[1] : f.w) + '” is right</button>' : f.src || (!f.fix && f.raw) ? '<button class="s" type="button" data-drop="1"' + at + '>The post is right</button>' : '') + '</div>';
  }
  function quote(f, w) { var x = w ? w[2] : f.x || []; return x.join('') ? e(x[0]) + (x[1] ? '<mark>' + e(x[1]) + '</mark>' : f.c === 'more' ? '<mark>⁁</mark>' : '') + e(x[2]) + (!w && f.to && f.c !== 'nums' ? ' → <ins>' + e(f.to) + '</ins>' : '') : !w && f.to ? '<ins>' + e(f.to) + '</ins>' : ''; }
  // ---------- the post and its source side by side ----------
  function inTwo(id) { var o = {}; (V.two[id] || []).forEach(function (r) { r.l.concat(r.r).forEach(function (x) { if (x[1] && x[1] !== 1) o[x[1]] = 1; }); }); return o; }
  function two(id) {
    var T = V.two[id]; if (!T) return ''; var F = {}, fx = V.fixed[id] || {}, bz = V.busy[id], all1 = V.whole[id], ask = 0, auto = 0, h = '', skip = 0, n = 0, seen = {}, lim = V.more[id] || 60;
    (R[id] || []).forEach(function (f) { F[key(f)] = f; });
    var side = function (A, left) { return A.map(function (x, i) { var K = x[1]; if (!K) return e(x[0]); if (K === 1) return '<span class="un">' + e(x[0]) + '</span>'; if (own(fx, K)) return left ? '<span class="was">' + e(x[0]) + '</span>' + (i + 1 < A.length && A[i + 1][1] === K ? '' : '<mark class="ok">' + e(fx[K]) + '</mark>') : '<mark class="ok">' + e(x[0]) + '</mark>'; return F[K] ? '<mark>' + e(x[0]) + '</mark>' : '<span class="un">' + e(x[0]) + '</span>'; }).join(''); };
    var gap = function () { if (skip) h += '<div class="gap">' + skip.toLocaleString('en-IN') + (skip > 1 ? ' lines are' : ' line is') + ' the same</div>'; skip = 0; };
    T.forEach(function (r) {
      var K = []; r.l.concat(r.r).forEach(function (x) { if (x[1] && x[1] !== 1 && K.indexOf(x[1]) < 0) K.push(x[1]); }); var Q = K.filter(function (k) { return F[k] && !own(fx, k); }), done = K.filter(function (k) { return own(fx, k); }); Q.forEach(function (k) { if (!seen[k]) { seen[k] = 1; ask++; } }); done.forEach(function (k) { if (!seen[k]) { seen[k] = 1; auto++; } });
      if (!all1 && !Q.length && !done.length) { skip++; return; } n++; if (n > lim) return; gap();
      h += '<div class="tr"><div>' + (r.l.length ? side(r.l, true) : '<span class="no">Not in the app</span>') + '</div><div>' + (r.r.length ? side(r.r, false) : '<span class="no">' + (r.only ? '' : 'Not found in the source') + '</span>') + '</div></div>';
      Q.forEach(function (k) { if (seen[k] === 2) return; seen[k] = 2; var f = F[k]; h += '<div class="ask"><p class="m">' + e(f.t) + (f.n > 1 ? ' · ' + f.n + ' places' : '') + '. Which is right?</p>' + editor(id, k, f, null, bz) + '</div>'; });
    });
    gap(); if (n > lim) h += '<div class="gap"><button class="s" type="button" data-rows="' + e(id) + '">Show more lines (' + (n - lim).toLocaleString('en-IN') + ' left)</button></div>';
    return '<p class="m">' + (auto ? auto + (auto > 1 ? ' clear differences were' : ' clear difference was') + ' corrected by the app. ' : 'No clear difference was left to correct. ') + (ask ? ask + (ask > 1 ? ' places need' : ' place needs') + ' your decision.' : 'Nothing needs your decision.') + '</p><div class="tc"><div class="th"><b>In the app</b><b>In the source file</b></div>' + h + '</div><p style="margin:8px 0 0"><button class="s" type="button" data-whole="' + e(id) + '" aria-pressed="' + !!all1 + '">' + (all1 ? 'Show only the lines that differ' : 'Show all lines') + '</button></p>';
  }
  // one finding from the source file, in the same two columns
  function pairUp(id, f, K, bz) { var x = f.x || ['', '', '']; if (f.c === 'gone') x = ['', '', '']; return '<div class="tc"><div class="th"><b>In the app</b><b>In the source file</b></div><div class="tr"><div>' + (f.c === 'gone' ? '<span class="no">Not in the app</span>' : e(x[0]) + (x[1] ? '<mark>' + e(x[1]) + '</mark>' : '<mark>\u2041</mark>') + e(x[2])) + '</div><div>' + (f.c === 'gone' ? e(f.fix.s) : e(x[0]) + '<mark>' + e(f.to) + '</mark>' + e(x[2])) + '</div></div><div class="ask">' + editor(id, K, f, null, bz) + '</div></div>'; }
  function card(id) {   // the findings of one ruling
    var F = R[id] || [], T = V.tick[id] = V.tick[id] || {}, h = '', any = false, bz = V.busy[id], rd = F.some(function (f) { return f.c === 'read'; });
    var I2 = V.two[id] ? inTwo(id) : {}; Object.keys(KIND).forEach(function (k) { var L = F.filter(function (f) { return f.k === k && !(f.src && own(I2, key(f))); }); if (!L.length) return; h += '<h4>' + KIND[k] + '</h4>'; L.forEach(function (f) {
      var K = key(f), on = own(T, K) ? T[K] : !!f.sure; if (f.fix) { T[K] = on; any = true; }
      h += '<div class="f">' + (f.fix ? '<input type="checkbox" id="' + e('c' + id + K).replace(/[^\w-]/g, '_') + '" data-tick="' + e(id) + '" data-key="' + e(K) + '"' + (on ? ' checked' : '') + '>' : '<span></span>') + '<label' + (f.fix ? ' for="' + e('c' + id + K).replace(/[^\w-]/g, '_') + '"' : '') + '><b>' + e(f.t) + (f.n > 1 && f.c !== 'odd' ? ' · ' + f.n + ' places' : '') + '</b><span class="tag' + (f.c === 'read' ? '">original file' : f.sure ? ' y">certain' : f.fix || f.raw ? '">please look' : '">by hand') + '</span></label>' +
        (f.c === 'odd' ? '<div class="q">' + (f.O && f.O.length ? 'Tap a word to correct it, to see it in the post, or to say that it is right.' : 'Check this ruling again to correct these words here.') + '<div class="ws">' + (f.O && f.O.length ? f.O.map(function (o) { return '<button type="button" data-odd="' + e(o[0]) + '" data-id="' + e(id) + '" aria-expanded="' + (V.odd[id] === o[0]) + '">' + e(o[1]) + '</button>'; }) : f.W.slice(0, 60).map(function (w) { return '<button type="button" data-right="' + e(w) + '">' + e(w) + ' is right</button>'; })).join('') + '</div>' +
          (V.odd[id] && f.O ? f.O.filter(function (o) { return o[0] === V.odd[id]; }).map(function (o) { return '<div class="od">' + quote(f, o) + editor(id, 'odd:' + o[0], f, o, bz) + '</div>'; }).join('') : '') + '</div>' : f.src && f.c !== 'nums' && f.to !== undefined ? '<div class="q">' + pairUp(id, f, K, bz) + '</div>' : '<div class="q">' + quote(f) + (f.low ? '' : editor(id, K, f, null, bz)) + '</div>') + '</div>'; }); });
    if (!h) h = '<p class="m">Nothing found: spelling, fonts, tables and alignment look right.</p>';
    return '<div class="d">' + two(id) + h + (V.msg[id] ? '<p class="m" role="status">' + e(V.msg[id]) + '</p>' : '') + '<div class="row act">' + (any ? '<button class="b p" type="button" data-fix="' + e(id) + '"' + (bz ? ' disabled' : '') + '>' + (bz || 'Correct the ticked ones') + '</button>' : bz ? '<span class="m" role="status" style="margin:0">' + e(bz) + '</span>' : '') + '<button class="b" type="button" data-read="' + e(id) + '"' + (bz || job ? ' disabled' : '') + '>' + (rd ? 'Compare with the source again' : 'Compare with the source and correct') + '</button>' + '<button class="b" type="button" data-again="' + e(id) + '"' + (bz ? ' disabled' : '') + '>Check again</button>' + (UN[id] ? '<button class="b" type="button" data-undo="' + e(id) + '"' + (bz ? ' disabled' : '') + '>Undo the last correction</button>' : '') + '</div>' + (UN[id] && blogged(id) ? '<p class="sm" style="margin-top:8px">This ruling is also on the blog. Publish it again to carry the correction there.</p>' : '') + '</div>';
  }
  function blogged(id) { try { var x = app().one(id); return W.RLBlogged && W.RLBlogged.url(id, app().info(x).blog); } catch (x2) { return ''; } }
  function bar() { hosts(function (h) { var p = h.shadowRoot.getElementById('pg'); if (!p || !job) return; p.max = job.of || 1; p.value = job.at; h.shadowRoot.getElementById('pt').textContent = job.now; }); }
  function all(h) {
    var A = app(), items = A ? A.all() : [], cats = {}; if (!items.length || !R) return '<p class="sm">Loading…</p>';
    items.forEach(function (x) { var c = A.info(x).cat; if (c) cats[c] = (cats[c] || 0) + 1; });
    var cnt = 0, red = 0; items.forEach(function (x) { if (V.cat && A.info(x).cat !== V.cat) return; cnt++; if ((R[x.id] || []).some(function (f) { return f.c === 'read'; })) red++; });
    var k0 = V.k, tot = {}, L, sure = 0, inR = 0; V.k = ''; L = shown(); L.forEach(function (id) { var s = {}; R[id].forEach(function (f) { if (hit(f) && !s[f.k]) { s[f.k] = 1; tot[f.k] = (tot[f.k] || 0) + 1; } }); }); var allN = L.length; V.k = k0; if (k0) L = shown();
    L.forEach(function (id) { var n = sureOf(id).length; if (n) { sure += n; inR++; } });
    var chip = function (k, t, n) { return '<button class="b" type="button" data-kind="' + k + '" aria-pressed="' + (V.k === k) + '">' + t + ' <small>' + (n || 0).toLocaleString('en-IN') + '</small></button>'; };
    return '<div class="top"><p class="sm">Reads every ruling as readers see it and lists wrong spellings, odd fonts, damaged tables and wrong alignment. Nothing is changed until you press a correct button. Each correction is tested on a copy first, and it can be undone.</p><p class="sm">“Compare with the sources and correct” reads every word of the source files on this device, one ruling after the other. Clear differences are corrected by the app; only real doubts are left for you, with the app’s text on the left and the source on the right. A scanned page takes about 10 seconds; keep this page open. It can be stopped and taken up again.</p>' +
      '<div class="row"><label class="sr" for="cat">Department</label><select id="cat"' + (job ? ' disabled' : '') + '><option value="">All departments (' + items.length.toLocaleString('en-IN') + ')</option>' + Object.keys(cats).sort(function (a, b) { return a.localeCompare(b); }).map(function (c) { return '<option value="' + e(c) + '"' + (c === V.cat ? ' selected' : '') + '>' + e(c) + ' (' + cats[c] + ')</option>'; }).join('') + '</select>' +
      (job ? '<button class="b" type="button" data-stop="1">Stop</button>' : '<button class="b p" type="button" data-go="1">' + (meta.at ? 'Check again' : 'Check now') + '</button><button class="b" type="button" data-readall="1">Compare with the sources and correct <small>' + (cnt - red).toLocaleString('en-IN') + ' left</small></button>') + '</div>' +
      (job ? '<div><progress id="pg" max="' + (job.of || 1) + '" value="' + job.at + '"></progress><p class="sm" id="pt" role="status">' + e(job.now) + '</p></div>' : '') + (V.note ? '<p class="m" role="status">' + e(V.note) + '</p>' : '') +
      (meta.at || Object.keys(R).length ? (meta.at ? '<p class="sm">Last full check: ' + new Date(meta.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) + '</p>' : '') +
        '<div class="row" role="group" aria-label="What to show">' + chip('', 'All', allN) + Object.keys(KIND).map(function (k) { return chip(k, KIND[k], tot[k]); }).join('') + '<button class="b" type="button" data-sure="1" aria-pressed="' + V.sure + '">Only the certain ones</button></div>' +
        (sure && !job ? '<div class="row"><button class="b p" type="button" data-fixall="1">Correct the ' + sure.toLocaleString('en-IN') + ' certain ones in ' + inR.toLocaleString('en-IN') + (inR === 1 ? ' ruling' : ' rulings') + '</button></div>' : '') : '') + '</div>' +
      (L.length ? '<ul>' + L.slice(0, V.n).map(function (id) { var x = A.one(id), v = A.info(x), c = {}; R[id].forEach(function (f) { if (!f.low) c[f.k] = (c[f.k] || 0) + 1; }); var op = V.open[id]; return '<li class="r"><div class="h"><div class="w"><a class="t" data-open="' + e(id) + '" href="?doc=' + encodeURIComponent(id) + '">' + e(String(v.t || x.name).replace(/\.pdf$/i, '')) + '</a><p class="sm">' + Object.keys(KIND).filter(function (k) { return c[k]; }).map(function (k) { return KIND[k] + ' ' + c[k]; }).join(' · ') + (V.msg[id] && !op ? ' · ' + e(V.msg[id]) : '') + '</p></div><button class="b" type="button" data-show="' + e(id) + '" aria-expanded="' + !!op + '">' + (op ? 'Close' : 'Show') + '</button></div>' + (op ? card(id) : '') + '</li>'; }).join('') + '</ul>' : (meta.at ? '<p class="m">Nothing to correct in this choice.</p>' : '')) +
      (L.length > V.n ? '<p style="margin:12px 0 0"><button class="b" type="button" data-more="1">Show more (' + (L.length - V.n).toLocaleString('en-IN') + ' left)</button></p>' : '');
  }
  function single(id) { var on = V.open['1' + id], bz = V.busy[id]; return '<div class="row"><button class="b" type="button" data-one="' + e(id) + '"' + (bz ? ' disabled' : '') + ' aria-expanded="' + !!on + '">' + (bz && !on ? e(bz) : on ? 'Close the check' : 'Check spelling, fonts, tables, alignment') + '</button><button class="b" type="button" data-read="' + e(id) + '"' + (bz || job ? ' disabled' : '') + '>Compare with the source and correct</button></div>' + (on ? (R && R[id] && bz !== 'Checking…' ? card(id) : '<p class="m" role="status">' + e(bz || V.msg[id] || 'Checking…') + '</p>') : V.msg[id] ? '<p class="m" role="status">' + e(V.msg[id]) + '</p>' : ''); }
  function hosts(fn) { D.querySelectorAll('[data-rl-check]').forEach(function (h) { if (h.shadowRoot) fn(h); }); }
  function fill(h) { var id = h.getAttribute('data-rl-check'), o = h.shadowRoot.getElementById('o'), y = o.innerHTML, z = id && id !== '1' ? single(id) : all(h); if (o.__h === z) return; var a = h.shadowRoot.activeElement, k = a && a.id, c = a && a.selectionStart; o.innerHTML = o.__h = z; if (k) { a = h.shadowRoot.getElementById(k); if (a) { a.focus({ preventScroll: true }); try { if (c !== undefined && c !== null) a.setSelectionRange(c, c); } catch (x) {} } } }
  function paint() { hosts(fill); boxFill(); }
  function oneCheck(id) { V.busy[id] = 'Checking…'; paint(); return load().then(function () { return stored(id); }).then(function (c) { keep(id, again(id, c, [])); V.msg[id] = ''; }).catch(function (x) { V.msg[id] = 'Not checked: ' + (x.message || x); }).then(function () { delete V.busy[id]; paint(); }); }
  function fixOne(id, P) {
    if (!pin()) { V.msg[id] = 'Sign in as administrator first.'; return paint(); } V.busy[id] = 'Correcting…'; V.msg[id] = ''; paint();
    return correct(id, P).then(function (x) { if (x.did.length) { UN[id] = 1; wasDone(id, x); P.forEach(function (f) { delete V.typed[id + key(f)]; }); } V.msg[id] = said(x); V.tick[id] = {}; return x; }).catch(function (x) { V.msg[id] = 'Not saved: ' + (x.message || x); }).then(function (x) { delete V.busy[id]; paint(); return x; });
  }
  function ears(r) {
    r.addEventListener('change', function (ev) { var t = ev.target; if (t.id === 'cat') { V.cat = t.value; V.n = 30; paint(); } if (t.hasAttribute('data-tick')) V.tick[t.getAttribute('data-tick')][t.getAttribute('data-key')] = t.checked; });
    r.addEventListener('input', function (ev) { var t = ev.target; if (t.hasAttribute('data-val')) V.typed[t.getAttribute('data-id') + t.getAttribute('data-key')] = t.value; });
    r.addEventListener('keydown', function (ev) { var t = ev.target; ev.stopPropagation(); if (ev.key === 'Enter' && t.nodeName === 'INPUT' && t.hasAttribute('data-val')) { ev.preventDefault(); var b = t.parentElement.querySelector('[data-one1]'); if (b) b.click(); } });
    r.addEventListener('click', function (ev) {
      var b = ev.target.closest('button,a'); if (!b || b.disabled) return; var g = function (n) { return b.getAttribute('data-' + n); }, id = g('id'), K = g('key'), z;
      if (g('go')) return void checkAll(); if (g('stop')) { if (job) job.on = false; return; }
      if (g('readall')) { if (!pin()) { V.note = 'Sign in as administrator first.'; return paint(); } return void readAll(); }
      if (b.hasAttribute('data-kind')) { V.k = g('kind'); V.n = 30; return paint(); } if (g('sure')) { V.sure = !V.sure; V.n = 30; return paint(); } if (g('more')) { V.n += 30; return paint(); }
      if (g('right')) { right(g('right')); if (AT && AT.host) step(0); return; }
      if (g('drop')) { R[id] = (R[id] || []).filter(function (f) { return key(f) !== K; }); keep(id, R[id]); paint(); if (AT && AT.host) step(0); return; }
      if (g('odd')) { V.odd[id] = V.odd[id] === g('odd') ? '' : g('odd'); return paint(); }
      if (g('goto')) return void show(id, K);
      if (g('step')) return void step(+g('step')); if (g('shut')) return shut();
      if (g('one1')) { z = find(id, K); if (!z) return; var v = V.typed[id + K], p = pickOf(z.f, z.w, v === undefined ? start(z.f, z.w) : v), in1 = AT && AT.host && AT.host.shadowRoot === r; if (z.w && p.to === z.w[1]) { V.msg[id] = 'Type the right word first.'; return paint(); } if (in1) AT.keep = true; return void fixOne(id, [p]).then(function (x) { if (in1 && AT) { AT.keep = false; if (x && x.did.length) step(0); } }); }
      if ((id = g('read'))) { V.open['1' + id] = true; return void readThis(id); }
      if ((id = g('whole'))) { V.whole[id] = !V.whole[id]; V.more[id] = 0; return paint(); }
      if ((id = g('rows'))) { V.more[id] = (V.more[id] || 60) + 200; return paint(); }
      if ((id = g('show'))) { V.open[id] = !V.open[id]; return paint(); }
      if ((id = g('open'))) { if (ev.ctrlKey || ev.metaKey || ev.shiftKey) return; ev.preventDefault(); V.open['1' + id] = true; return app().open(id); }
      if ((id = g('one'))) { if (V.open['1' + id]) { V.open['1' + id] = false; return paint(); } V.open['1' + id] = true; return void oneCheck(id); }
      if ((id = g('again'))) return void oneCheck(id);
      if (g('fixall')) { if (!pin()) { V.note = 'Sign in as administrator first.'; return paint(); } if (W.confirm(b.textContent + '? Each ruling is tested before it is saved, and each can be undone.')) correctAll(); return; }
      if ((id = g('undo'))) { V.busy[id] = 'Putting it back…'; paint(); undo(id).then(function () { V.fixed[id] = {}; delete V.two[id]; V.msg[id] = 'The earlier text is back.'; }).catch(function (x) { V.msg[id] = 'Not put back: ' + (x.message || x); }).then(function () { delete V.busy[id]; paint(); }); return; }
      if ((id = g('fix'))) { var T = V.tick[id] || {}, P = (R[id] || []).filter(function (f) { return f.fix && T[key(f)]; }).map(function (f) { return pickOf(f, null, V.typed[id + key(f)]); }); if (!P.length) { V.msg[id] = 'Tick what should be corrected.'; return paint(); } fixOne(id, P); }
    });
  }

  // ---------- the place in the open post ----------
  var AT = null;   // { id, Q: places in turn, i, host }
  function reader() { return Array.prototype.filter.call(D.querySelectorAll('[data-rl-doc],.post-body [data-rl-sec="document"]'), function (r) { return !r.closest('.sumbox,[data-rl-sec="summary"],[data-rl-sheet]') && !r.matches('.sumbox') && !(r.parentElement && r.parentElement.closest('[data-rl-doc]')) && r.getClientRects().length; })[0]; }
  function isOpen(id) { return Array.prototype.some.call(D.querySelectorAll('[data-rl-check]'), function (h) { return h.getAttribute('data-rl-check') === id; }) && reader(); }
  function places1(id) { var Q = []; Object.keys(KIND).forEach(function (k) { (R[id] || []).forEach(function (f) { if (f.k !== k) return; if (f.O) return f.O.forEach(function (o) { Q.push(['odd:' + o[0], 0]); }); if (!f.low) (f.g || []).forEach(function (g, i) { Q.push([key(f), i]); }); }); }); return Q; }
  function glow(range) { try { if (!W.Highlight || !CSS2) throw 0; if (!D.getElementById('rl-check-hl')) { var s = D.createElement('style'); s.id = 'rl-check-hl'; s.textContent = '::highlight(rl-check){background-color:#FFE58A;color:#1d1a16}'; D.head.appendChild(s); } if (range) CSS2.highlights.set('rl-check', new W.Highlight(range)); else CSS2.highlights.delete('rl-check'); } catch (x) { var q = W.getSelection(); if (q) { q.removeAllRanges(); if (range) q.addRange(range); } } }
  var CSS2 = W.CSS && W.CSS.highlights ? W.CSS : null;
  function shut() { if (AT && AT.host) AT.host.remove(); AT = null; glow(null); }
  function show(id, K) {
    var tries = 0; if (!isOpen(id)) { V.open['1' + id] = true; app().open(id); }
    return new Promise(function (ok) { (function w() { var r = isOpen(id); if (r && bare(r.textContent).length > 20) return ok(r); if (tries++ > 100) return ok(null); setTimeout(w, 250); })(); }).then(function (r) { if (!r) { V.msg[id] = 'The ruling did not open.'; return paint(); } return wait(tries > 1 ? 700 : 0).then(function () { shut(); AT = { id: id, Q: places1(id), i: 0 }; for (var i = 0; i < AT.Q.length; i++) if (AT.Q[i][0] === K) { AT.i = i; break; } return go1(1); }); });
  }
  function step(d) { if (!AT) return; var old = AT.Q.length; AT.Q = places1(AT.id); AT.i += d; if (AT.i < 0) AT.i = AT.Q.length - 1; if (AT.i >= AT.Q.length) { if (!AT.Q.length || !d) { var h = AT.id; shut(); V.msg[h] = (V.msg[h] ? V.msg[h] + ' ' : '') + 'That was the last entry of this ruling.'; return paint(); } AT.i = 0; } return go1(d || 1); }
  function go1(d) {
    var r = isOpen(AT.id), n = 0, z, p, q, K; if (!r) return shut(); if (AT.host) AT.host.remove(); K = ink(r, true);
    for (; n <= AT.Q.length; n++) { q = AT.Q[AT.i]; if (!q) return shut(); z = find(AT.id, q[0]); p = z && seek(K, z.w ? z.w[3] : z.f.g[q[1]], true); if (p) break; if (d === 1 && n === 0) AT.lost = q[0]; AT.i = (AT.i + d + AT.Q.length) % AT.Q.length; }
    if (!p) { var h0 = AT.id; shut(); V.msg[h0] = 'These places could not be found in the open post.'; return paint(); }
    var a = K.N[K.a[Math.min(p[0], K.a.length - 1)]], b = K.N[K.a[Math.max(p[0], p[1] - 1)]], R1 = D.createRange(); R1.setStart(a, K.b[Math.min(p[0], K.a.length - 1)]); R1.setEnd(b, K.b[Math.max(p[0], p[1] - 1)] + 1); glow(R1);
    var spot = blk(b) || r, t = spot.closest('table'); while (t && t.parentElement.closest('table') && r.contains(t.parentElement.closest('table'))) t = t.parentElement.closest('table'); if (t && r.contains(t)) { spot = t; while (spot.parentElement !== r && spot.parentElement.closest('[data-rl-tblwrap]') && r.contains(spot.parentElement.closest('[data-rl-tblwrap]'))) spot = spot.parentElement.closest('[data-rl-tblwrap]'); } if (spot.nodeName === 'LI') spot = spot.closest('ul,ol');
    for (var pr = a.parentElement; pr && pr !== r; pr = pr.parentElement) if (pr.nodeName === 'DETAILS') pr.open = true;
    var h = AT.host = D.createElement('div'); h.setAttribute('data-rl-fitbar', 'check'); h.style.cssText = 'display:block;text-indent:0;margin:0;padding:0;text-align:left;white-space:normal'; if (spot === r || !spot.parentNode) r.insertBefore(h, r.firstChild); else spot.parentNode.insertBefore(h, spot.nextSibling);
    var s = h.attachShadow({ mode: 'open' }); s.innerHTML = '<style>' + CSS + '</style><div id="o"></div>'; ears(s); boxFill();
    var box = R1.getBoundingClientRect(), y = box.top + W.scrollY - Math.max(90, W.innerHeight * 0.3), sc = r.parentElement; while (sc && !(sc.scrollHeight > sc.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement; if (sc && sc !== D.body && sc !== D.documentElement) sc.scrollTop += box.top - sc.getBoundingClientRect().top - sc.clientHeight * 0.3; else W.scrollTo({ top: Math.max(0, y), behavior: 'auto' });
  }
  function boxFill() {
    if (!AT || !AT.host) return; if (!AT.host.isConnected) { if (AT.keep) return; var K0 = AT.Q[AT.i]; if (!isOpen(AT.id)) return shut(); return K0 ? void go1(1) : shut(); }
    var q = AT.Q[AT.i], z = q && find(AT.id, q[0]); if (!z) return; var f = z.f, bz = V.busy[AT.id], o = AT.host.shadowRoot.getElementById('o'), many2 = !z.w && f.g && f.g.length > 1;
    var h = '<div class="bx" role="group" aria-label="Entry of the check"><b>' + e(z.w ? 'Not in the word list' : f.t) + '</b><span class="tag">' + (AT.i + 1) + ' of ' + AT.Q.length + '</span>' + (many2 ? '<p class="sm">' + f.n + ' places; Correct changes all of them.</p>' : '') + '<div class="q">' + quote(f, z.w) + '</div>' + editor(AT.id, q[0], f, z.w, bz, true) + (V.msg[AT.id] ? '<p class="m" role="status">' + e(V.msg[AT.id]) + '</p>' : '') + '<div class="ed"><button class="s" type="button" data-step="-1">Back</button><button class="s" type="button" data-step="1">Next</button><button class="s" type="button" data-shut="1">Close</button></div></div>';
    if (o.__h === h) return; var a = AT.host.shadowRoot.activeElement, k = a && a.id, c = a && a.selectionStart; o.innerHTML = o.__h = h; if (k) { a = AT.host.shadowRoot.getElementById(k); if (a) { a.focus({ preventScroll: true }); try { a.setSelectionRange(c, c); } catch (x) {} } }
  }
  function mount(h) {
    if (h.shadowRoot) return; var r = h.attachShadow({ mode: 'open' }); r.innerHTML = '<style>' + CSS + '</style><div id="o"></div>';
    try { var bg = /rgba?\(([^)]+)\)/.exec(getComputedStyle(h.closest('.pcard,section') || h).backgroundColor), q = bg && bg[1].split(',').map(parseFloat); if (q && (q.length < 4 || q[3] > 0.5) && q[0] + q[1] + q[2] < 300) h.classList.add('dk'); } catch (x) {}
    ears(r); fill(h); recall();
  }
  var tk = 0; function look() { if (!tk) tk = setTimeout(function () { tk = 0; D.querySelectorAll('[data-rl-check]').forEach(mount); }, 120); }
  new MutationObserver(look).observe(D.documentElement, { childList: true, subtree: true }); look();
  new MutationObserver(function () { paint(); }).observe(D.documentElement, { subtree: true, attributes: true, attributeFilter: ['data-rl-check'] });   // another ruling was opened in the same place
  setTimeout(paint, 2500); setTimeout(paint, 7000);   // the list of rulings can arrive after this box
  var API = W.RLCheck = { load: load, check: check, paper: function (h, t) { var A = W.RLClassic || W.RLCore; if (!A || !A.paper) throw new Error('This page cannot show the post.'); W.RLWide = true; try { return A.paper(h, t); } finally { W.RLWide = false; } }, lines: lines, grid: grid, _M: function () { return M; }, known: known, guess: guess, kit: { twins: twins, lone: lone, front: front, side: side, apart: function (a, b, m) { return apart(a, b, m || 40); }, known: known, around: around, cut: cutAt, marks: MARKS, plain: function (t) { var A = []; strokes(t, function (at, w, to) { A.push([at, w, to]); }); A.sort(function (a, b) { return b[0] - a[0]; }).forEach(function (x) { t = t.slice(0, x[0]) + x[2] + t.slice(x[0] + x[1].length); }); return t; }, low: function (t) { return String(t).toLowerCase().replace(/[^a-z0-9]+/g, ''); } }, mend: mend, key: key, correct: correct, undo: undo };
})(window, document);
