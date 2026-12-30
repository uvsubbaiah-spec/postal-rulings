/* OM dates, and lists in OM date order: one file for the four app looks and the blog.
   A ruling's OM date is, in this order: the date its title starts with, the issue date an
   administrator gave, the list below (read from the documents), any full date in the title,
   and for a newly added ruling the "Dated …" line of its text. Rulings without any date go
   last, unless their title gives a month or a year, which then decides the place.
   rl-blog.js uses it for the lists on the blog. */
(function (W, D) {
  'use strict';
  if (W.RLOrder) return;
  var MO = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  var MN = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
  var TOP = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
  function p2(n) { return ('0' + n).slice(-2); }
  function mk(y, m, d) {
    y = +y; m = +m; d = +d; if (y < 100) y += y < 50 ? 2000 : 1900;
    if (!(y >= 1947 && m >= 1 && m <= 12 && d >= 1 && d <= new Date(y, m, 0).getDate())) return '';
    var s = y + '-' + p2(m) + '-' + p2(d); return s <= TOP ? s : '';
  }
  function mon(s) { return MO[s.slice(0, 3).toLowerCase()]; }
  // the first match of a pattern that is a real date
  function first(re, s, f) { var m; re.lastIndex = 0; while ((m = re.exec(s))) { var d = f(m); if (d) return d; if (!re.global) break; } return ''; }
  var LEADD = /^[^A-Za-z0-9]*(?:\d{1,2}[.)]\s+)?(\d{1,2})[.\-\/](\d{1,2})[.\-\/]((?:19|20)?\d\d)(?![\d\/]|[.\-_]\d|[\-_ .(]{0,2}(?:Estt|E\.|PPW|P&PW|EV|SPB))/i;
  function lead(s) { var m = LEADD.exec(s || ''); return m && !/^[\s_]*(?:to|till|up ?to)\b/i.test(s.slice(m[0].length)) ? mk(m[3], m[2], m[1]) : ''; }
  var SNAP = /whats ?app|^img|screenshot|^doc[-_ ]\d|^photo/i;
  var FILE = '(?![\\d\\/]|[\\-_ .(]{0,2}(?:Estt|E\\.|PPW|P&PW|FR|Pay|EV|SPB|IC\\b|LI\\b))';
  var T1 = [
    [/(?:\bdt|dated?|dtd|w\.?e\.?f)[.:\s]*(\d{1,2})[.\-\/](\d{1,2})[.\-\/]((?:19|20)?\d\d)(?!\d)/gi, function (m) { return mk(m[3], m[2], m[1]); }],
    [/(?:^|\D)([0-3]\d)([01]\d)((?:19|20)\d\d)(?!\d)/g, function (m) { return mk(m[3], m[2], m[1]); }],
    [new RegExp('(?:^|[^\\d\\/])(\\d{1,2}) ?[.\\-\\/] ?(\\d{1,2}) ?[.\\-\\/] ?((?:19|20)\\d\\d)' + FILE, 'g'), function (m) { return mk(m[3], m[2], m[1]); }],
    [/(?:^|\D)((?:19|20)\d\d)[.\-\/_](\d{1,2})[.\-\/_](\d{1,2})(?!\d)/g, function (m) { return mk(m[1], m[2], m[3]); }],
    [new RegExp('(?:^|\\D)(\\d{1,2})(?:st|nd|rd|th)?[\\s.,_\\-]*(?:of\\s+)?' + MN + '[\\s.,_\\-]*((?:19|20)\\d\\d)(?!\\d)', 'gi'), function (m) { return mk(m[3], mon(m[2]), m[1]); }],
    [/[A-Za-z]-(\d{1,2})\.(\d{1,2})\.(\d\d)(?![\d.])/g, function (m) { return mk(m[3], m[2], m[1]); }],
    [/(?:^|[^\d\/.\-])(\d{1,2})[.\-](\d{1,2})[.\-](\d\d)(?![\d\-.\/]|[\-_ ]?(?:Estt|Pt|E\.|PPW))/g, function (m) { return mk(m[3], m[2], m[1]); }]
  ];
  // "w.e.f. 01.04.2017", "up to 31.12.2021", "01.07.2022 to 30.09.2022" and "as on" say what an order covers, not when it was issued
  function scan(s, loose) {
    s = s || ''; if (SNAP.test(s)) return '';
    for (var i = 0; i < T1.length; i++) { var d = first(T1[i][0], s, function (m) {
      var pre = s.slice(0, m.index + (/^\D/.test(m[0]) ? 1 : 0)), post = s.slice(m.index + m[0].length);
      if (!loose && (/(?:w\.? ?e\.? ?f\.?|with effect|up ?to|upto|\bfrom|\btill|\bsince|\bas on|\bto|\bheld(?: on)?|\d\s*-)[.:\s_]*$/i.test(pre) || /^w/i.test(m[0]) || /^[\s_]*(?:to|till|up ?to|\-|–)[\s_]*\d{1,2}[.\-\/]\d/i.test(post))) return '';
      return T1[i][1](m);
    }); if (d) return d; } return '';
  }
  function title(s) { return scan(s, false); }
  // a month and a year, or a year, in the title: where it belongs, not its date
  function near(s) {
    s = s || ''; if (SNAP.test(s)) return ''; var a = scan(s, true); if (a) return a.slice(0, 8) + '00';
    var m = new RegExp('(?:^|[^a-z])' + MN + '[\\s.,_\\-’\']*((?:19|20)\\d\\d)(?!\\d)', 'i').exec(s), y = +TOP.slice(0, 4);
    if (m && +m[2] >= 1947 && +m[2] <= y) return m[2] + '-' + p2(mon(m[1])) + '-00';
    m = first(/(?:^|\D)((?:19|20)\d\d)([01]\d)([0-3]\d)(?:\d{4,6})?(?!\d)/g, s, function (k) { return mk(k[1], k[2], k[3]); }); if (m) return m.slice(0, 8) + '00';
    m = /(?:^|[^\d.\/])((?:19[5-9]|20[0-9])\d)(?![\d\/])/.exec(s); return m && +m[1] <= y ? m[1] + '-00-00' : '';
  }
  // the "Dated …" line at the head of the text; a date that belongs to a quoted order is passed over
  var DT = '(?:(\\d{1,2}) ?[.,\\-\\/] ?(\\d{1,2}) ?[.,\\-\\/] ?((?:19|20)?\\d\\d)(?!\\d)|(\\d{1,2})\\s*(?:st|nd|rd|th|["\'”“’*°]+)?[\\s.,\\-]*(?:day\\s+of\\s+|of\\s+)?' + MN + '[\\s.,\\-’\']*((?:19|20)\\d\\d)(?!\\d)|' + MN + '[\\s.,\\-]*(\\d{1,2})(?:st|nd|rd|th)?[\\s.,]+((?:19|20)\\d\\d)(?!\\d))';
  var TX = new RegExp('(?:\\bdat[ea]d?\\b|\\bdt\\b\\.?|दिनांक|\\bdelhi\\b)[^\\w\\n]{0,8}(?:-?\\s*1100\\d\\d\\W{0,6})?(?:\\s*\\n\\s*)?(?:dat[ea]d?\\W{0,6})?(?:the\\s+)?' + DT, 'gi');
  function text(t, up) {
    var h = String(t || '').slice(0, 1800); if (h.length < 60) return ''; var end = up ? String(up).slice(0, 10) : TOP;
    // where the letter itself begins: if a "Dated" line above it cannot be read, a date further down is another order's
    var sj = h.search(/\bsub(?:ject)?\s*[:.\-]|undersigned|विषय/i), hd = sj > 0 ? /(?:\bdat[ea]d\b|\bdt\b\.|दिनांक)/i.exec(h.slice(0, sj)) : null;
    if (hd && /\b(?:no|letter|o\.?m)\.?[^\n]{0,40}$/i.test(h.slice(Math.max(0, hd.index - 60), hd.index))) hd = null;
    return first(TX, h, function (m) {
      var pre = h.slice(Math.max(0, m.index - 110), m.index);
      if (/(?:vide|refer\w*|reference|\bO\.?M\.?|letter|orders?|memorandum|notification|circular|even n\w*\W*)[^\n]{0,40}$/i.test(pre) && !/(?:office memorandum|order|circular|notification)\s*$/i.test(pre)) return '';
      if (hd && m.index > sj) return '';
      var d = m[1] ? mk(m[3], m[2], m[1]) : m[4] ? mk(m[6], mon(m[5]), m[4]) : mk(m[9], mon(m[7]), m[8]); return d <= end ? d : '';
    });
  }

  // ---------- the date and the place of one ruling ----------
  var me = D.currentScript && D.currentScript.src, BASE = me ? me.replace(/rl-order\.js.*$/, '') : '', K1 = 'rl_dates_v1', K2 = 'rl_dates_new';
  function get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function put(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  var F = get(K1) || { at: '', d: {} }, NEW = get(K2) || {}, memo = {}, subs = [];
  var full = function (s) { return !!s && s.slice(-2) !== '00'; };
  function iso(v) { v = String(v || '').trim(); if (!v || /T\d\d:/.test(v)) return ''; var m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(v); return m ? mk(m[1], m[2], m[3]) : lead(v) || title(v); }
  // [the OM date or '', what the ruling is sorted by]
  function of(x, o) {
    o = o || {}; var n = String(x.name || ''), t = String(o.title || ''), k = n + '|' + t + '|' + (o.issueDate || ''), c = memo[x.id];
    if (c && c[0] === k) return c[1];
    var f = F.d[x.id] || '', d = lead(t) || lead(n) || iso(o.issueDate) || (full(f) ? f : '') || title(t) || title(n) || NEW[x.id] || '';
    var r = [d, d || near(t) || near(n) || f]; memo[x.id] = [k, r]; return r;
  }
  // newest OM date first; rulings without a date last, the latest upload first
  function sort(items, ov) {
    return items.map(function (x, i) { return { x: x, i: i, k: of(x, ov && ov(x))[1], u: String(x.date || '') }; }).sort(function (a, b) {
      return a.k === b.k ? (a.u === b.u ? a.i - b.i : a.u < b.u ? 1 : -1) : a.k < b.k ? 1 : -1;
    }).map(function (r) { return r.x; });
  }
  function tell() { memo = {}; subs.forEach(function (f) { try { f(); } catch (e) {} }); }
  // A ruling added after the list was made: its own "Dated …" line is read once on this device.
  function learn() {
    var A = W.RLClassic, C = W.RLCore, items = A ? A.items() : C ? C.state.items || [] : [], read = A ? A.text : C ? function (id) { return C.loadText(id).then(function (t) { return (t && t.text) || ''; }); } : null;
    if (!read || !F.at || items.length < 50) return;
    var L = items.filter(function (x) { return String(x.date || '') > F.at && NEW[x.id] === undefined && !F.d[x.id] && !of(x, A ? { title: A.info(x).title, issueDate: A.info(x).date } : C.state.ov[x.id])[0]; }).slice(0, 8), any = false;
    (function next() {
      var x = L.shift(); if (!x) { if (any) { put(K2, NEW); tell(); } return; }
      Promise.resolve(read(x.id)).then(function (t) { if (t && t.length > 40) { NEW[x.id] = text(t, x.date); any = true; } }).catch(function () {}).then(next);
    })();
  }
  W.RLOrder = {
    date: function (x, o) { return of(x, o)[0]; }, key: function (x, o) { return of(x, o)[1]; }, sort: sort,
    lead: lead, title: title, near: near, text: text, iso: iso, base: BASE,
    on: function (f) { subs.push(f); }
  };
  fetch(BASE + 'rl-dates.json').then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (j) {
    if (!j || !j.d) return; var same = j.at === F.at; F = j; put(K1, j); if (!same) tell();
  }).catch(function () {}).then(function () { setTimeout(learn, 6000); setInterval(learn, 11 * 60 * 1000); });
})(window, document);
