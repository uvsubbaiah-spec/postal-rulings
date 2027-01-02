/* Postal Rulings: rulings grouped by subject, and the orders that refer to each other.
   One file for the Classic, Cozy, Fireside and Sapphire looks and for the blog; it is loaded by
   rl-forms.js and reads rl-groups.json. A look gives it two empty places:
     <div data-rl-conn="FILE ID"></div>        the connected orders of the ruling that is open
     <div data-rl-subjects="SUBJECT KEY"></div> the Subjects page (no key: the list of subjects)
   On the blog it makes both itself. Nothing here is ever part of a saved post.
   Rulings added after the groups were made are placed by their title and by the orders they quote. */
(function (W, D) {
  'use strict';
  if (W.RLGroups) return;
  var SRC = D.currentScript && D.currentScript.src, BASE = SRC ? SRC.replace(/rl-groups\.js.*$/, '') : '';
  var APPURL = 'https://uvsubbaiah-spec.github.io/postal-rulings/', BLOGURL = 'https://postalrulings.blogspot.com/';

  // ---------- dates and order numbers ----------
  var MON = {}; 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').forEach(function (m, i) { MON[m] = i + 1; });
  var DT = '(?:(\\d{1,2})\\s*[./-]\\s*(\\d{1,2})\\s*[./-]\\s*((?:19|20)\\d{2}|\\d{2})\\b|(\\d{1,2})\\s*(?:st|nd|rd|th)?[\\s,.\\-]*(?:day\\s+of\\s+|of\\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\\s,.\\-\']*((?:19|20)\\d{2})|(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+((?:19|20)\\d{2})|((?:19|20)\\d{2})-(\\d\\d)-(\\d\\d))';
  var DTR = new RegExp(DT, 'i');
  function p2(n) { return ('0' + n).slice(-2); }
  function iso(s) {
    var g = DTR.exec(String(s || '')); if (!g) return '';
    var d, m, y;
    if (g[1]) { d = +g[1]; m = +g[2]; y = +g[3]; } else if (g[4]) { d = +g[4]; m = MON[g[5].toLowerCase()]; y = +g[6]; }
    else if (g[7]) { d = +g[8]; m = MON[g[7].toLowerCase()]; y = +g[9]; } else { y = +g[10]; m = +g[11]; d = +g[12]; }
    if (y < 100) y += y > 50 ? 1900 : 2000;
    return y > 1900 && y < 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31 ? y + '-' + p2(m) + '-' + p2(d) : '';
  }
  function show(d) { return d ? d.slice(8) + '.' + d.slice(5, 7) + '.' + d.slice(0, 4) : ''; }
  var RUN = /(?:[A-Z]{1,4}\s?[-.\u2013\/]?\s?)?\d{1,6}(?:\s?[-\u2013\/.]{1,2}\s?\(?[A-Za-z0-9&]+\)?|\s?\([A-Za-z0-9&.,\- ]{1,14}\)|\s(?=(?:P&PW|WL|GDS|SPB|SPN|PCC|PAP|Estt|FR|IC|LI|PE|TA|Admn|Trg|E\.|Inv))[A-Za-z&]+)+/g;
  var CUT = /[\s,.;:\-\u2013\/(]*\b(dated?|dt|dtd|the|and|part|vol|to|from|para|new|delhi|government|govt|office|ministry|by|for|with|which|has|is|was|are|under|issued|copy|regarding)\b/i;
  var NOTNO = /(rules?|sections?|paras?|articles?|clause|gsr|g\.s\.r|s\.?o\.|w\.?p\.?(\s?\(c\))?|o\.?a\.?|c\.?a\.?|r\.?a\.?|m\.?a\.?|c\.?p\.?|slp|petitions?|appeal|page|act|application|writ|tel\w*|phone|fax|pin|slip|c\.?s\.?|cheque|bill|invoice|account|a\/c|case)[\s.,:()&a-z]{0,6}(no\.?s?)?\s*[:.]?\s*$/i;
  // 21011/08/2013-Estt.(AL) gives the core 21011.8.2013 and the section ESTTAL
  function parse(raw) {
    var tk = raw.replace(/\u2013/g, '-').match(/[A-Za-z&]+|\d+/g) || [], di = [], i, y = -1, c = [];
    tk.forEach(function (x, k) { if (/^\d/.test(x)) di.push(k); });
    if (di.length < 2) return null;
    for (i = 1; i < di.length; i++) if (/^(19[5-9]\d|20[0-2]\d)$/.test(tk[di[i]])) { y = di[i]; break; }
    if (y < 0) {
      for (i = 1; i < di.length; i++) {
        var x = tk[di[i]]; if (x.length === 2 && (+x >= 55 || +x <= 27)) c.push(di[i]);
        if (di[i] + 1 < tk.length && !/^\d/.test(tk[di[i] + 1]) && c.length) break;
      }
      if (c.length && raw.indexOf('/') >= 0) y = c[c.length - 1];
    }
    if (y < 0) return null;
    var yr = tk[y]; if (yr.length === 2) yr = (+yr >= 55 ? '19' : '20') + yr;
    var nums = tk.slice(di[0], y).filter(function (t) { return /^\d/.test(t); }).map(function (t) { return t.replace(/^0+/, '') || '0'; });
    if (!nums.length) return null;
    var let_ = tk.slice(di[0], y).concat(tk.slice(y + 1)).filter(function (t) { return !/^\d/.test(t) && t.length <= 9; });
    return { core: nums.concat(yr).join('.'), sec: let_.join('').toUpperCase().replace(/&/g, '') };
  }
  function findNos(t) {
    var out = [], m; t = String(t || ''); RUN.lastIndex = 0;
    while ((m = RUN.exec(t))) {
      if (m.index && /[\w\/\-]/.test(t.charAt(m.index - 1))) { RUN.lastIndex = m.index + 1; continue; }
      var raw = m[0], end = m.index + raw.length, st = CUT.exec(raw);
      if (st) { raw = raw.slice(0, st.index); end = m.index + st.index; }
      raw = raw.replace(/\s+/g, ' ').replace(/^[\s\-\u2013\/.,(]+|[\s\-\u2013\/.,(]+$/g, '').replace(/^.*\bNo\.?\s*(?=[A-Z]?[\d(])/i, '');
      if ((raw.match(/\(/g) || []).length > (raw.match(/\)/g) || []).length) raw += ')';
      if (!/[\/\-\u2013]/.test(raw)) continue;
      if (/^\d{1,4}\s?[-\/.\u2013]\s?\d{1,2}\s?[-\/.\u2013]\s?\d{1,4}$/.test(raw) && iso(raw.replace(/\u2013/g, '-'))) continue;
      var p = parse(raw); if (!p) continue;
      var pre = t.slice(Math.max(0, m.index - 22), m.index), lab = /(\bno\.?s?|number|\u0938\u0902\u0916\u094d\u092f\u093e|\u0938\u0902\.?)\s*[:.\-]*\s*(f\.?\s*(no)?\.?\s*)?$/i.test(pre);
      if (!p.sec && !(lab && p.core.split('.').length >= 3)) continue;
      if (p.core.replace(/\./g, '').length < 6 || NOTNO.test(pre) || /\b(d|door|plot|h|flat)\.?\s?no\.?\s*[:.\-]*\s*$/i.test(pre) || /^(19|20)\d{2}\.(19|20)\d{2}$/.test(p.core)) continue;
      var dm = AFTER.exec(t.slice(end, end + 60)), sg = t.slice(m.index, end), a0 = m.index + /^[\s\-\u2013\/.,(]*/.exec(sg)[0].length, a1 = end - /[\s\-\u2013\/.,(]*$/.exec(sg)[0].length;
      out.push({ core: p.core, sec: p.sec, d: dm ? iso(dm[0].slice(dm[1].length)) : '', a: a0, z: a1 });
    }
    return out;
  }
  var AFTER = new RegExp('^([\\s,.;:)\\-(]*(?:part[\\s\\-(]*[\\dIVX]+\\)?)?(?:[\\s,(]*(?:pt|vol)[\\s.\\-]*[\\dIVX]+\\)?)?[\\s,.;:)\\-(]*(?:issued\\s+)?(?:dated?|dt[d]?\\.?|d/d|of|on)?[\\s:.,\\-]*(?:the\\s+)?)' + DT, 'i');
  function sameSec(a, b) { a = String(a || '').replace(/[^A-Z]/g, ''); b = String(b || '').replace(/[^A-Z]/g, ''); return !a || !b || a.slice(0, 2) === b.slice(0, 2) || b.indexOf(a.slice(0, 3)) >= 0 || a.indexOf(b.slice(0, 3)) >= 0; }

  // ---------- titles ----------
  function clean(t) {
    var s = String(t || '').replace(/_/g, ' ').replace(/\s+/g, ' ').replace(/\.(pdf|docx?|pptx?|html?|gif|jpe?g)\b/ig, '').replace(/\s*\(\d\)$/, '');
    s = s.replace(/^\s*(?:\d{1,3}(?:\.\d)?[.)]\s+)?(?:\d{1,2}\s?[.\-\/ ]\s?\d{1,2}\s?[.\-\/ ]\s?(?:19|20)?\d\d(?!\d))?\s*[-\u2013.:,]*\s*(?=\S*[A-Za-z(])/, '');
    s = s.replace(/\s+/g, ' ').replace(/^[\s\-\u2013,:;_]+|[\s\-\u2013,:;_]+$/g, '');
    return (s.charAt(0).toUpperCase() + s.slice(1)).slice(0, 140);
  }
  var KIND = [['Corrigendum', /corrigend|erratum/i], ['Addendum', /addend/i], ['Amendment', /amend/i], ['FAQ', /\bfaqs?\b|frequently asked/i], ['Clarification', /clarif/i], ['SOP', /\bsops?\b|standard operating/i]];
  function kind(t) { for (var i = 0; i < KIND.length; i++) if (KIND[i][1].test(t)) return KIND[i][0]; return ''; }
  var SKIP = {}; ('the of and to in for on with by from at a an is are be as or under per w e f wef dated dt no nos regarding reg respect vide other its this that which will may shall date copy pdf doc docx jpg new order orders om office memorandum circular letter govt government india dept department posts postal ministry central subject sub scan scanned file final img image photo sir upto also all have has been was not it their into any further corrected updated version ver page pages part ref reference issued issue civilian clarification clarifications clarificatory instruction instructions guidelines guideline implementation revised revision rate rates year years quarter jan feb mar apr may jun jul aug sep oct nov dec january february march april june july august september october november december rule rules act acts eng english hindi bilingual handbook manual user book ebook gazette gazettee notification notifications pub upload meeting decision decisions scheme change presentation excel introduction provision permission th rd form forms sop sops faq faqs format list lists portal similar compilation compendium report latest document respective respectively different various certain case cases matter grant purpose serving section division number one two three four five six seven eight nine ten draft pt hcos ministries addendum corrigendum amendment amendments consolidated information wa forwarding sharing employees employee estt').split(' ').forEach(function (w) { SKIP[w] = 1; });
  var SAME = { dearness: 'da', allowance: 'allow', honorarium: 'honor', promotion: 'promo', medical: 'med', reimbursement: 'reimb', recruitment: 'recruit', hospitals: 'hospital', pensioners: 'pension', pensionary: 'pension', pensions: 'pension', transfers: 'transfer', childrens: 'children', cea: 'children education allow', hra: 'house rent allow', ltc: 'leave travel concession', macps: 'macp', sewaks: 'gds', sevaks: 'gds', sevak: 'gds', sewak: 'gds', gramin: 'gds', dak: 'gds', vii: '7th', probationers: 'probation', fixing: 'fixation', commutation: 'commut', commuted: 'commut' };
  function toks(s) {
    s = String(s || '').toLowerCase().replace(new RegExp(DT, 'ig'), ' ').replace(/\b\d+[\d.\/()\-]*[a-z.&()\-]*\b/g, function (m) { return /^(\d(?:th|rd|nd)|\d{4,5})$/.test(m) && !/^(19|20)\d\d$/.test(m) ? m : ' '; });
    var o = {}; (s.match(/[a-z]{2,}|\d(?:th|rd|nd)|\d{4,5}/g) || []).forEach(function (a) {
      (SAME[a] || a).split(' ').forEach(function (b) { if (!SKIP[b]) o[b.replace(/^([a-z]{4,})ies$/, '$1y').replace(/^([a-z]{4,})s$/, '$1')] = 1; });
    });
    return Object.keys(o);
  }

  // ---------- the groups file, joined with what the app holds now ----------
  var F = null, wait = null, M = null, LSK = 'rl_group_refs';
  function load() {
    if (F) return Promise.resolve(F);
    return wait || (wait = Promise.all([fetch(BASE + 'rl-groups.json').then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }),
      // on the blog: the posts that the list of the blog (rl-onblog.json) knows besides
      /blogspot/.test(location.hostname) ? fetch(BASE + 'rl-onblog.json').then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; }) : {},
      // and those of the bulk run (rl-more.js)
      /blogspot/.test(location.hostname) ? new Promise(function (ok) { var go = function () { W.RLMore().then(ok); }; if (W.RLMore) return go(); var s = D.createElement('script'); s.src = BASE + 'rl-more.js'; s.onload = go; s.onerror = function () { ok({ p: [], i: {} }); }; D.head.appendChild(s); }) : { p: [], i: {} }]).then(function (v) { var on = v[1].i || {}, mo = v[2]; Object.keys(mo.i).forEach(function (k) { if (!on[k]) on[k] = mo.i[k]; }); mo.p.forEach(function (a) { if (!on[a[5]]) on[a[5]] = a[1]; }); F = v[0]; F.o.forEach(function (a) { if (!a[9] && on[a[0]]) a[9] = on[a[0]]; }); return F; }, function (e) { wait = null; throw e; }));
  }
  var CORE = {
    items: function () { return W.RLCore.state.items || []; },
    info: function (x) { var v = W.RLCore.view(x); return { title: v.title, om: v.omNo, date: v.issueDate, st: v.status, cat: v.depts[0] || x.category, blog: v.blogUrl }; },
    open: function (id) { location.hash = '#read/' + encodeURIComponent(id); },
    href: function (id) { return '#read/' + encodeURIComponent(id); },
    subject: function (k) { location.hash = k ? '#subject/' + k : '#subjects'; },
    back: function () { if (history.length > 1) history.back(); else location.hash = '#home'; },
    text: function (id) { return W.RLCore.loadText(id).then(function (t) { return (t && t.text) || ''; }); }
  };
  function app() { return W.RLClassic || (W.RLCore ? CORE : BL); }
  function stText(s) { return /^superseded/i.test(s || '') ? 'S' : /^repealed/i.test(s || '') ? 'R' : ''; }
  function seen() { try { return JSON.parse(localStorage.getItem(LSK) || '{}') || {}; } catch (e) { return {}; } }

  function build() {
    var A = app(), items = A.items(), by = {}, R = [], id2 = {}, copies = {}, G = F.g.map(function (g, i) { return { i: i, k: g.k, name: g.n, cat: g.c, o: [], m: g.m, mt: g.t, l: 0 }; });
    items.forEach(function (x) { by[x.id] = x; });
    var any = items.length > 200;   // the app's own list is here
    Object.keys(F.d).forEach(function (id) { id2[id] = F.d[id]; (copies[F.d[id]] = copies[F.d[id]] || []).push(id); });
    F.o.forEach(function (a, n) {
      var o = { i: a[0], t: a[1], d: a[2] || '', n: a[3] || '', k: a[4] || '', s: a[5] || '', c: a[6] || 1, g: a[7] == null ? -1 : a[7], x: a[8] || '', b: a[9] ? BLOGURL + a[9] + '.html' : '', on: true }, f = a[10] || '';
      id2[o.i] = n; R.push(o);
      if (!any) return;
      var x = by[o.i]; if (!x) { var c = (copies[n] || []).filter(function (id) { return by[id]; })[0]; if (c) { x = by[c]; o.i = c; } }
      if (!x) { o.on = false; return; }
      var v = A.info(x), t = clean(v.title), d = iso(v.date);
      if (f.indexOf('t') < 0 && t.length > 2) o.t = t;
      if (f.indexOf('d') < 0 && d) o.d = d;
      if (f.indexOf('n') < 0 && /\d.*\d/.test(v.om || '')) o.n = v.om;
      if (v.st) o.s = stText(v.st);
      if (v.blog) o.b = v.blog;
    });
    M = { A: A, L: [], by: by, items: items, R: R, G: G, id2: id2, any: any, n: items.length, at: Date.now(), out: {}, inn: {}, ob: {} };
    // rulings that came after the file was made
    var nw = [];
    items.forEach(function (x) { if (id2[x.id] == null && String(x.date || '') > F.upto) nw.push(add(x)); });
    nw.forEach(function (n) { var p = place(R[n].t, R[n].x); if (p) R[n].g = p.g; });
    M.nw = nw;
    F.l.forEach(function (l) { link(l[0], l[1]); });
    var S = seen(); nw.forEach(function (n) { if (S[R[n].i]) join(n, S[R[n].i]); });
    R.forEach(function (o, n) { if (o.on && o.g >= 0) G[o.g].o.push(n); });
    G.forEach(function (g) {
      g.o.sort(function (a, b) { return (R[b].d || '0') < (R[a].d || '0') ? -1 : (R[b].d || '0') > (R[a].d || '0') ? 1 : 0; });
      var ds = g.o.map(function (n) { return R[n].d; }).filter(Boolean); g.z = ds[0] || ''; g.a = ds[ds.length - 1] || '';
      g.h = (g.name + ' ' + g.cat.join(' ') + ' ' + g.o.map(function (n) { return R[n].t + ' ' + R[n].n + ' ' + show(R[n].d); }).join(' ')).toLowerCase();
    });
    M.L.forEach(function (l) { if (!R[l[0]].on || !R[l[1]].on) return; var a = R[l[0]].g, b = R[l[1]].g; if (a >= 0) G[a].l++; if (b >= 0 && b !== a) G[b].l++; });
    return M;
  }
  function add(x) {
    var v = M.A.info(x), n = M.R.length;
    M.R.push({ i: x.id, t: clean(v.title) || 'Untitled', d: iso(v.date) || iso(v.title), n: /\d.*\d/.test(v.om || '') ? v.om : '', k: kind(v.title), s: stText(v.st), c: 1, g: -1, x: v.cat || '', b: v.blog || '', on: true });
    M.id2[x.id] = n; return n;
  }
  function link(a, b) { var k = a + '>' + b; if (a === b || M.ob[k]) return; M.ob[k] = 1; M.L.push([a, b]); (M.out[a] = M.out[a] || []).push(b); (M.inn[b] = M.inn[b] || []).push(a); }
  // number and date must both agree
  function join(n, refs) {
    var C = cores(), t = {};
    refs.forEach(function (r) { (C[r[0]] || []).forEach(function (c) { if (c.d && c.d === r[2] && sameSec(r[1], c.sec)) { var m = c.n; if (m == null) m = c.n = add(M.by[c.id]); if (m !== n) { link(n, m); if (M.R[m].g >= 0) t[M.R[m].g] = (t[M.R[m].g] || 0) + 1; } } }); });
    if (M.R[n].g < 0) { var g = Object.keys(t).sort(function (a, b) { return t[b] - t[a]; })[0]; if (g != null) M.R[n].g = +g; }
  }
  // every order number the app or the file knows
  function cores() {
    if (M.C) return M.C;
    var C = M.C = {}, put = function (no, d, q) { var p = /\d/.test(no || '') && parse(no); if (p) (C[p.core] = C[p.core] || []).push({ sec: p.sec, d: d, n: q.n, id: q.id }); };
    M.R.forEach(function (o, n) { if (o.on) put(o.n, o.d, { n: n, id: o.i }); });
    if (M.any) M.items.forEach(function (x) { if (M.id2[x.id] != null) return; var v = M.A.info(x); put(v.om, iso(v.date) || iso(v.title), { id: x.id }); });
    return C;
  }
  function model() { var n = app().items().length; return M && M.n === n && Date.now() - M.at < 20000 ? M : build(); }

  // The subject whose rulings have the most telling title words in common with this one.
  var T = null;
  function place(title, cat, skip) {
    if (!T) {
      T = { v: [], df: {}, N: F.o.length, g: F.g.map(function (g) { return toks(g.n); }) };
      F.o.forEach(function (o, n) { var w = toks(o[1]); T.v[n] = w; w.forEach(function (a) { T.df[a] = (T.df[a] || 0) + 1; }); });
      T.w = function (a) { return Math.log((T.N + 1) / ((T.df[a] || 0) + 0.5)); };
      T.z = T.v.map(function (w) { return Math.sqrt(w.reduce(function (s, a) { var q = T.w(a); return s + q * q; }, 0)) || 1; });
    }
    var w = toks(title), H = {}, z = 0, best = null, next = 0; w.forEach(function (a) { H[a] = T.w(a); z += H[a] * H[a]; }); z = Math.sqrt(z) || 1;
    if (!w.length) return null;
    F.g.forEach(function (g, i) {
      var top = 0, sum = 0, c = 0, near = 0, nz = 0, both = 0;
      g.o.forEach(function (n) { if (n === skip) return; var s = 0, q = 0; T.v[n].forEach(function (a) { if (H[a]) { s += H[a] * H[a]; q += H[a]; } }); s /= z * T.z[n]; c++; sum += s; if (s > top) { top = s; both = q; } });
      if (!c) return;
      T.g[i].forEach(function (a) { var q = T.w(a); nz += q * q; if (H[a]) near += H[a] * H[a]; }); near = near / (z * (Math.sqrt(nz) || 1));
      var s = 0.45 * top + 0.3 * (sum / c) + 0.25 * near; if (g.c.indexOf(cat) >= 0) s += 0.06;
      if (!best || s > best.s) { next = best ? best.s : 0; best = { g: i, s: s, both: both }; } else if (s > next) next = s;
    });
    if (best) best.lead = best.s - next;
    return best && (best.s >= LIM && best.lead >= LEAD && best.both >= SUM) ? best : place.raw ? best : null;
  }
  // measured on the grouped rulings, each hidden in turn: 95 in 100 of those placed find their own subject
  var LIM = 0.55, LEAD = 0.08, SUM = 3.9;

  // A new ruling's own text is read once on this device for the orders it quotes.
  var asked = {};
  function read(n) {
    var o = M.R[n], id = o.i, S = seen(); if (S[id] || asked[id]) return Promise.resolve(false); asked[id] = 1;
    return Promise.resolve(app().text(id)).then(function (t) {
      if (!t || t.length < 40) return false;
      var own = parse(o.n || ''), k = {}, r = [];
      findNos(t.slice(0, 250000)).forEach(function (a) { if (!a.d || own && own.core === a.core || o.d && a.d > o.d) return; var q = a.core + '|' + a.d; if (!k[q] && r.length < 60) { k[q] = 1; r.push([a.core, a.sec.slice(0, 8), a.d]); } });
      S = seen(); S[id] = r; try { localStorage.setItem(LSK, JSON.stringify(S)); } catch (e) {}
      return r.length > 0;
    }).catch(function () { delete asked[id]; return false; });
  }

  // ---------- what it looks like ----------
  var CSS = ':host{all:initial;display:block;--c:var(--card,var(--surface-card,#fff));--i:var(--ink,var(--text-primary,var(--ink-900,#1d1a16)));--s:var(--ink-soft,var(--text-secondary,var(--ink-600,#5f574d)));--l:var(--rule,var(--border-default,var(--ink-200,#ddd6cc)));--a:var(--accent,var(--color-primary,var(--red-600,#B30000)));--f:var(--accent-fill,var(--color-primary,var(--red-600,#B30000)));--o:var(--accent-ink,#fff);--h:var(--font-display,inherit);font-family:var(--font-body,var(--font-sans,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif));font-size:15px;line-height:1.5;color:var(--i)}' +
    ':host([hidden]){display:none}*{box-sizing:border-box}button,input,select{font-family:inherit;color:inherit}:focus-visible{outline:3px solid #FFCB05;outline-offset:2px}' +
    'h1{font:700 27px/1.15 var(--h);margin:0 0 6px;text-wrap:balance}h2{font:700 19px/1.25 var(--h);margin:26px 0 10px}.first{margin-top:4px}.note{font-size:13.5px;color:var(--s);margin:0 0 16px;max-width:64ch}.cat{font-size:13px;font-weight:700;color:var(--s);margin:0 0 2px}' +
    '.q{display:block;width:100%;height:48px;margin:0 0 12px;padding:0 18px;border-radius:var(--search-r,12px);border:1.5px solid var(--l);background:var(--c);font-size:16px;-webkit-appearance:none;appearance:none}.q::placeholder{color:var(--s)}' +
    '.chips{display:flex;gap:8px;overflow-x:auto;padding:2px 2px 8px;margin:0 0 6px;scrollbar-width:none}@media(min-width:700px){.chips{flex-wrap:wrap;overflow:visible}}.chip{flex:none;height:38px;padding:0 15px;border-radius:999px;border:1.5px solid var(--l);background:var(--c);font-weight:700;font-size:13px;cursor:pointer}.chip[aria-pressed=true]{background:var(--f);border-color:var(--f);color:var(--o)}' +
    '.bar{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:4px 0 12px;font-size:13.5px;color:var(--s)}select{height:38px;border-radius:10px;border:1.5px solid var(--l);background:var(--c);color:var(--i);padding:0 8px;font-size:13.5px}' +
    'ul,ol{list-style:none;margin:0;padding:0}.list{display:grid;gap:10px}.sub{width:100%;text-align:left;display:grid;grid-template-columns:1fr auto;gap:2px 14px;align-items:center;background:var(--c);border:1px solid var(--l);border-radius:12px;padding:13px 16px;cursor:pointer}.sub:hover{border-color:var(--a)}.sub .nm{font:700 17px/1.25 var(--h);overflow-wrap:anywhere}.sub .mt{font-size:13px;color:var(--s);grid-column:1}.sub .ct{grid-row:1/3;grid-column:2;text-align:center;min-width:52px;color:var(--s);font-size:11.5px;line-height:1.2}.sub .ct b{display:block;font:700 22px/1.1 var(--h);color:var(--a);font-variant-numeric:tabular-nums}' +
    '.btn{min-height:42px;padding:8px 18px;border-radius:999px;border:1.5px solid var(--l);background:var(--c);color:var(--i);font-weight:700;font-size:13.5px;line-height:1.3;text-align:left;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center}.btn:hover{border-color:var(--a)}.mid{display:flex;margin:16px auto 0}.back{margin:0 0 16px}.acts{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 0}' +
    '.tl{padding:0 0 0 22px;position:relative}.tl:before{content:"";position:absolute;left:6px;top:10px;bottom:24px;width:2px;background:var(--l)}.tl>li{position:relative;margin:0 0 12px}.tl>li:before{content:"";position:absolute;left:-22px;top:18px;width:10px;height:10px;border-radius:50%;background:var(--c);border:3px solid var(--a)}' +
    '.ord{background:var(--c);border:1px solid var(--l);border-radius:12px;padding:12px 15px 13px}.top{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center;font-size:13px;color:var(--s)}.top .d{font-weight:700;color:var(--i);font-variant-numeric:tabular-nums}.no{font:600 12.5px/1.4 ui-monospace,Consolas,monospace;overflow-wrap:anywhere}.k{font-size:11.5px;font-weight:700;padding:1px 9px;border-radius:999px;border:1px solid var(--l);color:var(--i)}.k.S{background:#FCEFD6;border-color:#FCEFD6;color:#7A4C00}' +
    '.ti{display:block;margin:3px 0 0;font:700 16.5px/1.32 var(--h);color:var(--i);text-decoration:none;cursor:pointer;overflow-wrap:anywhere}.ti:hover{color:var(--a);text-decoration:underline;text-underline-offset:3px}' +
    '.cn{margin:9px 0 0;display:grid;gap:7px}.cn>div{display:grid;grid-template-columns:104px 1fr;gap:8px;font-size:13px}.lb{color:var(--s);padding-top:5px}.v{display:flex;flex-wrap:wrap;gap:6px;min-width:0}.lk{max-width:100%;color:var(--i);text-decoration:none;border:1px solid var(--l);border-radius:9px;padding:5px 10px;font-size:13px;line-height:1.35;cursor:pointer;overflow-wrap:anywhere}.lk:hover{border-color:var(--a)}.lk b{font-weight:700;font-variant-numeric:tabular-nums}.lk i{font-style:normal;color:var(--s)}' +
    '.miss{border:1px solid var(--l);border-radius:12px;overflow:hidden}.miss li{display:flex;flex-wrap:wrap;justify-content:space-between;gap:2px 14px;padding:9px 15px;border-top:1px solid var(--l);font-size:13.5px}.miss li:first-child{border-top:0}.empty{padding:26px 0;color:var(--s)}.row{display:grid;gap:8px}' +
    ':host(.cl) h2{display:flex;align-items:center;gap:8px;font-size:16px;margin:24px 0 10px}:host(.cl) h2:before{content:"";flex:none;width:3px;height:16px;border-radius:2px;background:var(--rl-grad,var(--a))}:host(.cl) .first{margin-top:0}' +
    '.over{height:100%;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;background:var(--ink-50,#f7f6f4)}.head{position:sticky;top:0;z-index:2;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 16px;background:var(--c);border-bottom:1px solid var(--l);font:700 17px/1.2 var(--h)}.page{max-width:860px;margin:0 auto;padding:20px 16px 90px}' +
    '@media(max-width:560px){h1{font-size:24px}.cn>div{grid-template-columns:1fr;gap:2px}.lb{padding:0}}@media print{:host{display:none!important}}';
  function e(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function pl(n, a) { return n.toLocaleString('en-IN') + ' ' + a + (n === 1 ? '' : 's'); }
  function room(host) {
    var r = host.shadowRoot; if (r) return r.__in;
    r = host.attachShadow({ mode: 'open' }); r.innerHTML = '<style>' + CSS + '</style><div></div>'; r.__in = r.lastChild;
    r.addEventListener('click', function (ev) { tap(ev, host); });
    r.addEventListener('input', function (ev) { if (ev.target.matches('.q')) { V.q = ev.target.value; V.m = 30; rows(host); } });
    r.addEventListener('change', function (ev) { if (ev.target.matches('select')) { V.s = ev.target.value; rows(host); } });
    return r.__in;
  }
  function away(o) { return app() === BL && !o.b; }
  function hrefOf(o) { return app().href(o.i, o); }
  // the app is for the administrator: on the blog, an order that is not there yet is named without a link
  function shut(o) { return app() === BL && !(o && o.b); }
  function a_(cls, n, inner) { var o = M.R[n]; if (shut(o)) return '<span class="' + cls + '" style="cursor:default">' + inner + '</span>'; return '<a class="' + cls + '" data-o="' + e(o.i) + '" href="' + e(hrefOf(o)) + '"' + (away(o) ? ' target="_blank" rel="noopener"' : '') + '>' + inner + '</a>'; }
  function pill(o) { return (o.k ? '<span class="k">' + o.k + '</span>' : '') + (o.s === 'S' ? '<span class="k S">Superseded</span>' : o.s === 'R' ? '<span class="k S">Repealed</span>' : '') + (o.c > 1 ? '<span>' + o.c + ' copies filed</span>' : ''); }
  function head(o) { return '<div class="top"><span class="d">' + (show(o.d) || 'Date not read') + '</span>' + (o.n ? '<span class="no">' + e(o.n) + '</span>' : '') + pill(o) + '</div>'; }
  function live(v) { return (v || []).filter(function (n) { return M.R[n].on; }).sort(function (a, b) { return (M.R[b].d || '0') < (M.R[a].d || '0') ? -1 : 1; }); }
  function chips(n, here) {
    function r(l, v) {
      return v.length ? '<div><span class="lb">' + l + '</span><span class="v">' + v.slice(0, 8).map(function (k) { var o = M.R[k]; return a_('lk', k, (o.d ? '<b>' + show(o.d) + '</b> ' : '') + e(o.t) + (o.g >= 0 && o.g !== here ? ' <i>\u00b7 in ' + e(M.G[o.g].name) + '</i>' : '')); }).join('') + (v.length > 8 ? '<span class="lb">and ' + (v.length - 8) + ' more</span>' : '') + '</span></div>' : '';
    }
    var h = r('Refers to', live(M.out[n])) + r('Referred to by', live(M.inn[n])); return h ? '<div class="cn">' + h + '</div>' : '';
  }

  // ---------- on an open ruling ----------
  function idx(id) { if (M.id2[id] != null) return M.id2[id]; return null; }
  function connect(host, id) {
    var n = idx(id), box = room(host), h = '';
    if (n != null) {
      var o = M.R[n], g = o.g >= 0 ? M.G[o.g] : null, a = live(M.out[n]), b = live(M.inn[n]), first = true;
      var sec = function (t, v, max) {
        if (!v.length) return '';
        var s = '<h2' + (first ? ' class="first"' : '') + '>' + t + '</h2><ul class="row">' + v.map(function (k, i) { var q = M.R[k]; return '<li class="ord"' + (i >= max ? ' hidden' : '') + '>' + head(q) + a_('ti', k, e(q.t)) + '</li>'; }).join('') + '</ul>' + (v.length > max ? '<div class="acts"><button class="btn" data-more="1">Show ' + (v.length - max) + ' more</button></div>' : '');
        first = false; return s;
      };
      var same = g ? g.o.filter(function (k) { return k !== n && a.indexOf(k) < 0 && b.indexOf(k) < 0; }) : [];
      h = sec('This order refers to', a, 6) + sec('Later orders that refer to this one', b, 6) + sec('Same subject', same.slice(0, 5), 5);
      if (g && g.o.length > 1) h += '<div class="acts"><button class="btn" data-g="' + e(g.k) + '">See all ' + g.o.length + ' in ' + e(g.name) + '</button></div>';
    }
    if (box.__h === h) return; box.__h = h; box.innerHTML = h;
    host.hidden = !h; host.style.display = h ? '' : 'none';
    var had = host.hasAttribute('data-rl-jumpto'), want = !!h && !(host.closest('.rl-side') && W.innerWidth > 860);
    if (want !== had) { if (want) host.setAttribute('data-rl-jumpto', 'Connected orders'); else host.removeAttribute('data-rl-jumpto'); D.querySelectorAll('[data-rl-doc],.post-body [data-rl-sec="document"],.post-body').forEach(function (r) { r.__rjSig = ''; }); host.parentNode.appendChild(D.createComment('')).remove(); }
    // newer rulings of this subject may quote this one: read them once
    var todo = []; if (n != null) { if (M.nw.indexOf(n) >= 0) todo.push(n); if (M.R[n].g >= 0) M.G[M.R[n].g].o.forEach(function (k) { if (k !== n && M.nw.indexOf(k) >= 0 && todo.length < 4) todo.push(k); }); }
    if (todo.length) Promise.all(todo.map(read)).then(function (r) { if (r.some(Boolean)) { M = null; look(true); } });
  }

  // ---------- the Subjects page ----------
  var V = { q: '', c: '', s: 'n', m: 30 }, pos = {};
  function pick() {
    var q = V.q.toLowerCase().split(/\s+/).filter(Boolean);
    var L = M.G.filter(function (g) { return g.o.length && (!V.c || g.cat.indexOf(V.c) >= 0) && q.every(function (w) { return g.h.indexOf(w) >= 0; }); });
    return L.sort(V.s === 'n' ? function (a, b) { return b.o.length - a.o.length || b.l - a.l; } : V.s === 'z' ? function (a, b) { return b.z < a.z ? -1 : b.z > a.z ? 1 : 0; } : function (a, b) { return a.name.localeCompare(b.name); });
  }
  function rows(host) {
    var r = host.shadowRoot, L = pick();
    r.querySelector('.n').textContent = pl(L.length, 'subject');
    r.querySelector('.list').innerHTML = L.slice(0, V.m).map(function (g) {
      var y = g.a ? (g.a.slice(0, 4) === g.z.slice(0, 4) ? g.a.slice(0, 4) : g.a.slice(0, 4) + ' to ' + g.z.slice(0, 4)) : '';
      return '<li><button class="sub" data-g="' + e(g.k) + '"><span class="nm">' + e(g.name) + '</span><span class="mt">' + e(g.cat[0] || '') + (y ? ' \u00b7 ' + y : '') + (g.l ? ' \u00b7 ' + pl(g.l, 'connected reference') : '') + '</span><span class="ct"><b>' + g.o.length + '</b>' + (g.o.length === 1 ? 'ruling' : 'rulings') + '</span></button></li>';
    }).join('') || '<li class="empty">No subject matches that. Try a shorter word.</li>';
    r.querySelector('.mid').style.display = L.length > V.m ? '' : 'none';
  }
  function backBtn(t) { return app() === CORE ? '<button class="btn back" data-back="1">' + t + '</button>' : ''; }
  function subjects(host, key) {
    var box = room(host), g = key && M.G.filter(function (x) { return x.k === key; })[0], h;
    if (!g) {
      var n = M.G.reduce(function (a, x) { return a + x.o.length; }, 0), cats = {}; M.G.forEach(function (x) { if (x.o.length) cats[x.cat[0]] = (cats[x.cat[0]] || 0) + 1; });
      var CL = Object.keys(cats).sort(function (a, b) { return cats[b] - cats[a]; }).slice(0, 18);
      h = backBtn('Back') + '<h1>Subjects</h1><p class="note">' + n.toLocaleString('en-IN') + (M.any ? ' of ' + M.items.length.toLocaleString('en-IN') : '') + ' rulings, grouped by subject and by the orders they refer to. The rest stand alone or repeat another copy.</p>' +
        '<input class="q" type="search" aria-label="Search subjects" placeholder="Search a subject, order number or date" value="' + e(V.q) + '">' +
        '<div class="chips"><button class="chip" data-c="" aria-pressed="' + !V.c + '">All</button>' + CL.map(function (c) { return '<button class="chip" data-c="' + e(c) + '" aria-pressed="' + (V.c === c) + '">' + e(c) + '</button>'; }).join('') + '</div>' +
        '<div class="bar"><span class="n" role="status"></span><select aria-label="Sort"><option value="n">Most rulings</option><option value="z">Latest order</option><option value="a">A to Z</option></select></div><ul class="list"></ul><button class="btn mid" data-next="1">Show more</button>';
      box.innerHTML = h; host.shadowRoot.querySelector('select').value = V.s; rows(host);
    } else {
      var C = cores(), miss = g.m.filter(function (x) { var p = parse(x[0]); return !(p && (C[p.core] || []).some(function (c) { return c.d === x[1] && sameSec(p.sec, c.sec); })); }), more = g.mt - g.m.length;
      box.innerHTML = backBtn('Back') + '<p class="cat">' + e(g.cat.join(' \u00b7 ')) + '</p><h1>' + e(g.name) + '</h1><p class="note">' + pl(g.o.length, 'ruling') + ', newest first.' + (g.l ? ' \u201cRefers to\u201d appears where one order quotes another\u2019s number and date.' : '') + '</p>' +
        '<ol class="tl">' + g.o.map(function (n) { var o = M.R[n]; return '<li><div class="ord">' + head(o) + a_('ti', n, e(o.t)) + chips(n, g.i) + '</div></li>'; }).join('') + '</ol>' +
        (miss.length ? '<h2>Mentioned in these orders, but not in the app</h2><p class="note">Numbers are as printed in the orders.</p><ul class="miss">' + miss.map(function (x) { return '<li><span class="no">' + e(x[0]) + '</span><span>dated ' + show(x[1]) + '</span></li>'; }).join('') + (more > 0 ? '<li><span>and ' + more + ' more</span></li>' : '') + '</ul>' : '') +
        (app() === CORE ? '' : '<div class="acts"><button class="btn" data-g="">All subjects</button></div>');
    }
    var s = scroller(host), y = pos[key || ''] || 0; delete pos[key || '']; if (s) s.scrollTop = y;
  }
  function scroller(host) { return host.closest('.rl-scroll') || (host.__over ? host.shadowRoot.querySelector('.over') : D.scrollingElement); }
  function tap(ev, host) {
    var t = ev.target.closest('[data-o],[data-g],[data-c],[data-next],[data-more],[data-back],[data-x]'); if (!t) return;
    var x = t.dataset, sub = host.hasAttribute('data-rl-subjects');
    if (x.o != null) { if (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.button || app() === BL) return; ev.preventDefault(); if (sub) keep(host); app().open(x.o); }
    else if (x.g != null) { if (sub) keep(host); delete pos[x.g]; app().subject(x.g); }
    else if (x.c != null) { V.c = x.c; V.m = 30; host.shadowRoot.querySelectorAll('.chip').forEach(function (b) { b.setAttribute('aria-pressed', b === t); }); rows(host); }
    else if (x.next) { V.m += 60; rows(host); }
    else if (x.more) { var ul = t.parentNode.previousElementSibling; ul.querySelectorAll('[hidden]').forEach(function (l) { l.hidden = false; }); t.parentNode.remove(); }
    else if (x.back) app().back();
    else if (x.x) BL.shut();
  }
  function keep(host) { var s = scroller(host); if (s) pos[host.getAttribute('data-rl-subjects') || ''] = s.scrollTop; }

  // ---------- orders quoted inside the text become links ----------
  // Only where it is certain: the same number and section, and the same date when the text gives one; without a date
  // only when a single ruling has that number. The links are drawn on the page and never become part of a post.
  var LK = 'data-rl-ref', NOLK = 'a[href],button,[data-rl-jump],[data-rl-jumpnav],.rltoc,script,style,textarea,select', BLK = 'p,td,th,li,div,h1,h2,h3,h4,h5,h6,pre,blockquote';
  function target(q, self) {
    if (!M.num) { M.num = {}; M.R.forEach(function (o, n) { if (!o.on || !o.n) return; var p = parse(o.n); if (p) (M.num[p.core] = M.num[p.core] || []).push([n, p.sec]); }); }
    var me = self == null ? null : M.R[self], own = me && me.n ? parse(me.n) : null, c = (M.num[q.core] || []).filter(function (x) { return x[0] !== self && sameSec(q.sec, x[1]) && (app() !== BL || M.R[x[0]].b); });
    if (q.d) { if (me && q.d === me.d && own && own.core === q.core) return null; c = c.filter(function (x) { return M.R[x[0]].d === q.d; }); return c.length ? M.R[c[0][0]] : null; }
    if (own && own.core === q.core || !q.sec) return null;
    return c.length === 1 && c[0][1] ? M.R[c[0][0]] : null;
  }
  function unlink(root) { root.querySelectorAll('a[' + LK + ']').forEach(function (a) { var p = a.parentNode; while (a.firstChild) p.insertBefore(a.firstChild, a); a.remove(); p.normalize(); }); root.__rlk = ''; }
  function linkBlock(b, self) {
    var w = D.createTreeWalker(b, 4, { acceptNode: function (n) { var p = n.parentElement; return p.closest(BLK) !== b || p.closest(NOLK) ? 2 : 1; } }), N = [], t = '', n;
    while ((n = w.nextNode())) { N.push([n, t.length]); t += n.nodeValue; }
    if (t.length < 8 || !/\d\s?[\/\-\u2013(]/.test(t)) return;
    findNos(t).reverse().forEach(function (q) {
      if (!q.d && /^[\s\u2060]*(?:(?:f|file|letter|circular)?\.?\s*no\.?\s*[:.\-]*\s*)?$/i.test(t.slice(0, q.a))) return;   // the letter's own number at its head
      var o = target(q, self); if (!o || q.z <= q.a || shut(o)) return;
      for (var i = N.length - 1; i >= 0; i--) {
        var x = N[i][0], s = Math.max(q.a, N[i][1]) - N[i][1], z = Math.min(q.z, N[i][1] + x.nodeValue.length) - N[i][1]; if (z <= s || !x.nodeValue.slice(s, z).trim()) continue;
        if (z < x.nodeValue.length) x.splitText(z); var y = s ? x.splitText(s) : x, a = D.createElement('a');
        a.setAttribute(LK, o.i); a.href = app().href(o.i, o); a.title = 'Opens: ' + (o.d ? show(o.d) + ' \u2013 ' : '') + o.t; a.style.cssText = 'color:inherit;text-decoration:underline;text-decoration-color:#B30000;text-decoration-thickness:2px;text-underline-offset:3px;cursor:pointer';
        y.parentNode.insertBefore(a, y); a.appendChild(y);
      }
    });
  }
  function linkAll() {
    if (!M || !M.any && app() !== BL) return;
    var R = app() === BL ? [BL.body && (BL.body.querySelector('[data-rl-sec="document"]') || BL.body)] : Array.prototype.slice.call(D.querySelectorAll('[data-rl-doc]')), h = D.querySelector('[data-rl-conn]'), id = h ? h.getAttribute('data-rl-conn') : '';
    R.forEach(function (root) {
      if (!root) return; if (root.isContentEditable || root.closest('[data-doc-editor]') || root.querySelector('[contenteditable="true"]')) { if (root.__rlk) unlink(root); return; }
      var bx = root.closest('[data-id]'), me = bx && bx.getAttribute('data-id') || id, k = me + '|' + M.n; if (!me || root.__rlk === k) return; root.__rlk = k;
      var self = M.id2[me], L = Array.prototype.slice.call(root.querySelectorAll(BLK)), i = 0; L.unshift(root);
      (function go() { if (!root.isConnected || root.__rlk !== k) return; var t = Date.now(); while (i < L.length && Date.now() - t < 12) { try { linkBlock(L[i], self); } catch (er) {} i++; } if (i < L.length) setTimeout(go, 16); })();
    });
  }
  D.addEventListener('click', function (ev) {
    var a = ev.target.closest && ev.target.closest('a[' + LK + ']'); if (!a || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.button || app() === BL) return; ev.preventDefault(); ev.stopPropagation(); app().open(a.getAttribute(LK));
  }, true);

  // ---------- on the page ----------
  var tm = 0, again = false;
  function look(force) { again = again || force === true; if (tm) return; tm = setTimeout(function () { tm = 0; run(); }, 20); }
  function run() {
    if (app() === BL) BL.host();
    var a = D.querySelectorAll('[data-rl-conn],[data-rl-subjects]'); if (!a.length) return;
    var all = again, todo = Array.prototype.filter.call(a, function (h) { return all || h.__key !== keyOf(h); });
    if (M) linkAll(); if (!todo.length) return;
    todo.forEach(function (h) { if (h.hasAttribute('data-rl-subjects') && !h.shadowRoot) room(h).innerHTML = '<p class="empty">Loading the subjects\u2026</p>'; });
    load().then(function () {
      again = false; model();
      todo.forEach(function (h) { if (!h.isConnected) return; h.__key = keyOf(h); try { if (app() === W.RLClassic || app() === BL) h.classList.add('cl'); if (h.hasAttribute('data-rl-subjects')) subjects(h, h.getAttribute('data-rl-subjects')); else connect(h, h.getAttribute('data-rl-conn')); } catch (er) { if (W.console) console.warn('groups', er); } }); linkAll();
    }, function () { todo.forEach(function (h) { if (h.isConnected && h.hasAttribute('data-rl-subjects')) room(h).innerHTML = backBtn('Back') + '<p class="empty">The subjects could not be loaded. Check the connection and open this page again.</p>'; }); });
  }
  // the page is drawn again when the app's list has arrived or grown
  function keyOf(h) { return (h.getAttribute('data-rl-conn') || h.getAttribute('data-rl-subjects') || '') + '|' + (app() === BL ? 0 : app().items().length); }

  // ---------- the blog ----------
  var BL = {
    it: [],
    items: function () { return BL.it; },
    info: function (x) { return x; },
    open: function () {},
    href: function (id, o) { return o && o.b ? o.b : APPURL + '?doc=' + encodeURIComponent(id); },
    text: function () { var d = BL.body && (BL.body.querySelector('[data-rl-sec="document"]') || BL.body); return Promise.resolve(d ? d.textContent : ''); },
    host: function () {
      var P = D.querySelectorAll('.post-body'); if (P.length !== 1) return;
      var b = BL.body = P[0], h = BL.h, side = b.querySelector(':scope > .rl-side'), cm = D.getElementById('comments');
      if (b.querySelector('[contenteditable="true"]') || b.isContentEditable) { if (h) h.remove(); return; }
      if (!h) {
        if (!F) { load().then(function () { look(); }, function () {}); return; }
        var id = BL.find(b); if (!id) { BL.none = true; return; }
        // .rltoc: the blog takes these out of a post before saving it
        h = BL.h = D.createElement('div'); h.className = 'rltoc'; h.setAttribute('data-rl-conn', id); h.setAttribute('contenteditable', 'false'); h.setAttribute('translate', 'no');
        h.style.cssText = 'position:static;margin:26px 0 24px;padding:0;border:0;background:none;box-shadow:none;border-radius:0;text-indent:0';
      }
      var par = side || b, bef = side && cm && cm.parentNode === side ? cm : null;
      if (h.parentNode !== par || (bef ? h.nextElementSibling !== bef : par.lastElementChild !== h)) par.insertBefore(h, bef);
    },
    // the ruling a post is about: by its address, else by its source PDF
    find: function (b) {
      if (BL.none) return '';
      var p = location.pathname.replace(/^\//, '').replace(/\.html$/, ''), i, m = null, l = b.querySelector('[data-rl-sec="source"] a[href*="/d/"]') || b.querySelector('a[href*="drive.google.com/file/d/"]');
      for (i = 0; i < F.o.length; i++) if (F.o[i][9] === p) return F.o[i][0];
      if (l) m = /\/d\/([\w-]{20,})/.exec(l.getAttribute('href')); if (!m) return '';
      if (F.d[m[1]] != null) return m[1];
      for (i = 0; i < F.o.length; i++) if (F.o[i][0] === m[1]) return m[1];
      // not in the file: only posts newer than it are placed
      var ym = /^(\d{4})\/(\d\d)\//.exec(p); if (!ym || ym[1] + '-' + ym[2] < F.upto.slice(0, 7)) return '';
      var t = D.querySelector('.post h1,h1.post-title,.post-title'), nm = t ? t.textContent.trim() : D.title, mt = b.querySelector('[data-rl-sec="meta"]'), no = mt && /OM No\.?\s*([\s\S]{4,60}?)\s*(?:Date|OM date|Effective|$)/i.exec(mt.textContent);
      BL.it = [{ id: m[1], date: '9999', title: nm, om: no ? no[1].trim() : '', cat: '', st: '', blog: location.href.split(/[?#]/)[0] }];
      return m[1];
    },
    // the Subjects page opens over the post; the phone's Back button closes it
    subject: function (k) { try { history.pushState({ rlg: k || '' }, ''); BL.deep = (BL.deep || 0) + 1; } catch (er) {} BL.draw(k); },
    draw: function (k) {
      var o = BL.o;
      if (!o) {
        o = BL.o = D.createElement('div'); o.setAttribute('data-rl-over', '1'); o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', 'Rulings by subject');
        o.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:block'; o.__over = true; o.setAttribute('data-rl-subjects', k || ''); o.className = 'cl'; D.body.appendChild(o);
        var r = room(o), s = r.parentNode; r.className = 'over'; r.innerHTML = '<div class="head"><span>Rulings by subject</span><button class="btn" data-x="1">Close</button></div><div class="page"></div>'; s.__in = r.lastChild;
        D.documentElement.style.overflow = 'hidden'; s.querySelector('[data-x]').focus();
      }
      o.setAttribute('data-rl-subjects', k || ''); look();
    },
    gone: function () { if (BL.o) { BL.o.remove(); BL.o = null; D.documentElement.style.overflow = ''; } BL.deep = 0; },
    shut: function () { var n = BL.deep || 0; BL.gone(); if (n) history.go(-n); }
  };
  W.addEventListener('popstate', function (ev) { if (app() !== BL) return; var s = ev.state; if (s && s.rlg != null && BL.o) { BL.deep--; BL.draw(s.rlg); } else if (BL.o) BL.gone(); });
  D.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && BL.o) BL.shut(); });

  function start() {
    var s = D.createElement('style'); s.textContent = '@media print{[data-rl-conn],[data-rl-over]{display:none!important}}'; D.head.appendChild(s);
    look();
    new MutationObserver(function () { look(); }).observe(D.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-rl-conn', 'data-rl-subjects', 'contenteditable'] });
  }
  W.RLGroups = { look: look, load: load, model: function () { return model(); }, find: findNos, place: place, parse: parse, clean: clean, unlink: unlink };
  if (D.body) start(); else D.addEventListener('DOMContentLoaded', start);
})(window, document);
