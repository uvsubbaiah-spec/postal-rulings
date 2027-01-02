/* rl-pdf.js - sets a ruling out like its PDF.
   Reads what the PDF draws (letters with their font, size, colour and place, ruling lines, shaded boxes, pictures)
   and rebuilds the page as HTML: same fonts, sizes, colours and alignment, ruled tables with their joined cells,
   notes in their shaded boxes, and pictures at their printed size and side. Running headers and footers, page
   borders, page numbers and watermarks are left out. One copy for all four looks: RLPdfX loads it when a PDF is read.
   Runs on the device; nothing is sent anywhere. Returns null when the PDF is a scan, so the older readers take over. */
(function () {
  var W = window; if (W.RLPdfLay) return;
  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
  var r1 = function (n) { return Math.round(n * 10) / 10; }, r2 = function (n) { return Math.round(n * 100) / 100; };
  var mul = function (a, b) { return [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]]; };
  var hex = function (a) { return '#' + [0, 1, 2].map(function (i) { return ('0' + Math.max(0, Math.min(255, Math.round(a[i]))).toString(16)).slice(-2); }).join(''); };
  var rgb = function (h) { return [1, 3, 5].map(function (i) { return parseInt(h.slice(i, i + 2), 16); }); };
  var pale = function (h) { return Math.min.apply(null, rgb(h)) > 249; };      // white or as good as white
  var inky = function (h) { return Math.max.apply(null, rgb(h)) < 52; };       // black or as good as black
  var BUL = /^[•●▪■◦○➢➤►❖✓✔❑□◆⮚\u2013\u2014*-]$/;
  var MK = /^(?:\(?\d{1,3}(?:\.\d{1,3}){0,3}[.)]?|\(?[ivxlcIVXLC]{1,6}[.)]|\(?[a-zA-Z]{1,2}[.)])$/;
  var isMark = function (t) { return BUL.test(t) || (MK.test(t) && !/^\d{3,}$|^\d{1,3}$/.test(t)); };
  // Letters of the symbol fonts come as private codes; these are their signs.
  var SYM = {}; ('21✏ 28☎ 2A✉ 2D- 20  46☞ 4A☺ 6C● 6D○ 6E■ 6F□ 70❐ 71❑ 72❒ 73⬧ 74◆ 75◆ 76❖ 77◆ 78☒ 9E· 9F• A3≤ A7▪ A8□ AE→ B0° B1± B3≥ B4× B7• B8÷ D2  D7· D8➢ DC➲ DF← E0→ E8➔ F0⇨ FB✗ FC✓ FD☒ FE☑').split(/ (?=[0-9A-F]{2})/).forEach(function (q) { SYM[0xF000 + parseInt(q.slice(0, 2), 16)] = q.slice(2); });
  // the bullets of Wingdings as some PDF makers name them
  var WING = { '\u0001': '\u27a2', '\u0002': '\u2713', '\u0003': '\u2756', '\u00be': '\u27a2', '\u00d8': '\u27a2', '\u0192': '\u25aa', '\u0083': '\u25aa', '\u00a7': '\u25aa', z: '\u25cf', l: '\u25cf', v: '\u2756', q: '\u2751', n: '\u25a0', u: '\u25c6', '\u00c6': '\u2192', '\u00e0': '\u2192', '9': '\u2713', '\u00fc': '\u2713', '8': '\u2717' };
  // the font Symbol: signs and figures as they are, letters in Greek
  var greek = function (u) { var c = (u || '').charCodeAt(0) - 0xF000; if (c > 0x20 && c < 0x41 || c === 0x5B || c === 0x5D || c === 0x5F || c > 0x7A && c < 0x7F) return String.fromCharCode(c); return c > 0x40 && c < 0x5B ? '\u0391\u0392\u03a7\u0394\u0395\u03a6\u0393\u0397\u0399\u03d1\u039a\u039b\u039c\u039d\u039f\u03a0\u0398\u03a1\u03a3\u03a4\u03a5\u03c2\u03a9\u039e\u03a8\u0396'.charAt(c - 0x41) : c > 0x60 && c < 0x7B ? '\u03b1\u03b2\u03c7\u03b4\u03b5\u03c6\u03b3\u03b7\u03b9\u03d5\u03ba\u03bb\u03bc\u03bd\u03bf\u03c0\u03b8\u03c1\u03c3\u03c4\u03c5\u2756\u03c9\u03be\u03c8\u03b6'.charAt(c - 0x61) : ''; };
  // a letter whose code the PDF does not give: the usual fonts number their letters alike
  var lost = function (g, f) { var c = g.originalCharCode, n = f.n + ' ' + f.alt; if (c > 2 && c < 98 && /arial|times|courier|verdana|tahoma|georgia|trebuchet|helvetica/i.test(n)) return String.fromCharCode(c + 29); if (/cambria ?math/i.test(n)) return { 4672: '(', 4673: ')' }[c] || ''; return /wingdings/i.test(n) ? '\u2022' : '\ufffd'; };
  var clean = function (u) { return u.replace(/[\u007f-\u009f]/g, ' ').replace(/[\uF000-\uF0FF]/g, function (c) { var k = SYM[c.charCodeAt(0)]; return k == null ? '•' : k; }).replace(/[\u00a0\u2000-\u200a\t\r\n]/g, ' ').replace(/[\u0000-\u001f\u00ad\ufeff]/g, '').replace(/[\ufb00-\ufb06]/g, function (c) { return ['ff', 'fi', 'fl', 'ffi', 'ffl', 'st', 'st'][c.charCodeAt(0) - 0xfb00]; }); };

  /* ---- fonts ---- */
  var FAM = [[/arial ?narrow/i, '"Arial Narrow",Arial,sans-serif'], [/arial|helvet|liberation ?sans/i, 'Arial,Helvetica,sans-serif'], [/times|tiro|nimbusrom|liberation ?serif/i, '"Times New Roman",Times,serif'], [/calibri|carlito/i, 'Calibri,Carlito,Arial,sans-serif'],
    [/cambria|caladea/i, 'Cambria,Caladea,Georgia,serif'], [/verdana/i, 'Verdana,Geneva,sans-serif'], [/tahoma/i, 'Tahoma,Verdana,sans-serif'], [/georgia/i, 'Georgia,serif'], [/bookman/i, '"Bookman Old Style",Bookman,Georgia,serif'],
    [/garamond/i, 'Garamond,Georgia,serif'], [/palatino|book ?antiqua/i, '"Book Antiqua",Palatino,Georgia,serif'], [/courier|consolas|lucida ?console/i, '"Courier New",Courier,monospace'], [/segoe/i, '"Segoe UI",Arial,sans-serif'], [/trebuc/i, '"Trebuchet MS",Arial,sans-serif'],
    [/century ?gothic/i, '"Century Gothic",Arial,sans-serif'], [/century|schoolbook/i, '"Century Schoolbook",Georgia,serif'], [/mangal|nirmala|kokila|aparajita|utsaah|devanagari|hindi/i, '"Nirmala UI","Noto Sans Devanagari",Mangal,sans-serif']];
  // A PDF made by "print to PDF" hides the font's name; the widths of its letters tell which one it is.
  var PRINT = [['Arial', { '0': 556, e: 556, a: 556, n: 556, t: 278 }], ['Times', { '0': 500, e: 444, a: 444, n: 500, t: 278 }], ['Calibri', { '0': 507, e: 498, a: 479, n: 525, t: 335 }], ['Cambria', { '0': 554, e: 535, a: 488, n: 580, t: 361 }],
    ['Verdana', { '0': 636, e: 596, a: 601, n: 633, t: 394 }], ['Tahoma', { '0': 546, e: 527, a: 525, n: 558, t: 334 }], ['Georgia', { '0': 614, e: 484, a: 504, n: 591, t: 346 }], ['Bookman', { '0': 620, e: 580, a: 580, n: 680, t: 400 }], ['Book Antiqua', { '0': 500, e: 479, a: 500, n: 582, t: 326 }], ['Courier', { '0': 600, e: 600, a: 600, n: 600, t: 600 }]];
  function tables(d) { // what the font file itself says: bold, italic, its name
    var o = { b: false, i: false, n: '' };
    try {
      var v = new DataView(d.buffer, d.byteOffset, d.byteLength), n = v.getUint16(4), T = {};
      if (v.getUint32(0) !== 0x00010000 && v.getUint32(0) !== 0x74727565) return o;
      for (var i = 0; i < n; i++) { var p = 12 + i * 16; T[String.fromCharCode(d[p], d[p + 1], d[p + 2], d[p + 3])] = v.getUint32(p + 8); }
      if (T.head) { var m = v.getUint16(T.head + 44); o.b = !!(m & 1); o.i = !!(m & 2); }
      if (T.name) { var c = v.getUint16(T.name + 2), so = T.name + v.getUint16(T.name + 4);
        for (i = 0; i < c; i++) { var q = T.name + 6 + i * 12, id = v.getUint16(q + 6); if (id !== 1 && id !== 2 && id !== 4 && id !== 6) continue; var l = v.getUint16(q + 8), of = so + v.getUint16(q + 10), s = ''; for (var k = 0; k < l; k++) { var ch = d[of + k]; if (ch > 31 && ch < 127) s += String.fromCharCode(ch); } o.n += ' ' + s; } }
    } catch (e) {}
    return o;
  }
  function fontOf(fo) {
    var nm = String((fo && fo.name) || '').replace(/^[A-Z]{6}\+/, ''), t = fo && fo.data ? tables(fo.data) : { b: false, i: false, n: '' };
    // the name decides; the file's own bold and italic marks only where the name says nothing (some programs set them wrongly)
    var own = t.n.replace(/original licence|unknown|uniqueid|version [\d.]+/gi, '').split(nm).join('').replace(/[A-Z]{6}\+/g, '').trim(), all = nm + ' ' + own, mute = own.length < 3 && /^(CIDFont|[A-Z]{1,3}\d|Font|$)/i.test(nm);
    return { n: nm, alt: own, b: /bold|black|heavy|demi/i.test(all) || mute && t.b, i: /ital|obli/i.test(all) || mute && t.i, serif: !!(fo && fo.isSerifFont) || /serif/i.test((fo && fo.fallbackName) || '') && !/sans/i.test((fo && fo.fallbackName) || ''), w: {}, sym: /symbol|wingding|webding|dingbat/i.test(all) };
  }
  function family(f) {
    if (f.css) return f.css;
    if (f.sym) return (f.css = '-');
    var hit = FAM.filter(function (x) { return x[0].test(f.n); })[0] || FAM.filter(function (x) { return x[0].test(f.alt); })[0];
    if (!hit) {
      var best = null, bd = 1e9; PRINT.forEach(function (p) { var d = 0, c = 0; Object.keys(p[1]).forEach(function (k) { if (f.w[k]) { d += Math.abs(f.w[k] - p[1][k]); c++; } }); if (c >= 2 && d / c < bd) { bd = d / c; best = p[0]; } });
      if (best && bd < (f.b ? 45 : 14)) hit = FAM.filter(function (x) { return x[0].test(best); })[0];
    }
    return (f.css = hit ? hit[1] : f.serif ? '"Times New Roman",Times,serif' : 'Arial,Helvetica,sans-serif');
  }

  /* ---- what the page draws ---- */
  function collect(page, lib, fonts, turn) {
    var rot = (page.rotate + (turn || 0)) % 360, side = [0, 0], vp = page.getViewport({ scale: 1, rotation: rot }), O = lib.OPS, P = { n: page.pageNumber, W: vp.width, H: vp.height, runs: [], H_: [], V_: [], fills: [], imgs: [], links: [], art: [], inv: 0, vis: 0 };
    var get = function (id) { return new Promise(function (ok) { var done = false, fin = function (o) { if (!done) { done = true; ok(o || null); } }; try { var st = /^g_/.test(id) ? page.commonObjs : page.objs; if (st.has(id)) return fin(st.get(id)); st.get(id, fin); } catch (e) { fin(null); } setTimeout(function () { fin(null); }, 8000); }); };
    return page.getOperatorList({ annotationMode: 0 }).then(function (ol) {   // no signature stamps
      var want = {}; ol.fnArray.forEach(function (f, i) { if (f === O.setFont) want[ol.argsArray[i][0]] = 1; });
      return Promise.all(Object.keys(want).map(function (id) { if (fonts[id]) return null; return new Promise(function (ok) { try { if (page.commonObjs.has(id)) return ok(page.commonObjs.get(id)); page.commonObjs.get(id, ok); } catch (e) { ok(null); } setTimeout(function () { ok(null); }, 5000); }).then(function (fo) { fonts[id] = fontOf(fo); fonts[id].m = (fo && fo.fontMatrix && fo.fontMatrix[0]) || 0.001; fonts[id].vert = fo && fo.vertical; fonts[id].gone = !!(fo && fo.missingFile); }); })).then(function () { return ol; });
    }).then(function (ol) {
      var st = { m: vp.transform.slice(), fc: '#000000', sc: '#000000', lw: 1, ca: 1, clip: [0, 0, P.W, P.H], font: null, fs: 10, cs: 0, ws: 0, hs: 1, ld: 0, rise: 0, mode: 0 }, stack = [], tm = [1, 0, 0, 1, 0, 0], x = 0, y = 0, lx = 0, ly = 0, path = null, clipNext = false, pics = [];
      var copy = function (s) { var o = {}; for (var k in s) o[k] = s[k]; return o; };
      var push = function () { stack.push(copy(st)); }, pop = function () { if (stack.length) st = stack.pop(); };
      var pt = function (m, a, b) { return [m[0] * a + m[2] * b + m[4], m[1] * a + m[3] * b + m[5]]; };
      var move = function (a, b) { x = lx += a; y = ly += b; };
      var show = function (gl) {
        var f = fonts[st.font]; if (!f) return;
        var fs = st.fs, dir = 1; if (fs < 0) { fs = -fs; dir = -1; }
        var M = mul(st.m, tm), sc = Math.hypot(M[2], M[3]), s = fs * sc, flat = Math.abs(M[1]) < 0.05 * Math.abs(M[0]) && M[0] * dir > 0;
        var run = null, adv = 0, sp = 0;
        for (var i = 0; i < gl.length; i++) {
          var g = gl[i];
          if (typeof g === 'number') { adv -= g * fs / 1000; continue; }
          if (!g) { adv += st.cs; continue; }
          var w = (g.width || 0) * fs * f.m, u = f.sym && (/wing/i.test(f.n + f.alt) ? WING[g.unicode] : /symbol/i.test(f.n + f.alt) && !/segoe|noto|dingbat|webding/i.test(f.n + f.alt) ? greek(g.unicode) : '') || clean(g.unicode === '\ufffd' ? lost(g, f) : g.unicode || ''), x0 = pt(M, x + adv * st.hs * dir, y + st.rise), x1 = pt(M, x + (adv + w) * st.hs * dir, y + st.rise);
          adv += w + st.cs + (g.isSpace ? st.ws : 0);
          if (!flat && !f.vert && st.mode !== 3 && u.trim() && Math.abs(M[0]) < 0.05 * Math.abs(M[1])) side[M[1] * dir > 0 ? 1 : 0]++;
          if (!flat || f.vert) continue;
          if (u.length === 1 && g.width && !f.w[u]) f.w[u] = g.width;
          if (!u.trim()) { sp = 1; continue; }
          var off = x1[0] < st.clip[0] - 1 || x0[0] > st.clip[2] + 1 || x0[1] + 0.25 * s < st.clip[1] - 1 || x0[1] - 0.75 * s > st.clip[3] + 1;   // cut away: not seen on the page
          if (st.mode === 3 || st.mode === 7) P.inv++; else P.vis++;
          var gap = run ? x0[0] - run.x1 : 0;
          if (run && gap < 1.1 * s && gap > -0.6 * s) { if ((sp || gap > 0.2 * s) && !/\s$/.test(run.t)) { run.t += ' '; run.cx.push(run.x1); } for (var q = 0; q < u.length; q++) run.cx.push(x0[0] + (x1[0] - x0[0]) * q / u.length); run.t += u; run.x1 = Math.max(run.x1, x1[0]); }
          else if (!run && P.runs.length && /^[\u0900-\u0903\u093a-\u093e\u0940-\u094f\u0951-\u0957\u0962\u0963]/.test(u) && (function (v) { return v.f === f && Math.abs(v.y - x0[1]) < 0.1 * s && Math.abs(x0[0] - v.x1) < 0.35 * s; })(P.runs[P.runs.length - 1])) {
            // a Hindi vowel sign or dot drawn by itself stays with the letter before it
            run = P.runs[P.runs.length - 1]; for (q = 0; q < u.length; q++) run.cx.push(x0[0]); run.t += u; run.x1 = Math.max(run.x1, x1[0]);
          }
          else { run = { x0: x0[0], x1: x1[0], y: x0[1], s: s, f: f, c: st.fc, t: u, cx: [], b: f.b || st.mode === 2, i: f.i || Math.abs(M[2]) > 0.12 * Math.abs(M[3]), inv: st.mode === 3, pre: sp, cut: 1 }; for (q = 0; q < u.length; q++) run.cx.push(x0[0] + (x1[0] - x0[0]) * q / u.length); P.runs.push(run); }
          if (!off) run.cut = 0; sp = 0;
        }
        if (run && sp) run.post = 1;
        x += adv * st.hs * dir;
      };
      var rect = function (x0, y0, x1, y1, c, filled) {
        var a = Math.max(Math.min(x0, x1), st.clip[0]), b = Math.max(Math.min(y0, y1), st.clip[1]), d = Math.min(Math.max(x0, x1), st.clip[2]), e = Math.min(Math.max(y0, y1), st.clip[3]);
        if (d < a - 0.1 || e < b - 0.1) return;
        var w = d - a, h = e - b;
        if (h <= 3.2 && w > 6 && w > 3 * h) { if (!pale(c)) P.H_.push({ y: (b + e) / 2, x0: a, x1: d, w: h, c: c }); }
        else if (w <= 4.5 && h > 4 && h > 1.5 * w) { if (!pale(c)) P.V_.push({ x: (a + d) / 2, y0: b, y1: e, w: w, c: c }); }
        else if (w <= 3.2 && h <= 4) { if (!pale(c) && filled) { P.H_.push({ y: (b + e) / 2, x0: a, x1: d, w: h, c: c, dot: 1 }); } }
        else if (filled) P.fills.push({ x0: a, y0: b, x1: d, y1: e, c: c });
      };
      var paint = function (fill, stroke) {
        if (!path || st.ca < 0.1) return;
        if (path.some(function (b) { return b.curve || b.p.length > 2 && fill && b.p.some(function (c, i) { var n = b.p[(i + 1) % b.p.length], u = pt(b.m, c[0], c[1]), v = pt(b.m, n[0], n[1]); return Math.abs(u[0] - v[0]) > 1 && Math.abs(u[1] - v[1]) > 1; }); })) {
          var ax = [], ay = [], an = 0; path.forEach(function (b) { b.p.forEach(function (c) { var d = pt(b.m, c[0], c[1]); ax.push(d[0]); ay.push(d[1]); an++; }); });
          var low = function (v, c) { return Math.max(c, v.reduce(function (a, b) { return Math.min(a, b); }, 1e9)); }, top = function (v, c) { return Math.min(c, v.reduce(function (a, b) { return Math.max(a, b); }, -1e9)); };
          var q0 = { x0: low(ax, st.clip[0]), y0: low(ay, st.clip[1]), x1: top(ax, st.clip[2]), y1: top(ay, st.clip[3]), n: an, fs: !!(fill && stroke), f: fill && !pale(st.fc) && st.ca > 0.74 && !(function (c) { return Math.min.apply(null, c) > 165 && Math.max.apply(null, c) - Math.min.apply(null, c) < 20; })(rgb(st.fc)) }; if (q0.x1 > q0.x0 - 0.1 && q0.y1 > q0.y0 - 0.1) P.art.push(q0);
        }
        path.forEach(function (sub) {
          if (sub.curve || sub.p.length < 2) return;
          var q = sub.p.map(function (c) { return pt(sub.m, c[0], c[1]); });
          var xs = q.map(function (c) { return c[0]; }), ys = q.map(function (c) { return c[1]; }), x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
          var axis = q.every(function (c, i) { var n = q[(i + 1) % q.length]; if (i === q.length - 1 && !sub.closed && !fill) return true; return Math.abs(c[0] - n[0]) < 0.6 || Math.abs(c[1] - n[1]) < 0.6; });
          if (!axis && fill && Math.min(x1 - x0, y1 - y0) < 2.6 && Math.max(x1 - x0, y1 - y0) > 6) axis = true;   // a ruling line with slanted ends
          if (axis && fill && !pale(st.fc) && y1 - y0 > 3.5 && y1 - y0 < 24 && x1 - x0 < 22 && (q.length > 5 || x1 - x0 < 0.4 * (y1 - y0))) (P.ax = P.ax || []).push({ x0: x0, x1: x1, y0: y0, y1: y1, n: q.length, f: true });   // T, L, E, I drawn as shapes
          if (fill && q.length > 5 && Math.min(x1 - x0, y1 - y0) >= 4) {
            var E = [], area = 0, S = [], sum = 0; q.forEach(function (c, i) { var n = q[(i + 1) % q.length], dx = Math.abs(c[0] - n[0]), dy = Math.abs(c[1] - n[1]); area += c[0] * n[1] - n[0] * c[1]; if (dx < 0.3 && dy > 3) E.push({ v: 1, k: c[0], a: Math.min(c[1], n[1]), b: Math.max(c[1], n[1]) }); else if (dy < 0.3 && dx > 3) E.push({ v: 0, k: c[1], a: Math.min(c[0], n[0]), b: Math.max(c[0], n[0]) }); });
            E.forEach(function (e, i) { E.slice(i + 1).forEach(function (f) { var d = Math.abs(e.k - f.k), a = Math.min(e.a, f.a), b = Math.max(e.b, f.b), o = Math.min(e.b, f.b) - Math.max(e.a, f.a); if (e.v === f.v && d > 0.1 && d < 3 && o > 0.6 * (b - a)) { S.push(e.v ? [Math.min(e.k, f.k), a, Math.max(e.k, f.k), b] : [a, Math.min(e.k, f.k), b, Math.max(e.k, f.k)]); sum += d * (b - a); } }); });
            if (S.length && Math.abs(sum - Math.abs(area / 2)) < 0.35 * sum) { S.forEach(function (c) { rect(c[0], c[1], c[2], c[3], st.fc, true); }); return; }
          }
          if (!axis) return;
          if (stroke && (sub.closed || fill) && q.length === 4 && x1 - x0 > 24 && y1 - y0 > 11) (P.bx = P.bx || []).push({ x0: x0, x1: x1, y0: y0, y1: y1 });
          if (fill) { if (q.length <= 5 || (x1 - x0 < 4 || y1 - y0 < 4)) rect(x0, y0, x1, y1, st.fc, true); }
          if (stroke) { var lw = Math.max(0.3, st.lw * Math.hypot(st.m[0], st.m[1])), h = lw / 2; for (var i = 0; i < q.length - (sub.closed ? 0 : 1); i++) { var a = q[i], b = q[(i + 1) % q.length]; if (Math.abs(a[1] - b[1]) < 0.6) rect(Math.min(a[0], b[0]), a[1] - h, Math.max(a[0], b[0]), a[1] + h, st.sc, false); else rect(a[0] - h, Math.min(a[1], b[1]), a[0] + h, Math.max(a[1], b[1]), st.sc, false); } }
        });
      };
      var end = function () {
        if (clipNext && path && path.length) { var X = [], Y = []; path.forEach(function (s) { s.p.forEach(function (c) { var d = pt(s.m, c[0], c[1]); X.push(d[0]); Y.push(d[1]); }); }); if (X.length) st.clip = [Math.max(st.clip[0], Math.min.apply(null, X)), Math.max(st.clip[1], Math.min.apply(null, Y)), Math.min(st.clip[2], Math.max.apply(null, X)), Math.min(st.clip[3], Math.max.apply(null, Y))]; }
        clipNext = false; path = null;
      };
      var pic = function (o) {
        if (st.ca < 0.35) return;
        var c = [pt(st.m, 0, 0), pt(st.m, 1, 0), pt(st.m, 0, 1), pt(st.m, 1, 1)], X = c.map(function (k) { return k[0]; }), Y = c.map(function (k) { return k[1]; });
        if ((Math.max.apply(null, X) - Math.min.apply(null, X)) * (Math.max.apply(null, Y) - Math.min.apply(null, Y)) > 0.7 * P.W * P.H) { P.inv += P.vis; P.vis = 0; P.full = 1; }
        pics.push({ o: o, x0: Math.min.apply(null, X), x1: Math.max.apply(null, X), y0: Math.min.apply(null, Y), y1: Math.max.apply(null, Y), clip: st.clip.slice(), m: st.m.slice() });
      };
      for (var i = 0; i < ol.fnArray.length; i++) {
        var fn = ol.fnArray[i], a = ol.argsArray[i];
        switch (fn) {
          case O.save: push(); break;
          case O.restore: pop(); break;
          case O.transform: st.m = mul(st.m, a); break;
          case O.paintFormXObjectBegin: push(); if (a[0]) st.m = mul(st.m, a[0]); if (a[1]) { var bb = a[1], bm = st.m; path = [{ m: bm, p: [[bb[0], bb[1]], [bb[2], bb[1]], [bb[2], bb[3]], [bb[0], bb[3]]] }]; clipNext = true; end(); } break;
          case O.paintFormXObjectEnd: pop(); break;
          case O.beginGroup: push(); if (a[0] && a[0].matrix) st.m = mul(st.m, a[0].matrix); break;
          case O.endGroup: pop(); break;
          case O.beginAnnotation: push(); break;
          case O.endAnnotation: pop(); break;
          case O.setFillRGBColor: st.fc = hex(a); break;
          case O.setStrokeRGBColor: st.sc = hex(a); break;
          case O.setLineWidth: st.lw = a[0]; break;
          case O.setGState: (a[0] || []).forEach(function (g) { if (g[0] === 'ca') st.ca = +g[1]; if (g[0] === 'LW') st.lw = +g[1]; if (g[0] === 'Font' && g[1]) { st.font = g[1][0]; st.fs = g[1][1]; } }); break;
          case O.beginText: tm = [1, 0, 0, 1, 0, 0]; x = y = lx = ly = 0; break;
          case O.setTextMatrix: tm = Array.prototype.slice.call(a, 0, 6); x = y = lx = ly = 0; break;
          case O.moveText: move(a[0], a[1]); break;
          case O.setLeadingMoveText: st.ld = a[1]; move(a[0], a[1]); break;
          case O.setLeading: st.ld = -a[0]; break;
          case O.nextLine: move(0, st.ld); break;
          case O.setFont: st.font = a[0]; st.fs = a[1]; break;
          case O.setCharSpacing: st.cs = a[0]; break;
          case O.setWordSpacing: st.ws = a[0]; break;
          case O.setHScale: st.hs = a[0] / 100; break;
          case O.setTextRise: st.rise = a[0]; break;
          case O.setTextRenderingMode: st.mode = a[0]; break;
          case O.showText: case O.showSpacedText: show(a[0]); break;
          case O.nextLineShowText: move(0, st.ld); show(a[0]); break;
          case O.nextLineSetSpacingShowText: st.ws = a[0]; st.cs = a[1]; move(0, st.ld); show(a[2]); break;
          case O.constructPath:
            path = path || []; var ops = a[0], co = a[1], k = 0, sub = path[path.length - 1] && path[path.length - 1].open ? path[path.length - 1] : null, m0 = st.m.slice();
            for (var z = 0; z < ops.length; z++) {
              var op = ops[z] | 0;
              if (op === O.rectangle) { var rx = co[k++], ry = co[k++], rw = co[k++], rh = co[k++]; path.push({ m: m0, p: [[rx, ry], [rx + rw, ry], [rx + rw, ry + rh], [rx, ry + rh]], closed: true }); sub = null; }
              else if (op === O.moveTo) { sub = { m: m0, p: [[co[k++], co[k++]]], open: true }; path.push(sub); }
              else if (op === O.lineTo) { var c2 = [co[k++], co[k++]]; if (sub) sub.p.push(c2); }
              else if (op === O.curveTo) { k += 4; c2 = [co[k++], co[k++]]; if (sub) { sub.curve = true; sub.p.push(c2); } }
              else if (op === O.curveTo2 || op === O.curveTo3) { k += 2; c2 = [co[k++], co[k++]]; if (sub) { sub.curve = true; sub.p.push(c2); } }
              else if (op === O.closePath && sub) { sub.closed = true; sub.open = false; var f0 = sub.p[0], l0 = sub.p[sub.p.length - 1]; if (sub.p.length > 2 && Math.abs(f0[0] - l0[0]) < 0.01 && Math.abs(f0[1] - l0[1]) < 0.01) sub.p.pop(); }
            }
            break;
          case O.fill: case O.eoFill: paint(true, false); end(); break;
          case O.stroke: case O.closeStroke: paint(false, true); end(); break;
          case O.fillStroke: case O.eoFillStroke: case O.closeFillStroke: case O.closeEOFillStroke: paint(true, true); end(); break;
          case O.clip: case O.eoClip: clipNext = true; break;
          case O.endPath: end(); break;
          case O.paintImageXObject: pic({ id: a[0] }); break;
          case O.paintInlineImageXObject: pic({ d: a[0] }); break;
        }
      }
      return page.getAnnotations().catch(function () { return []; }).then(function (an) {
        (an || []).forEach(function (l) { if (l.subtype !== 'Link' || !l.url || !/^(https?|mailto):/i.test(l.url)) return; var r = vp.convertToViewportRectangle(l.rect); P.links.push({ x0: Math.min(r[0], r[2]), x1: Math.max(r[0], r[2]), y0: Math.min(r[1], r[3]), y1: Math.max(r[1], r[3]), u: l.url }); });
        var most = Math.max(side[0], side[1]); if (!turn && most > 60 && most > 1.5 * (P.vis + P.inv)) return collect(page, lib, fonts, side[0] > side[1] ? 90 : 270);
        P.pics = pics; P.get = get; P.rot = rot; unseen(P); straight(P); twice(P); braces(P); gaps(P); chart(P); outlines(P); drawn(P); even(P); return P;
      });
    });
  }
  // Emblems and name plates that are drawn, not stored as pictures; and pages that are diagrams or slides, with words in drawn boxes
  // A page scanned a little crooked, with its words behind the picture: the words of a line stand at many heights.
  // They follow one another as they are read, so each line is put on one level again.
  function straight(P) {
    if (!P.full || P.runs.length < 30) return; var C = [], c = null, L = [];
    P.runs.forEach(function (r) { var a = c && c[c.length - 1]; if (a && r.x0 > a.x1 - 0.6 * a.s && r.x0 > a.x0 && Math.abs(r.y - a.y) < 0.62 * Math.max(a.s, r.s)) c.push(r); else C.push(c = [r]); });
    C.forEach(function (c) { var n = c.length, mx = 0, my = 0, xy = 0, xx = 0; if (n < 4 || c[n - 1].x0 - c[0].x0 < 120) return; c.forEach(function (r) { mx += r.x0 / n; my += r.y / n; }); c.forEach(function (r) { xy += (r.x0 - mx) * (r.y - my); xx += (r.x0 - mx) * (r.x0 - mx); }); L.push(xy / xx); });
    L.sort(function (a, b) { return a - b; }); var k = L.length > 2 ? L[L.length >> 1] : 0; if (Math.abs(k) > 0.06) k = 0; if (Math.abs(k) < 0.0008 && !C.some(function (c) { return c.some(function (r) { return Math.abs(r.y - c[0].y) > 0.25 * r.s; }); })) return;
    P.runs.forEach(function (r) { r.y0 = r.y; }); C.forEach(function (c) { var w = 0, y = 0; c.forEach(function (r) { var n = r.t.length; w += n; y += n * (r.y - k * (r.x0 - P.W / 2)); }); c.forEach(function (r) { r.y = y / w; }); });
  }
  // Words that the page cuts away wholly: an older draft left under the print. A mark or number at the edge of its box stays.
  function unseen(P) {
    var C = P.runs.filter(function (r) { return r.cut; }); if (!C.length) return;
    var V = P.runs.filter(function (r) { return !r.cut; }), let_ = function (t) { return t.toLowerCase().replace(/[^a-z0-9\u0900-\u097f]/g, ''); }, all = let_(V.map(function (r) { return r.t; }).join(''));
    var bad = function (r) { var k = let_(r.t); return k.length > 8 && all.indexOf(k) >= 0 || V.some(function (q) { return Math.abs(q.y - r.y) < 0.5 * r.s && Math.min(q.x1, r.x1) - Math.max(q.x0, r.x0) > 0.3 * (r.x1 - r.x0); }); };
    var lng = C.filter(function (r) { return let_(r.t).length > 8; }), old = lng.length > 2 && lng.filter(bad).length >= 0.5 * lng.length;
    P.runs = P.runs.filter(function (r) { return !r.cut || !old && !bad(r); });
  }
  // A tall brace beside two or three lines stands on the middle one, in the size of the text.
  function braces(P) {
    var B = P.runs.filter(function (r) { return /^[{}]$/.test(r.t.trim()); }); if (!B.length || B.length === P.runs.length) return;
    var m = +major(P.runs, function (r) { return r1(r.s); }) || 11;
    B.forEach(function (r) {
      if (r.s < 1.4 * m) return; var c = r.y - 0.27 * r.s + 0.27 * m, b = null; P.runs.forEach(function (q) { if (q !== r && q.s < 1.3 * m && Math.abs(q.y - c) < 1.1 * m && /[a-z0-9\u0900-\u097f]/i.test(q.t) && (b == null || Math.abs(q.y - c) < Math.abs(b - c))) b = q.y; });
      r.y = b == null ? c : b; r.s = m;
    });
  }
  // Some PDF makers cut a page into strips and draw the letter on the cut in both: it is kept once.
  function twice(P) {
    var K = {}, n = 0; P.runs.forEach(function (r) { var k = Math.round(r.y); (K[k] = K[k] || []).push(r); });
    P.runs.forEach(function (b) {
      if (!b.t || !b.cx || b.cx.length !== b.t.length) return; var k = Math.round(b.y), A = (K[k - 1] || []).concat(K[k] || [], K[k + 1] || []);
      for (var i = 0; i < A.length; i++) {
        var a = A[i]; if (a === b || !a.t || a.cut === b || !a.cx || a.cx.length !== a.t.length || Math.abs(a.y - b.y) > 0.6 || Math.abs(a.s - b.s) > 0.1 || (a.x0 > b.x0 - 0.15 * b.s && Math.abs(a.x0 - b.x0) > 0.02 * b.s) || a.x1 < b.x0 + 0.02 * b.s || a.x1 > b.x1 + 0.5) continue;
        for (var j = Math.max(0, a.t.length - 6); j < a.t.length; j++) if (Math.abs(a.cx[j] - b.cx[0]) < 0.06 * b.s && a.t.charAt(j) !== ' ' && b.t.indexOf(a.t.slice(j)) === 0) {
          var m = a.t.length - j; if (a.t.charAt(a.t.length - 1) === ' ') break; b.t = b.t.slice(m); b.cx = b.cx.slice(m); b.cut = a; n++; while (/^\s/.test(b.t)) { b.t = b.t.slice(1); b.cx = b.cx.slice(1); b.pre = 1; } b.x0 = b.t ? b.cx[0] : b.x1; return;
        }
      }
    });
    if (n) P.runs = P.runs.filter(function (r) { return r.t; });
  }
  // Words that are drawn as shapes, with no letters behind them: where they stand. The app's own reader reads them (shapes, below).
  function outlines(P) {
    var E = {}; P.art.forEach(function (a) { if (a.n > 3 && !a.f && !a.fs) E[[a.x0, a.y0, a.x1, a.y1].map(Math.round).join()] = 1; });
    var A = P.art.filter(function (a) { if (a.f && E[[a.x0, a.y0, a.x1, a.y1].map(Math.round).join()]) a.fs = true; return a.f && a.n > 3 && a.y1 - a.y0 > 0.8 && a.y1 - a.y0 < 26 && a.x1 - a.x0 < 620; }), L = [], ax = P.ax || []; if (A.length < 3 || P.art.length > 20000 || P.full) return;
    A = A.concat(ax.filter(function (a) { return a.n > 5; })); A.sort(function (a, b) { return (a.y0 + a.y1) - (b.y0 + b.y1) || a.x0 - b.x0; }).forEach(function (a) {
      for (var i = L.length - 1, hit = null; i >= 0 && i > L.length - 60; i--) { var c = L[i]; if (Math.min(a.y1, c.y1) - Math.max(a.y0, c.y0) > 0.4 * Math.min(a.y1 - a.y0, c.y1 - c.y0) && a.x0 < c.x1 + 9 && a.x1 > c.x0 - 9) { if (hit) { add(c, hit); L.splice(L.indexOf(hit), 1); i = Math.min(i, L.length); } else add(c, a); hit = c; } }
      if (!hit) L.push({ x0: a.x0, x1: a.x1, y0: a.y0, y1: a.y1, n: a.n, fs: a.fs ? 1 : 0 });
    });
    function add(c, a) { c.x0 = Math.min(c.x0, a.x0); c.x1 = Math.max(c.x1, a.x1); c.y0 = Math.min(c.y0, a.y0); c.y1 = Math.max(c.y1, a.y1); c.n += a.n; c.fs = c.fs || a.fs ? 1 : 0; }
    L = L.filter(function (c) { var h = c.y1 - c.y0, w = c.x1 - c.x0; return h > 4 && h < 27 && w > 1.5 * h && c.n > 12 * w / h; });
    if (L.length < 3) L = L.filter(function (c) { return (c.n >= 24 && c.y1 - c.y0 < 15 && P.vis > 100) || P.runs.some(function (r) { return r.t.trim().length > 2 && Math.abs(r.y - 0.3 * r.s - (c.y0 + c.y1) / 2) < 0.35 * r.s && c.y1 - c.y0 < 1.4 * r.s && r.x0 < c.x1 + 14 && r.x1 > c.x0 - 14; }); });   // one or two: only beside typed words, for it may be a name plate
    if (!L.length) return;
    // I and l are mere strokes: they belong to the row when they stand close by and are no taller
    L.forEach(function (c) { for (var k = 0, hit = true; hit && k < 40; k++) { hit = false; ax.forEach(function (a) { if (!a.in_ && a.y0 > c.y0 - 1.2 && a.y1 < c.y1 + 1.2 && a.x0 < c.x1 + 5 && a.x1 > c.x0 - 5) { a.in_ = 1; if (a.x0 < c.x0 || a.x1 > c.x1) hit = true; add(c, a); } }); } });
    var inr = function (x0, x1, y0, y1) { return L.some(function (c) { return x0 > c.x0 - 1 && x1 < c.x1 + 1 && y0 > c.y0 - 1.5 && y1 < c.y1 + 1.5; }); };
    P.fills = P.fills.filter(function (f) { return f.x1 - f.x0 > 22 || !inr(f.x0, f.x1, f.y0, f.y1); }); P.V_ = P.V_.filter(function (v) { return !inr(v.x, v.x, v.y0, v.y1); }); P.H_ = P.H_.filter(function (h) { return h.x1 - h.x0 > 16 || !inr(h.x0, h.x1, h.y, h.y); });
    P.outl = L;
  }
  // A flow chart: words in boxes that stand apart, joined by lines. It is shown as it is drawn, as a picture; its words stay in the search text.
  function chart(P) {
    var B = [], I = function (r, b) { var x = (r.x0 + r.x1) / 2, y = r.y - 0.3 * r.s; return x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1; }, R = P.runs.filter(function (r) { return r.t.trim(); });
    if (!P.bx || P.bx.length > 1500 || P.full) return;
    P.bx.forEach(function (r) { if (!B.some(function (b) { return Math.abs(r.x0 - b.x0) + Math.abs(r.y0 - b.y0) + Math.abs(r.x1 - b.x1) + Math.abs(r.y1 - b.y1) < 8; })) B.push(r); });
    var C = B.filter(function (b) { return b.x1 - b.x0 < 420 && b.y1 - b.y0 < 260 && R.some(function (r) { return I(r, b); }); });
    C = C.filter(function (r) { return !C.some(function (b) { return b !== r && (Math.min(r.y1, b.y1) - Math.max(r.y0, b.y0) > 3 && Math.min(Math.abs(r.x1 - b.x0), Math.abs(r.x0 - b.x1)) < 1.5 || Math.min(r.x1, b.x1) - Math.max(r.x0, b.x0) > 3 && Math.min(Math.abs(r.y1 - b.y0), Math.abs(r.y0 - b.y1)) < 1.5 || b.x0 >= r.x0 - 1 && b.x1 <= r.x1 + 1 && b.y0 >= r.y0 - 1 && b.y1 <= r.y1 + 1); }); });
    var len = function (v) { return v.reduce(function (n, r) { return n + r.t.replace(/\s/g, '').length; }, 0); };
    if (C.length < 5 || len(R.filter(function (r) { return C.some(function (b) { return I(r, b); }); })) < 0.25 * len(R)) return;
    var g = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }, add = function (a) { g.x0 = Math.min(g.x0, a.x0); g.x1 = Math.max(g.x1, a.x1); g.y0 = Math.min(g.y0, a.y0); g.y1 = Math.max(g.y1, a.y1); }; C.forEach(add);
    var L = B.concat(P.art, P.H_.map(function (h) { return { x0: h.x0, x1: h.x1, y0: h.y, y1: h.y }; }), P.V_.map(function (v) { return { x0: v.x, x1: v.x, y0: v.y0, y1: v.y1 }; })).filter(function (a) { return a.x1 - a.x0 < 0.97 * P.W || a.y1 - a.y0 < 0.97 * P.H; });
    for (var n = 0, w = 0; n < 6 && w !== (w = g.x1 - g.x0 + g.y1 - g.y0); n++) L.forEach(function (a) { if (a.x0 < g.x1 + 3 && a.x1 > g.x0 - 3 && a.y0 < g.y1 + 3 && a.y1 > g.y0 - 3) add(a); });
    R.forEach(function (r) { if (r.y > g.y0 + 0.3 * r.s && r.y - 0.5 * r.s < g.y1 && r.x1 > g.x0 && r.x0 < g.x1) { g.x0 = Math.min(g.x0, r.x0 - 2); g.x1 = Math.max(g.x1, r.x1 + 2); g.y0 = Math.min(g.y0, r.y - r.s); g.y1 = Math.max(g.y1, r.y + 0.3 * r.s); } });
    g.x0 = Math.max(0, g.x0 - 3); g.x1 = Math.min(P.W, g.x1 + 3); g.y0 = Math.max(0, g.y0 - 3); g.y1 = Math.min(P.H, g.y1 + 3);
    if (P.pics.reduce(function (n, f) { return n + Math.max(0, Math.min(f.x1, g.x1) - Math.max(f.x0, g.x0)) * Math.max(0, Math.min(f.y1, g.y1) - Math.max(f.y0, g.y0)); }, 0) > 0.25 * (g.x1 - g.x0) * (g.y1 - g.y0)) return;   // notes on screenshots are dealt with below
    var In = function (a) { var x = (a.x0 + a.x1) / 2, y = a.y == null ? (a.y0 + a.y1) / 2 : a.y; return x > g.x0 && x < g.x1 && y > g.y0 && y < g.y1; }, out = function (a) { return !In(a); };
    var T = P.runs.filter(function (r) { return r.t.trim() && I(r, g); }), t = []; C.slice().sort(function (a, b) { return a.y0 - b.y0 || a.x0 - b.x0; }).forEach(function (b) { var k = T.filter(function (r) { return !r.done_ && I(r, b); }); k.forEach(function (r) { r.done_ = 1; }); k.sort(function (a, b) { return Math.abs(a.y - b.y) > 2 ? a.y - b.y : a.x0 - b.x0; }); t.push(k.map(function (r) { return r.t.trim(); }).join(' ')); });
    t = T.filter(function (r) { return !r.done_; }).map(function (r) { return r.t.trim(); }).concat(t);
    P.runs = P.runs.filter(function (r) { return !I(r, g); }); ['H_', 'fills', 'art', 'pics'].forEach(function (k) { if (P[k]) P[k] = P[k].filter(out); }); P.V_ = P.V_.filter(function (v) { return out({ x0: v.x, x1: v.x, y0: v.y0, y1: v.y1 }); }); P.links = P.links.filter(out);
    P.pics.push({ o: { v: 1, alt: t.join(' \u00b7 ').replace(/\s+/g, ' ') }, x0: g.x0, x1: g.x1, y0: g.y0, y1: g.y1, clip: [0, 0, P.W, P.H], mx: 1500 });
  }
  function drawn(P) {
    P.gone = P.runs.filter(function (r) { return r.f.gone && !r.f.sym && r.t.trim(); }).map(function (r) { return { t: r.t, x0: r.x0, x1: r.x1, y: r.y, s: r.s, f: r.f, c: r.c }; });
    var gid = P.runs.some(function (r) { return /GID[HE]/.test(r.t); }); if (gid) P.runs = P.runs.filter(function (r) { return !/^(x+\s*)?GID[HE]\s*(x+)?$|^x{3}$/.test(r.t.trim()); });   // the Gazette press's own hidden marks
    var A = P.art, mid = function (r, b) { var x = (r.x0 + r.x1) / 2, y = r.y - 0.3 * r.s; return x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1; };
    P.dia = A.length > 3000 ? 0 : A.filter(function (b) { return b.f && b.x1 - b.x0 > 36 && b.y1 - b.y0 > 14 && (function (v) { return v.length && v.every(function (r) { return r.x0 > b.x0 - 3 && r.x1 < b.x1 + 3; }); })(P.runs.filter(function (r) { return mid(r, b); })); }).length;
    P.runs.forEach(function (r) { if (pale(r.c) && !P.fills.some(function (f) { return !pale(f.c) && mid(r, f); })) r.c = '#000000'; });   // white words need their dark ground
    if (!A.length || A.length > 4000) return;
    var R = []; A.slice().sort(function (a, b) { return a.y0 - b.y0 || a.x0 - b.x0; }).forEach(function (a) { R.push({ x0: a.x0, y0: a.y0, x1: a.x1, y1: a.y1, n: a.n }); });
    for (var hit = true; hit;) { hit = false; var O = []; R.forEach(function (a) { for (var i = O.length - 1; i >= 0; i--) { var b = O[i]; if (a.x0 < b.x1 + 9 && a.x1 > b.x0 - 9 && a.y0 < b.y1 + 9 && a.y1 > b.y0 - 9) { b.x0 = Math.min(a.x0, b.x0); b.y0 = Math.min(a.y0, b.y0); b.x1 = Math.max(a.x1, b.x1); b.y1 = Math.max(a.y1, b.y1); b.n += a.n; hit = true; return; } } O.push(a); }); R = O; }
    R.forEach(function (b) {
      var w = b.x1 - b.x0, h = b.y1 - b.y0; if (b.n < 60 || w < 22 || h < 22 || w * h > 0.45 * P.W * P.H || P.runs.some(function (r) { return r.x1 > b.x0 + 1 && r.x0 < b.x1 - 1 && r.y > b.y0 + 1 && r.y - 0.7 * r.s < b.y1 - 1; }) || P.pics.some(function (f) { return f.x0 < b.x1 && f.x1 > b.x0 && f.y0 < b.y1 && f.y1 > b.y0; })) return;
      P.pics.push({ o: { v: 1, n: b.n }, x0: b.x0 - 1, x1: b.x1 + 1, y0: b.y0 - 1, y1: b.y1 + 1, clip: [0, 0, P.W, P.H] });
    });
  }
  function blank(c) { var t = document.createElement('canvas'), x = t.getContext('2d'); t.width = 40; t.height = 40; x.drawImage(c, 0, 0, 40, 40); var d = x.getImageData(0, 0, 40, 40).data, lo = [255, 255, 255], hi = [0, 0, 0]; for (var i = 0; i < d.length; i++) if (i % 4 < 3) { if (d[i] < lo[i % 4]) lo[i % 4] = d[i]; if (d[i] > hi[i % 4]) hi[i % 4] = d[i]; } return hi[0] - lo[0] < 4 && hi[1] - lo[1] < 4 && hi[2] - lo[2] < 4; }
  function draw(P, f) {
    var w = f.x1 - f.x0, h = f.y1 - f.y0, k = Math.min(f.mx || 1280, Math.max(640, 3.2 * w)) / w, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = Math.round(w * k); c.height = Math.round(h * k); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    return P.pg.render({ canvasContext: x, viewport: P.pg.getViewport({ scale: k, rotation: P.rot, offsetX: -(f.x0 + (P.ox || 0) + (P.dx || 0)) * k, offsetY: -f.y0 * k }), annotationMode: 0 }).promise.then(function () {
      // letters whose font is not inside the file are not drawn by the reader: they are set here
      var o = (P.ox || 0) + (P.dx || 0); (P.gone || []).forEach(function (r) { if (r.x1 - o < f.x0 || r.x0 - o > f.x1 || r.y < f.y0 || r.y - 0.7 * r.s > f.y1) return; x.setTransform(k, 0, 0, k, -(f.x0 + o) * k, -f.y0 * k); x.font = (r.f.i ? 'italic ' : '') + (r.f.b ? 'bold ' : '') + r.s + 'px ' + (/arial|helvetica|calibri|verdana|tahoma|sans/i.test(r.f.n) || !r.f.serif && !/times|roman|serif/i.test(r.f.n) ? 'Arial, sans-serif' : '"Times New Roman", serif'); x.fillStyle = r.c || '#000'; x.fillText(r.t, r.x0, r.y, Math.max(1, 1.04 * (r.x1 - r.x0))); });
      x.setTransform(1, 0, 0, 1, 0, 0); return { cv: c, x0: f.x0, x1: f.x1, y0: f.y0, y1: f.y1 }; }, function () { return null; });
  }
  // A scanned page with machine-read words behind it: the sizes it gives are guesses, so the page's usual size is used.
  function even(P) {
    if (!P.full || !P.runs.length) return; var n = 0, z = {}; P.runs.forEach(function (r) { n += r.t.length; var k = Math.round(r.s); z[k] = (z[k] || 0) + r.t.length; });
    var ks = Object.keys(z); if (!P.inv && ks.filter(function (k) { return z[k] > 0.02 * n; }).length < 5) return;
    var v = P.runs.slice().sort(function (a, b) { return a.s - b.s; }), c = 0, m = 11; for (var i = 0; i < v.length; i++) { c += v[i].t.length; if (c > n / 2) { m = v[i].s; break; } }
    var fs = {}; P.runs.forEach(function (r) { var k = r.f.n; fs[k] = fs[k] || { f: r.f, n: 0 }; if (!r.b && !r.i) fs[k].n += r.t.length; }); var f = Object.keys(fs).map(function (k) { return fs[k]; }).sort(function (a, b) { return b.n - a.n; })[0].f;
    P.ocr = 1; P.runs.forEach(function (r) { r.s = m; r.c = '#000000'; r.f = f; r.o = 1; });
  }
  // Pictures laid on one another (a screenshot with its marks, a word with its shadow) are one picture, and so is a cover page made that way.
  function stacks(P, skip, first) {
    var box = function (f) { return { f: f, x0: Math.max(f.x0, f.clip[0], 0), x1: Math.min(f.x1, f.clip[2], P.W), y0: Math.max(f.y0, f.clip[1], 0), y1: Math.min(f.y1, f.clip[3], P.H) }; }, ar = function (b) { return Math.max(0, b.x1 - b.x0) * Math.max(0, b.y1 - b.y0); }, A = P.W * P.H;
    var B = P.pics.filter(function (f) { return !f.o.v && !skip(f); }).map(box).filter(function (b) { return ar(b) > 0.0015 * A && ar(b) < 0.7 * A && b.x1 - b.x0 > 8 && b.y1 - b.y0 > 8; }); if (!B.length || B.length > 400) return;
    var text = function (b) { return P.runs.filter(function (r) { var x = (r.x0 + r.x1) / 2, y = r.y - 0.3 * r.s; return x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1; }); }, size = function (v) { return v.reduce(function (n, r) { return n + r.t.replace(/\s/g, '').length; }, 0); };
    var G = B.map(function (b, i) { b.g = i; return i; }), two = 0; for (var i = 0; i < B.length; i++) for (var j = i + 1; j < B.length; j++) { var a = B[i], b = B[j], o = Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)); if (o > 0.25 * Math.min(ar(a), ar(b))) { two++; var g = b.g, t = a.g; if (g !== t) B.forEach(function (q) { if (q.g === g) q.g = t; }); } }
    B.forEach(function (b) { var v = text(b), c = v.reduce(function (n, r) { return n + (r.x1 - r.x0) * r.s; }, 0); if (v.length && size(v) < 80 && c > 0.3 * ar(b)) { b.f.sh = 1; two++; } });
    if (!two) return;
    var words = function (v) { return lines(v, []).map(function (l) { return l.t; }).join(' ').replace(/\s+/g, ' ').trim(); };
    if (first && size(P.runs) < 500 && (B.length > 2 || P.fills.some(function (f) { return ar(f) > 0.2 * A; }))) {
      var x0 = P.W, x1 = 0, y0 = P.H, y1 = 0, take = function (b) { x0 = Math.min(x0, b.x0); x1 = Math.max(x1, b.x1); y0 = Math.min(y0, b.y0); y1 = Math.max(y1, b.y1); }; B.forEach(take); P.runs.forEach(function (r) { take({ x0: r.x0, x1: r.x1, y0: r.y - r.s, y1: r.y + 0.3 * r.s }); }); P.fills.forEach(function (f) { if (f.c !== '#ffffff') take(f); });
      P.pics = [{ o: { v: 1, alt: words(P.runs) }, x0: Math.max(0, x0 - 6), x1: Math.min(P.W, x1 + 6), y0: Math.max(0, y0 - 6), y1: Math.min(P.H, y1 + 6), clip: [0, 0, P.W, P.H] }]; P.runs = []; P.H_ = []; P.V_ = []; P.fills = []; P.links = []; return;
    }
    var C = {}; B.forEach(function (b) { (C[b.g] = C[b.g] || []).push(b); });
    Object.keys(C).forEach(function (k) {
      var L = C[k]; if (L.length < 2) return; var u = { x0: P.W, x1: 0, y0: P.H, y1: 0 }; L.forEach(function (b) { u.x0 = Math.min(u.x0, b.x0); u.x1 = Math.max(u.x1, b.x1); u.y0 = Math.min(u.y0, b.y0); u.y1 = Math.max(u.y1, b.y1); });
      var v = text(u); if (size(v) > 250 || ar(u) > 0.8 * A) return;
      var has = function (o) { return o.x0 > u.x0 - 2 && o.x1 < u.x1 + 2 && o.y0 > u.y0 - 2 && o.y1 < u.y1 + 2; }, al = words(v);
      P.runs = P.runs.filter(function (r) { return v.indexOf(r) < 0; }); P.pics = P.pics.filter(function (f) { return !has(box(f)); }); P.fills = P.fills.filter(function (f) { return !has(f); }); P.H_ = P.H_.filter(function (h) { return !has({ x0: h.x0, x1: h.x1, y0: h.y, y1: h.y }); }); P.V_ = P.V_.filter(function (h) { return !has({ x0: h.x, x1: h.x, y0: h.y0, y1: h.y1 }); });
      P.pics.push({ o: { v: 1, alt: al }, x0: u.x0, x1: u.x1, y0: u.y0, y1: u.y1, clip: [0, 0, P.W, P.H] });
    });
  }
  // only greys, or nothing darker than a faint tint (a watermark)
  function tone(c) { var d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, n = d.length / 4, col = 0, dark = 0, st = Math.max(1, Math.floor(n / 60000)) * 4, m = 0; for (var i = 0; i < d.length; i += st) { m++; var a = d[i], b = d[i + 1], e = d[i + 2]; if (Math.max(a, b, e) - Math.min(a, b, e) > 18) col++; if (a + b + e < 480) dark++; } return { grey: col < 0.002 * m, faint: dark < 0.001 * m && col < 0.002 * m }; }
  // Pictures at their own resolution; specks, rules and whole-page scans are not pictures.
  function pictures(P, skip, first) {
    var out = (P.add || []).slice(), p = Promise.resolve(); if (!P.own_) stacks(P, skip, first);
    P.pics.forEach(function (f) {
      var vx0 = Math.max(f.x0, f.clip[0]), vx1 = Math.min(f.x1, f.clip[2]), vy0 = Math.max(f.y0, f.clip[1]), vy1 = Math.min(f.y1, f.clip[3]), w = vx1 - vx0, h = vy1 - vy0;
      if (!f.o.row && (w < 14 || h < 12 || (w < 24 && h < 24)) || !f.o.v && ((w > P.W * 0.96 && h > P.H * 0.85 && P.vis + P.inv >= 40) || skip(f))) return;
      if (f.o.v) { p = p.then(function () { return draw(P, f); }).then(function (m) { if (m && !(f.o.alt == null && w * h > 0.01 * P.W * P.H && tone(m.cv).faint)) { m.alt = f.o.alt; out.push(m); } }); return; }
      p = p.then(function () { return f.o.d ? f.o.d : P.get(f.o.id); }).then(function (o) {
        if (!o) return;
        var iw = o.width || (o.bitmap && o.bitmap.width), ih = o.height || (o.bitmap && o.bitmap.height); if (!iw || !ih) return;
        var cv = document.createElement('canvas'), cx = cv.getContext('2d'); cv.width = iw; cv.height = ih;
        if (o.bitmap) cx.drawImage(o.bitmap, 0, 0);
        else if (o.data) {
          var id = cx.createImageData(iw, ih), s = o.data, d = id.data, n = iw * ih, a, b;
          if (s.length >= n * 4) d.set(s.subarray ? s.subarray(0, n * 4) : s);
          else if (s.length >= n * 3) for (a = 0, b = 0; a < n; a++) { d[b++] = s[a * 3]; d[b++] = s[a * 3 + 1]; d[b++] = s[a * 3 + 2]; d[b++] = 255; }
          else if (s.length >= n) for (a = 0, b = 0; a < n; a++) { d[b++] = s[a]; d[b++] = s[a]; d[b++] = s[a]; d[b++] = 255; }
          else { var rb = (iw + 7) >> 3; if (s.length < rb * ih) return; for (a = 0, b = 0; a < n; a++) { var ry = (a / iw) | 0, rx = a % iw, v = (s[ry * rb + (rx >> 3)] >> (7 - (rx & 7))) & 1 ? 255 : 0; d[b++] = v; d[b++] = v; d[b++] = v; d[b++] = 255; } }
          cx.putImageData(id, 0, 0);
        } else return;
        // a picture that the page turns or mirrors is turned here as well
        var mt = f.m; if (mt) {
          var qt = Math.abs(mt[0]) < 0.05 * Math.abs(mt[1]) && Math.abs(mt[3]) < 0.05 * Math.abs(mt[2]), up = Math.abs(mt[1]) < 0.05 * Math.abs(mt[0]) && Math.abs(mt[2]) < 0.05 * Math.abs(mt[3]);
          if (qt || up && (mt[0] < 0 || mt[3] > 0)) {
            var tw = qt ? ih : iw, th = qt ? iw : ih, tc = document.createElement('canvas'), tx = tc.getContext('2d'), kx = tw / ((f.x1 - f.x0) || 1), ky = th / ((f.y1 - f.y0) || 1); tc.width = tw; tc.height = th;
            tx.setTransform(mt[0] / iw * kx, mt[1] / iw * ky, -mt[2] / ih * kx, -mt[3] / ih * ky, (mt[2] + mt[4] - f.x0) * kx, (mt[3] + mt[5] - f.y0) * ky); tx.drawImage(cv, 0, 0); cv = tc; iw = tw; ih = th;
          }
        }
        // the part left by the page's own crop, on white, no more points than the printed size can show
        var fx = (f.x1 - f.x0) || 1, fy = (f.y1 - f.y0) || 1, sx = (vx0 - f.x0) / fx * iw, sy = (vy0 - f.y0) / fy * ih, sw = w / fx * iw, sh = h / fy * ih, k = Math.min(1, Math.min(1280, Math.max(640, 3.2 * w)) / sw);
        var oc = document.createElement('canvas'), ox = oc.getContext('2d'); oc.width = Math.max(1, Math.round(sw * k)); oc.height = Math.max(1, Math.round(sh * k)); ox.fillStyle = '#fff'; ox.fillRect(0, 0, oc.width, oc.height); ox.drawImage(cv, sx, sy, sw, sh, 0, 0, oc.width, oc.height);
        if (blank(oc)) return; if (f.sh || w * h > 0.03 * P.W * P.H) { var tn = tone(oc); if (f.sh && tn.grey || tn.faint) return; }
        out.push({ cv: oc, x0: vx0, x1: vx1, y0: vy0, y1: vy1 });
      });
    });
    return p.then(function () {
      var near = function (a, b) { return Math.abs(a - b) < 1.6; }, hit = true;
      while (hit) { hit = false; for (var i = 0; i < out.length && !hit; i++) for (var j = 0; j < out.length && !hit; j++) { var a = out[i], b = out[j]; if (i === j) continue;
        var v = near(a.x0, b.x0) && near(a.x1, b.x1) && near(a.y1, b.y0), h = near(a.y0, b.y0) && near(a.y1, b.y1) && near(a.x1, b.x0); if (!v && !h) continue;
        var w = Math.max(a.cv.width, b.cv.width), t = Math.max(a.cv.height, b.cv.height), c = document.createElement('canvas'), x = c.getContext('2d');
        if (v) { var ha = Math.round(a.cv.height * w / a.cv.width), hb = Math.round(b.cv.height * w / b.cv.width); c.width = w; c.height = ha + hb; x.drawImage(a.cv, 0, 0, w, ha); x.drawImage(b.cv, 0, ha, w, hb); }
        else { var wa = Math.round(a.cv.width * t / a.cv.height), wb = Math.round(b.cv.width * t / b.cv.height); c.width = wa + wb; c.height = t; x.drawImage(a.cv, 0, 0, wa, t); x.drawImage(b.cv, wa, 0, wb, t); }
        out[i] = { cv: c, x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), y0: Math.min(a.y0, b.y0), y1: Math.max(a.y1, b.y1) }; out.splice(j, 1); hit = true; } }
      return out.map(function (m) { var png = m.cv.toDataURL('image/png'), jpg = m.cv.toDataURL('image/jpeg', 0.86), web = m.cv.toDataURL('image/webp', 0.88), best = png.length <= jpg.length * 1.05 ? png : jpg, o = { src: /^data:image\/webp/.test(web) && web.length < 0.85 * best.length ? web : best, x0: m.x0, x1: m.x1, y0: m.y0, y1: m.y1, pw: m.cv.width, ph: m.cv.height, alt: m.alt || '' }; m.cv.width = m.cv.height = 1; return o; });
    });
  }

  /* ---- running headers, footers and page borders ---- */
  // Marks that are never part of the order: page numbers, "P.T.O.", "Contd...2/-", the e-office stamp, the head of a printed web page
  var NUM = /^(-\s*)?#(\s*-)?$|^[-\u2013\u2014:~=.\s]+#[-\u2013\u2014:~=.\s]+$|^(page|पृष्ठ)\s*(no\.?\s*)?[:\-]?\s*#(\s*(o[ft]|\/)\s*#)?$|^#\s*(o[ft]|\/)\s*#$|^#?\s*\|?\s*p\s*a\s*g\s*e\s*\|?\s*#?$|^\[\s*#\s*\]$|^pg\.?\s*#(\s*(of|\/)\s*#)?$/i;
  var TURN = /^p\s*\.?\s*t\s*\.?\s*o\s*\.?$|^\(?(contd|cont|continued)\b[\s.\u2026:,\-]*(on\s+|from\s+)?(next\s+|pre-?)?(page\s*)?(no\.?\s*)?[#\/\-\s.\u2026)]*$|^(from|contd\.? from) pre-?(vious )?page\s*[:.\-]*$/i;
  var STAMP = /(^|\s)I\/\d{3,8}\/20\d\d$|^\d{5,8}\/20\d\d\/[^\s\/]\S{1,40}$|^(file\s*no\.?.{0,70})?\(?computer\s*no\.?\s*:?\s*\d+\)?$|generated from eoffice by|^scanned (by|with) (camscanner|adobe scan|\S+ scanner)|^\d\d:\d\d:\d\d \+05'30'$/i;
  var WEB = /^https?:\/\/\S+(\s+\d+\/\d+)?$|^\d{1,2}\/\d{1,2}\/\d{2,4},?\s.*https?:\/\/|^\d{1,2}\/\d{1,2}\/\d{2,4},\s*\d{1,2}:\d\d\s*[AP]M\b/i;
  var GAZ = /^(?!.{0,6}to be published).*the gazette of india\s*:?\s*(extraordinary)?|Hkkjr dk jkti=k|भारत का राजपत्र|भारत का रा[\u0900-\u097f\s]{1,8}त्र\s*:?\s*असा/i;
  var PRESS = /uploaded by dte\.? of printing|controller of publications|^(and )?published by the controller|^printed by the manager,? government of india press|^MGIP(MRND|F)/i, GI = /^\d{2,5}GI\/\d{2,5}(\(?\d*\)?)?$/i, SIGN = /^(signature (not|valid).*|.{0,40}digitally signed (by|using)\b.{0,80}|.{0,50}\b\d{4}\.\d\d\.\d\d \d\d:\d\d:\d\d ?([+-]\d\d'\d\d'.{0,30}|ist)?)$/i;
  var HEAD = /government of india|ministry of|department of|directorate|dak bhawan|bharat sarkar|भारत सरकार|मंत्रालय|विभाग/i;
  // a raised sign that stands in a gap the writer left inside a line: the line is parted there
  function gaps(P) {
    // words drawn letter by letter are put together first
    var R = []; P.runs.forEach(function (r) { var a = R[R.length - 1]; if (a && !a.post && !r.pre && a.f === r.f && a.c === r.c && a.b === r.b && a.inv === r.inv && Math.abs(a.y - r.y) < 0.05 && Math.abs(a.s - r.s) < 0.05 && r.x0 - a.x1 > -0.1 * r.s && r.x0 - a.x1 < 0.06 * r.s && a.cx.length === a.t.length && r.cx.length === r.t.length) { a.t += r.t; a.cx = a.cx.concat(r.cx); a.x1 = Math.max(a.x1, r.x1); a.post = r.post; } else R.push(r); }); P.runs = R;
    P.runs.slice().forEach(function (r) {
      if (r.t.trim().length > 4 || r.t.trim().length < 1) return;
      for (var i = 0; i < P.runs.length; i++) { var q = P.runs[i], d = q.y - r.y; if (q === r || r.s > 0.95 * q.s || d < 0.1 * q.s || d > 0.7 * q.s || q.x0 > r.x0 - 2 || q.x1 < r.x1 + 2 || !q.cx || q.cx.length !== q.t.length) continue;
        for (var k = 1; k < q.cx.length; k++) if (q.t[k] !== ' ' && q.cx[k] >= r.x1 - 0.2 * q.s) break; if (k >= q.cx.length) continue;
        var j = k - 1; while (j > 0 && q.t[j] === ' ') j--; if (q.cx[j] > r.x0 || q.cx[k] - r.x0 < 0.7 * (r.x1 - r.x0)) continue;
        var n = {}; for (var z in q) n[z] = q[z]; n.t = q.t.slice(k); n.cx = q.cx.slice(k); n.x0 = n.cx[0]; n.pre = 1; q.t = q.t.slice(0, j + 1); q.cx = q.cx.slice(0, j + 1); q.x1 = Math.min(r.x0, q.x1); q.post = 0; P.runs.splice(i + 1, 0, n); break; }
    });
  }
  function halves(pages) {
    var num = function (t) { t = t.trim().replace(/^[-\u2013 ]+|[-\u2013 ]+$/g, ''); return /^\d{1,3}$/.test(t) ? +t : null; }, n = 0, hit = pages.map(function (P) {
      if (P.W < 1.15 * P.H || P.rot % 180 && P.rot !== P.pg.rotate) return 0; var m = P.W / 2, l = {}, r = {}, x = 0, a = [], b = [];
      P.runs.forEach(function (q) { if (q.x0 < m - 6 && q.x1 > m + 6) x++; else if (q.x1 <= m + 6) { l[Math.round(q.y / 4)] = 1; if (num(q.t) != null) a.push(q); } else { r[Math.round(q.y / 4)] = 1; if (num(q.t) != null) b.push(q); } });
      if (x > 1 || P.H_.filter(function (h) { return h.x0 < m - 12 && h.x1 > m + 12; }).length > 1) return 0; if (Object.keys(l).length < 4 && Object.keys(r).length < 4) return 0;
      if (a.some(function (p) { return b.some(function (q) { return Math.abs(p.y - q.y) < 4 && num(q.t) - num(p.t) === 1 && (p.y > 0.85 * P.H || p.y < 0.12 * P.H); }); })) { n++; return 1; } return 2;
    });
    if (n < 3 || n < 0.4 * hit.filter(Boolean).length) return pages;
    var O = []; pages.forEach(function (P, i) {
      if (!hit[i]) return O.push(P); var m = P.W / 2;
      [0, m].forEach(function (ox) {
        var Q = {}; for (var k in P) Q[k] = P[k]; Q.W = m; Q.ox = ox; var mv = function (o) { var c = {}; for (var k in o) c[k] = o[k]; ['x0', 'x1', 'x'].forEach(function (k) { if (typeof c[k] === 'number') c[k] -= ox; }); if (c.cx) c.cx = c.cx.map(function (v) { return v - ox; }); if (c.clip) c.clip = [Math.max(0, c.clip[0] - ox), c.clip[1], Math.min(m, c.clip[2] - ox), c.clip[3]]; return c; };
        ['runs', 'H_', 'V_', 'fills', 'pics', 'links', 'art'].forEach(function (k) { Q[k] = (P[k] || []).filter(function (o) { var c = o.x != null ? o.x : (o.x0 + o.x1) / 2; return ox ? c > m : c <= m; }).map(mv); });
        if (Q.runs.length || Q.pics.length) O.push(Q);
      });
    });
    O.forEach(function (P, i) { P.n = i + 1; }); return O;
  }
  function dropRunning(pages) {
    pages.forEach(function (P) { P.runs = P.runs.filter(function (r) { return r.y > -1 && r.y < P.H + 4 && r.x1 > 1 && r.x0 < P.W - 1; }); });   // written outside the paper
    var n = pages.length, need = Math.max(2, Math.ceil(n * 0.4)), key = function (t) { return t.toLowerCase().replace(/\d+/g, '#').replace(/\s+/g, ' ').trim(); }, lett = function (t) { return (t.match(/[a-z\u0900-\u097f]/gi) || []).length; };
    var usual = +major(pages.reduce(function (a, P) { return a.concat(P.runs); }, []), function (r) { return r1(r.s); }) || 11;
    var tops = [], feet = [], G = {}, rows = pages.map(function (P, i) {
      var L = {}; P.runs.forEach(function (r) { var k = Math.round(r.y / 3), g = L[k] || L[k - 1] || L[k + 1]; if (!g) g = L[k] = { y: r.y, r: [], i: i }; g.r.push(r); });
      var R = Object.keys(L).map(function (k) { return L[k]; }).sort(function (a, b) { return a.y - b.y; });
      var cols = {}; P.V_.slice().sort(function (a, b) { return a.y0 - b.y0; }).forEach(function (v) { var k = Math.round(v.x / 2), c = cols[k] || cols[k - 1] || cols[k + 1]; if (!c) c = cols[k] = []; var l = c[c.length - 1]; if (l && v.y0 < l[1] + 3) l[1] = Math.max(l[1], v.y1); else c.push([v.y0, v.y1]); });
      P.cols = Object.keys(cols).reduce(function (a, k) { return a.concat(cols[k]); }, []);
      if (R.length) { tops.push(R[0].y / P.H); feet.push(R[R.length - 1].y / P.H); } P.nr = R.length;
      R.forEach(function (g, j) {
        g.r.sort(function (a, b) { return a.x0 - b.x0; }); g.e = g.y < P.H * 0.11 ? 't' : g.y > P.H * 0.895 ? 'b' : ''; g.end = j < 3 ? 't' : j > R.length - 4 ? 'b' : '';
        g.t = g.r.map(function (r) { return r.t; }).join(' ').replace(/\s+/g, ' ').trim(); g.n = (g.t.match(/\d+/g) || []).map(Number); g.q = key(g.t); g.pk = g.q.replace(/[^a-z#\u0900-\u097f]+/g, '');
        g.tb = P.V_.filter(function (v) { return v.y0 < g.y - 2 && v.y1 > g.y - 2; }).length > 1;
        g.in = P.cols.filter(function (c) { return c[0] < g.y - 2 && c[1] > g.y - 2 && c[1] - c[0] > P.H * 0.15 && c[1] - c[0] < P.H * 0.88; }).length > 2;
      });
      return R;
    });
    tops.sort(function (a, b) { return a - b; }); feet.sort(function (a, b) { return b - a; });
    var zt = n > 4 ? Math.min(0.24, tops[Math.floor(tops.length * 0.2)] + 0.03) : 0, zb = n > 4 ? Math.max(0.78, feet[Math.floor(feet.length * 0.2)] - 0.03) : 1;
    rows.forEach(function (R, i) { R.forEach(function (g) { var v = g.y / pages[i].H, e = g.e || (g.end && R.length > 6 ? v < zt ? 't' : v > zb ? 'b' : '' : ''); g.x = e; if (e) { var k = e + g.pk; (G[k] = G[k] || []).push(g); } }); });
    // page numbers that stand alone: first or last on their pages and counting them
    if (n > 3) { var C = {}; rows.forEach(function (R, i) { R.forEach(function (g, j) { if (j > 1 && j < R.length - 2 || g.tb || !NUM.test(g.q) || !g.n.length) return; var k = (j < 2 ? 't' : 'b') + (g.n[0] - i); (C[k] = C[k] || []).push(g); }); });
      Object.keys(C).forEach(function (k) { if (C[k].length >= Math.max(3, 0.25 * n)) C[k].forEach(function (g) { g.gone = 1; }); }); }
    var onp = {}; rows.forEach(function (R) { var z = {}; R.forEach(function (g) { if (!z['k' + g.pk]) { z['k' + g.pk] = 1; onp[g.pk] = (onp[g.pk] || 0) + 1; } }); });
    // old page numbers left loose in the text of a file that was set anew: single numbers that go on counting from page to page
    if (n > 6) { var lone = []; rows.forEach(function (R, i) { R.forEach(function (g) { if (!g.tb && !g.in) g.r.forEach(function (r, j) { var t = r.t.trim(); if (/^\d{1,3}$/.test(t) && (!j || r.x0 - g.r[j - 1].x1 > 60) && (!g.r[j + 1] || g.r[j + 1].x0 - r.x1 > 60)) lone.push({ g: g, r: r, v: +t, i: i }); }); }); });
      var best = []; for (var a0 = 0; a0 < lone.length && a0 < 40; a0++) { var ch0 = [lone[a0]]; for (var b0 = a0 + 1; b0 < lone.length; b0++) { var z0 = ch0[ch0.length - 1]; if (lone[b0].v > z0.v && lone[b0].v <= z0.v + 2 && lone[b0].i - z0.i < 5) ch0.push(lone[b0]); } if (ch0.length > best.length) best = ch0; }
      var pg0 = {}; best.forEach(function (x) { pg0[x.i] = 1; }); if (best.length > 5 && best.length >= 0.4 * n && (Object.keys(pg0).length > 0.75 * best.length || Object.keys(pg0).length > 0.45 * best.length && Object.keys(pg0).length > 0.8 * n && best.every(function (x) { return Math.abs(x.r.x0 - best[0].r.x0) < 7; })) && lone.length < 1.6 * best.length) best.forEach(function (x) { var P = pages[x.i]; P.runs = P.runs.filter(function (r) { return r !== x.r; }); if (x.g.r.length < 2) x.g.gone = 1; else x.g.r = x.g.r.filter(function (r) { return r !== x.r; }); }); }
    // The same line near the edge of many pages. Its numbers must stay the same or count the pages: the rows of a table do neither.
    Object.keys(G).forEach(function (k) {
      var A = G[k], top = k[0] === 't', seen = {}, c = 0; A.forEach(function (g) { if (!seen[g.i]) { seen[g.i] = 1; c++; } }); if (n < 2 || c < need) return;
      var m = Math.min.apply(null, A.map(function (g) { return g.n.length; })), often = function (v) { var d = {}, b = null; v.forEach(function (x) { d[x] = (d[x] || 0) + 1; if (b == null || d[x] > d[b]) b = x; }); return [b, d[b]]; }, S = [];
      for (var s = 0; s < m; s++) { var f = often(A.map(function (g) { return g.n[s]; })), o = often(A.map(function (g) { return g.n[s] - g.i; })); S.push(f[1] >= o[1] ? { v: +f[0], c: f[1] } : { o: +o[0], c: o[1] }); }
      var t0 = A[0].t; var pn = lett(t0) > 11 && S.some(function (x) { return x.o != null && x.c >= need; }); if (pn) S = S.filter(function (x) { return x.c >= need && x.o != null; }); if (S.some(function (x) { return x.c < need || (x.o != null && /^\s*(annex|append|form|schedule|chapter|part|table|statement|proforma|अनुलग्नक|परिशिष्ट)/i.test(t0)); })) return;
      if (!pn) A = A.filter(function (g) { return S.every(function (x, s) { return x.o != null ? g.n[s] - g.i === x.o : g.n[s] === x.v; }); });
      if (top && HEAD.test(t0) && !GAZ.test(t0)) return;   // the head of a letter, not of a page
      var junk = NUM.test(A[0].q) || STAMP.test(t0) || WEB.test(t0) || GAZ.test(t0) || /(^|[^a-z])page\s*:?\s*(no\.?\s*)?\d+/i.test(t0) || lett(t0) < 4 && !(top && A[0].tb && lett(t0) > 1) || !top && /@\s?[a-z0-9.\- ]+\.\s?[a-z]{2,}/i.test(t0), keep = null; if (!junk && (!top && A.some(function (g) { return g.tb; }) || A.filter(function (g) { return g.in; }).length > 0.5 * A.length)) return;
      if (!junk && top && (A[0].i === 0 && !(pages[0].pics.length > 2 && pages[0].vis < 600) && !rows[0].some(function (g) { return !g.x && g.pk === A[0].pk; }) || A[0].tb || A[0].r[0].s > 1.15 * usual || /^\s*(appendix|annexure|annex|schedule)\b/i.test(t0))) keep = A[0];   // a title once
      if (keep && n > 3) { var wd = function (t) { return t.toLowerCase().match(/[a-z\u0900-\u097f]{3,}/g) || []; }, ws = wd(t0), R0 = rows[keep.i].filter(function (g) { return A.indexOf(g) < 0 && (onp[g.pk] || 0) < need; }); if (ws.length > 2) for (var a3 = 0; a3 < R0.length && keep; a3++) for (var b3 = 1; b3 < 5 && keep; b3++) { var o3 = [].concat.apply([], R0.slice(a3, a3 + b3).map(function (g) { return wd(g.t); })); if (o3.length <= 2 * ws.length + 3 && ws.filter(function (w) { return o3.indexOf(w) >= 0; }).length >= 0.6 * ws.length) keep = null; } }   // said in the text as well
      if (!junk && !top && lett(t0) >= (n <= 3 ? 25 : 90)) keep = A[A.length - 1];                                                     // a note or an address once
      A.forEach(function (g) { if (g !== keep) g.gone = 1; else g.kept = 1; });
    });
    var foot = {}; rows.forEach(function (R, i) { R.forEach(function (g) { if (g.gone && g.y > pages[i].H * 0.88) { var k = g.pk + '@' + Math.round(g.y / 8); foot[k] = (foot[k] || 0) + 1; } }); });
    rows.forEach(function (R, i) { R.forEach(function (g) { if (!g.gone && !g.kept && g.y > pages[i].H * 0.88 && foot[g.pk + '@' + Math.round(g.y / 8)] >= need) g.gone = 1; }); });
    // the line at the very top or foot that carries the page's own number at its end
    if (n > 5) { var ends = function (g) { var a = g.r[0].t.trim(), b = g.r[g.r.length - 1].t.trim(), o = []; [a, b].forEach(function (t) { if (/^\d{1,3}$/.test(t)) o.push(+t); }); return o; }, V = {}, sides = rows.map(function (R) { return R.filter(function (g, j) { return g.x && !g.tb && (j < 2 || j > R.length - 3) && g.t.length < 110; }); });
      sides.forEach(function (R, i) { var s = {}; R.forEach(function (g) { ends(g).forEach(function (v) { s[v - i] = 1; }); }); Object.keys(s).forEach(function (o) { V[o] = (V[o] || 0) + 1; }); });
      var bo = Object.keys(V).sort(function (a, b) { return V[b] - V[a]; })[0]; if (bo != null && V[bo] >= 0.5 * n) sides.forEach(function (R, i) { R.forEach(function (g) { if (!g.kept && ends(g).indexOf(i + +bo) >= 0) g.gone = 1; }); }); }
    // heads and feet of a part of the file only (a chapter's name on its own pages): the outermost line, the same words at the same height
    if (n > 3) for (var turn = 0; turn < 4; turn++) {
      var E2 = {}, any = 0; rows.forEach(function (R, i) { var H = pages[i].H, V2 = R.filter(function (g) { return !g.gone; }); if (!V2.length) return; var lo = Math.min.apply(null, V2.map(function (g) { return g.y; })), hi = Math.max.apply(null, V2.map(function (g) { return g.y; }));
        V2.forEach(function (g) { if (g.kept2) return; var w = g.y < 0.125 * H && g.y < lo + 3 ? 't' : g.y > 0.87 * H && g.y > hi - 3 ? 'b' : ''; if (!w) return; var k = w + g.pk.replace(/#/g, ''); (E2[k] = E2[k] || []).push(g); }); });
      Object.keys(E2).forEach(function (k) {
        var w = k.charAt(0), B = E2[k], nm = k.slice(1); if (nm.length < 5 || B.length < 3) return; if (/^(signature|date|place|station|designation|name|total|sd|contd|provided)/i.test(nm) && B.length < 0.6 * n) return;
        var ys = B.map(function (g) { return g.y; }).sort(function (a, b) { return a - b; }), my = ys[Math.floor(ys.length / 2)]; B = B.filter(function (g) { return Math.abs(g.y - my) < 5; }); var pg = {}; B.forEach(function (g) { pg[g.i] = 1; }); var ps = Object.keys(pg).map(Number).sort(function (a, b) { return a - b; }), c = ps.length, sp = ps[c - 1] - ps[0] + 1;
        if (c < 3 || c < 0.3 * sp || c < 6 && c < 0.5 * sp) return; if (B.some(function (g) { return g.tb; }) && (w === 't' || c < 5 || c < 0.6 * n)) return; if (HEAD.test(B[0].t) && !(c >= 6 && (c >= 0.5 * n || c >= 0.85 * sp))) return;
        var keep = null; if (w === 't') { var ws = B[0].t.toLowerCase().match(/[a-z\u0900-\u097f]{3,}/g) || [], said = rows.some(function (R) { return R.some(function (g) { if (g.gone || B.indexOf(g) >= 0 || g.pk.replace(/#/g, '') === nm && g.x) return false; var o = g.t.toLowerCase(); var q = g.pk.replace(/#/g, ''); return q === nm || nm.length > 24 && q.length < 1.7 * nm.length && ws.length > 4 && !/(tier|part|class|group|category|zone)[ivxabcd]+/.test(nm) && ws.filter(function (x) { return o.indexOf(x) >= 0; }).length >= 0.75 * ws.length; }); }); if (!said) keep = B[0]; }
        B.forEach(function (g) { if (g === keep) g.kept2 = 1; else { g.gone = 1; g.kept = 0; any++; } });
      });
      if (!any) break;
    }
    // a seal or mark at one and the same place on nearly every page
    if (n > 10) { var SL = {}; rows.forEach(function (R) { R.forEach(function (g) { if (g.gone || g.tb || g.pk.length < 5) return; var k = g.pk + '@' + Math.round(g.y / 3) + ':' + Math.round(g.r[0].x0 / 3); (SL[k] = SL[k] || []).push(g); }); }); Object.keys(SL).forEach(function (k) { if (SL[k].length >= 0.8 * n && !/#/.test(k.split('@')[0])) SL[k].forEach(function (g) { g.gone = 1; }); }); }
    // what goes on below such a head, word for word the same on the pages
    if (n >= 3) { var X = {}; rows.forEach(function (R) { R.forEach(function (g) { if (!g.e && !g.tb && lett(g.t) > 20) { var k = g.t + '@' + Math.round(g.y / 6); (X[k] = X[k] || []).push(g); } }); });
      rows.forEach(function (R, i) { if (!i) return; for (var j = 1; j < R.length && j < 14; j++) if (!R[j].e && !R[j].gone && R[j - 1].gone && !HEAD.test(R[j].t)) { var x = X[R[j].t + '@' + Math.round(R[j].y / 6)]; if (x && x.length >= need && x[0].i === 0) R[j].gone = 1; else break; } }); }
    pages.forEach(function (P, i) {
      var R = rows[i], gone = []; R.forEach(function (g) {
        if (g.kept) return; var edge = g.e || g.end, near = g.y < P.H * 0.24 || g.y > P.H * 0.8; if (!g.tb && n > 1 && /^(\d+\s*\|\s*page|page\s*\d+\s*of\s*\d+)$/i.test(g.t) && (edge || g.n.length > 1 && g.n[1] === n)) g.gone = 1;
        if (g.e && NUM.test(g.q) || edge && near && NUM.test(g.q) && /^[^#]+#[^#]+$/.test(g.q) || edge && !g.tb && TURN.test(g.q) || g.y < P.H * 0.13 && STAMP.test(g.t) || g.e === 'b' && STAMP.test(g.t) || g.e && WEB.test(g.t) || i && g.e === 't' && GAZ.test(g.t) && g.t.length < 110 || g.y > P.H * 0.8 && (GI.test(g.t.replace(/\s/g, '')) || PRESS.test(g.t)) || SIGN.test(g.t) || /^\W*back to (contents|index|top)\W*$/i.test(g.t)) g.gone = 1;
        if (g.gone) gone = gone.concat(g.r);
      });
      P.runs = P.runs.filter(function (r) { return gone.indexOf(r) < 0; });
      // the rule that goes with such a head or foot
      R.forEach(function (g) { if (!g.gone) return; var t = g.y < P.H * 0.2, b = g.y > P.H * 0.8; if (!t && !b) return; P.H_ = P.H_.filter(function (h) { return !(h.x1 - h.x0 > 0.5 * P.W && (t ? h.y > g.y - 3 && h.y < g.y + 17 : h.y < g.y && h.y > g.y - 24) && !P.V_.some(function (v) { return v.y0 < h.y + 3 && v.y1 > h.y - 3; })); }); });
    });
    // lines, shades and pictures that stand at the same place near the edge of many pages
    var same = function (get, ok) {
      var c = {}; pages.forEach(function (P) { var s = {}; get(P).forEach(function (o) { var k = ok(o, P); if (k && !s[k]) { s[k] = 1; c[k] = (c[k] || 0) + 1; } }); }); return c;
    };
    var q = function (v) { return Math.round(v / 4); };
    var kh = function (o, P) { return (o.y < P.H * 0.11 || o.y > P.H * 0.88) && (q(o.y) + ':' + q(o.x0) + ':' + q(o.x1)); }, kv = function (o, P) { return (o.y1 - o.y0 > P.H * 0.6 && P.V_.filter(function (v) { return Math.abs(v.y0 - o.y0) < 4 && Math.abs(v.y1 - o.y1) < 4; }).length < 3 || (o.y1 < P.H * 0.12 || o.y0 > P.H * 0.88) && !(P.cols || []).some(function (c) { return c[0] < o.y0 + 1 && c[1] > o.y1 - 1 && c[1] - c[0] > P.H * 0.15; })) && (q(o.x) + ':' + q(o.y0) + ':' + q(o.y1)); }, kf = function (o, P) { return (o.y1 < P.H * 0.12 || o.y0 > P.H * 0.88 || o.x1 - o.x0 > P.W * 0.9 && o.y1 - o.y0 > P.H * 0.8) && (q(o.x0) + ':' + q(o.y0) + ':' + q(o.x1) + ':' + q(o.y1)); };
    var ch = same(function (P) { return P.H_; }, kh), cv = same(function (P) { return P.V_; }, kv), cf = same(function (P) { return P.fills; }, kf), ci = same(function (P) { return P.pics; }, function (o) { return [o.x0, o.y0, o.x1, o.y1].map(q).join(':'); });
    var few = n < 3 ? 1e9 : Math.max(3, need);
    // one and the same picture behind the words of most pages: a publisher's mark
    var mark = {}; if (n > 3) { var cg = same(function (P) { return P.pics.filter(function (f) { return f.o && /^g_/.test(String(f.o.id || '')); }); }, function (o) { return [o.x0, o.y0, o.x1, o.y1].map(q).join(':'); }); Object.keys(ci).forEach(function (k) { if (ci[k] >= 0.6 * n && cg[k] >= 0.5 * (n - 2)) mark[k] = 1; }); }
    pages.forEach(function (P) {
      var tall = P.V_.filter(function (o) { return o.y1 - o.y0 >= P.H * 0.9; }); P.V_ = P.V_.filter(function (o) { var k = kv(o, P); return !(k && cv[k] >= few) && (o.y1 - o.y0 < P.H * 0.9 || tall.length > 2); });
      var held = function (o) { return P.V_.filter(function (v) { return v.y0 < o.y + 3 && v.y1 > o.y - 3 && v.x > o.x0 - 3 && v.x < o.x1 + 3; }).length > 1; };
      P.H_ = P.H_.filter(function (o) { var k = kh(o, P); return !(k && ch[k] >= few && !held(o)) && !(o.x1 - o.x0 > P.W * 0.8 && (o.y < P.H * 0.045 || o.y > P.H * 0.955)); });
      P.fills = P.fills.filter(function (o) { var k = kf(o, P); return !(k && cf[k] >= few) && !(o.x1 - o.x0 > P.W * 0.95 && o.y1 - o.y0 > P.H * 0.9); });
      P.skip = function (f) { var k = [f.x0, f.y0, f.x1, f.y1].map(q).join(':'); if (mark[k]) return true; return ci[k] >= few && (f.y1 < P.H * 0.2 || f.y0 > P.H * 0.8 || (f.x1 - f.x0) * (f.y1 - f.y0) > P.W * P.H * 0.3); };
    });
  }

  /* ---- lines ---- */
  function D0(rs, r) { var m = 0; rs.forEach(function (q) { if (q !== r && Math.abs(q.y - r.y) < q.s && q.x0 - r.x1 > -1.5 && q.x0 - r.x1 < 2 * q.s) m = Math.max(m, q.s); }); return rs.some(function (q) { return q !== r && Math.abs(q.y - r.y) < 0.8 * r.s && r.x0 - q.x1 > -1.5 && r.x0 - q.x1 < 1.5 * r.s; }) ? 0 : m; }
  function lines(runs, links, cell) {
    var L = [], rs = runs.slice().sort(function (a, b) { return a.y - b.y || a.x0 - b.x0; }), late = [];
    // a small raised or lowered sign (a footnote's number) goes with the word beside it
    rs.forEach(function (r) {
      if (r.t.trim().length > 4 || r.o) return;
      var b = rs.filter(function (q) { var d = q.y - r.y; return (r.s < 0.8 * q.s || /^(st|nd|rd|th)$/i.test(r.t.trim()) && r.s < 1.02 * q.s && d > 0 && /\d\s*$/.test(q.t) && r.x0 - q.x1 > -1.5) && d > -0.35 * q.s && d < 0.7 * q.s && Math.abs(d) > 0.05 * q.s && (r.x0 - q.x1 > -1.5 && r.x0 - q.x1 < 0.5 * q.s || q.x0 - r.x1 > -1.5 && q.x0 - r.x1 < 0.5 * q.s); })[0];
      // a footnote's number a little away from its note
      if (!b && /^\d{1,3}$/.test(r.t.trim()) && r.s < 0.86 * (D0(rs, r) || 0)) b = rs.filter(function (q) { var d = q.y - r.y; return q !== r && r.s < 0.86 * q.s && d > 0.05 * q.s && d < 0.7 * q.s && q.x0 - r.x1 > -1.5 && q.x0 - r.x1 < 1.9 * q.s; })[0];
      if (b) { r.by = b; late.push(r); }
    });
    rs.forEach(function (r) {
      if (r.by) return;
      var ln = null; for (var k = L.length - 1; k >= 0 && k >= L.length - 4; k--) { var d = Math.abs(L[k].y - r.y), S = Math.max(L[k].s, r.s), lit = Math.min(L[k].s, r.s) < 0.8 * S; if (d <= Math.max(1.6, (r.o === 2 ? 0.26 : r.o ? 0.5 : 0.3) * S) || (lit && d <= 0.55 * S && r.x0 > L[k].x0 - S)) { ln = L[k]; break; } }
      if (!ln) { ln = { y: r.y, s: r.s, x0: r.x0, r: [] }; L.push(ln); }
      ln.r.push(r); if (r.s > ln.s * 1.02) { ln.s = r.s; ln.y = r.y; } ln.x0 = Math.min(ln.x0, r.x0);
    });
    late.forEach(function (r) { var ln = L.filter(function (l) { return l.r.indexOf(r.by) >= 0; })[0]; r.by = null; if (ln) { ln.r.push(r); ln.x0 = Math.min(ln.x0, r.x0); } else L.push({ y: r.y, s: r.s, x0: r.x0, r: [r] }); });
    L.forEach(function (ln) {
      if (ln.r.length > 1) ln.r = holes(ln.r);
      ln.r.sort(function (a, b) { return a.x0 - b.x0; });
      var segs = [], cur = null, prev = null, thr = Math.max(wide(ln), cell ? 3.2 * ln.s : 0);
      ln.r.forEach(function (r) {
        // the same words drawn twice, a hair apart, are one bold word
        if (prev && r.t === prev.t && Math.abs(r.x0 - prev.x0) < 0.12 * r.s && Math.abs(r.y - prev.y) < 0.2 * r.s) { prev.b = true; if (cur) cur.sp[cur.sp.length - 1].b = true; return; }
        var gap = cur ? r.x0 - cur.x1 : 0;
        if (!cur || gap > thr) { cur = { x0: r.x0, x1: r.x1, sp: [] }; segs.push(cur); prev = null; }
        var t = r.t, sup = r.s < 0.82 * ln.s && ln.y - r.y > 0.12 * ln.s ? 'sup' : r.s < 0.82 * ln.s && r.y - ln.y > 0.08 * ln.s ? 'sub' : '';
        if (cur.sp.length && !/\s$/.test(cur.sp[cur.sp.length - 1].t) && !/^\s/.test(t) && (gap > 0.16 * r.s || ((r.pre || (prev && prev.post)) && gap > 0.05 * r.s))) cur.sp[cur.sp.length - 1].t += ' ';
        cur.sp.push({ t: t, cx: r.cx, b: r.b, i: r.i, c: r.c, s: r.s, f: r.f, sup: sup, x0: r.x0, x1: r.x1, u: r.u, a: link(links, r, ln.s), hl: r.hl }); cur.x1 = Math.max(cur.x1, r.x1); prev = r;
      });
      segs.forEach(function (g) { g.t = g.sp.map(function (s) { return s.t; }).join('').replace(/\s+/g, ' ').trim(); });
      ln.segs = segs.filter(function (g) { return g.t; });
      // a list number or bullet standing apart from its text belongs to it
      if (ln.segs.length >= 2 && isMark(ln.segs[0].t) && ln.segs[1].x0 - ln.segs[0].x1 < 7 * ln.s) { var a = ln.segs[0], b = ln.segs[1]; a.sp[a.sp.length - 1].t = a.sp[a.sp.length - 1].t.replace(/\s*$/, ' '); a.mk = b.x0; a.mw = a.x1; a.sp = a.sp.concat(b.sp); a.x1 = b.x1; a.t = a.t + ' ' + b.t; ln.segs.splice(1, 1); ln.mark = true; }
      set(ln);
    });
    return L.filter(function (ln) { return ln.segs.length; }).sort(function (a, b) { return a.y - b.y; });
  }
  // In a line stretched to both edges every space is wide; only a gap much wider than the line's own spaces starts a new column.
  function holes(rs) { // a sign of another font (₹) drawn into the gap of a run: the run is cut there
    var out = []; rs.forEach(function (q) {
      var at = []; if (q.t.indexOf(' ') > 0) rs.forEach(function (r) { if (r === q || r.x0 < q.x0 + 0.5 || r.x1 > q.x1 - 0.5) return; for (var k = 1; k < q.t.length; k++) if (q.t[k - 1] === ' ' && q.cx[k - 1] <= r.x0 + 1 && q.cx[k] >= r.x1 - 1) { if (at.indexOf(k) < 0) at.push(k); break; } });
      if (!at.length) { out.push(q); return; } at.sort(function (a, b) { return a - b; }); var from = 0; at.concat([q.t.length]).forEach(function (k, i) { var o = {}; for (var z in q) o[z] = q[z]; var e = i < at.length ? k - 1 : k; o.t = q.t.slice(from, e); o.cx = q.cx.slice(from, e); o.x0 = q.cx[from]; o.x1 = e < q.t.length ? q.cx[e] : q.x1; if (from) o.pre = 0; if (i < at.length) o.post = 0; if (o.t) out.push(o); from = k; });
    }); return out;
  }
  function wide(ln) {
    var g = [], w = 0, al = 0, e = null; ln.r.forEach(function (r) {
      if (e != null && r.x0 - e > 0.15 * ln.s) g.push(r.x0 - e); e = Math.max(e == null ? -1e9 : e, r.x1);
      for (var k = 1; k < r.t.length - 1; k++) if (r.t[k] === ' ') g.push(r.cx[k + 1] - r.cx[k]); r.t.split(' ').forEach(function (q) { if (q) { w++; if (/[a-z\u0900-\u097f]{2}/i.test(q)) al++; } });
    });
    var base = Math.max(8, 1.1 * ln.s); if (g.length < 3 || al < 0.55 * w) return base;
    g.sort(function (a, b) { return a - b; }); return Math.max(base, Math.min(3.2 * ln.s, 1.7 * g[Math.floor((g.length - 1) * 0.35)]));
  }
  function link(ls, r, s) { for (var i = 0; ls && i < ls.length; i++) { var l = ls[i], m = (r.x0 + r.x1) / 2; if (m > l.x0 - 1 && m < l.x1 + 1 && r.y > l.y0 && r.y - 0.3 * s < l.y1 + 1) return l.u; } return ''; }
  function set(ln) {
    ln.x0 = ln.segs[0].x0; ln.x1 = ln.segs[ln.segs.length - 1].x1; ln.t = ln.segs.map(function (g) { return g.t; }).join(' ');
    var g = ln.segs[0]; ln.mk = 0;
    if (g.mk) ln.mk = g.mk; else { var m = /^(\S+)\s+\S/.exec(g.t); if (m && isMark(m[1])) { ln.mark = true; var n = 0, k; for (k = 0; k < g.sp.length; k++) { n += g.sp[k].t.length; if (n >= m[1].length) break; } var s = g.sp[k]; if (s && n <= m[1].length + 1 && g.sp[k + 1]) ln.mk = g.sp[k + 1].x0; else ln.mk = g.x0 + (m[1].length + 1) * 0.5 * ln.s; } }
    ln.toc = /\.{5,}|(?:\s\.){5,}|…{3,}/.test(ln.t) && /^(.{3,}?)[\s.…]*(\d{1,4}(?:\s?[-\u2013]\s?\d{1,4})?|[ivxlc]{1,6})?$/i.test(ln.t) && /(\.{5,}|(?:\s\.){5,}|…{3,})\s*(\d{1,4}(?:\s?[-\u2013]\s?\d{1,4})?|[ivxlc]{1,6})?$/i.test(ln.t);
    var c = 0, sm = {}; ln.segs.forEach(function (q) { q.sp.forEach(function (s) { if (!s.sup) { c += s.t.length; var k = r1(s.s); sm[k] = (sm[k] || 0) + s.t.length; } }); });
    var ks = Object.keys(sm); if (ks.length) ln.s = +ks.sort(function (a, b) { return sm[b] - sm[a]; })[0];
    ln.bold = ln.segs.every(function (q) { return q.sp.every(function (s) { return s.b || !/[\wऀ-ॿ]/.test(s.t); }); });
    ln.col = ln.segs[0].sp[0].c;
  }
  var first = function (ln) { // how wide the first word of a line is
    var g = ln.segs[0]; for (var i = 0; i < g.sp.length; i++) { var s = g.sp[i], k = s.t.trim().search(/\s/); if (k > 0 && s.cx && s.cx[k]) return s.cx[k] - g.x0; if (/\s$/.test(s.t) || !g.sp[i + 1]) return s.x1 - g.x0; } return g.x1 - g.x0;
  };

  /* ---- words to HTML ---- */
  function spans(sp, D, base) {
    var out = [], last = null;
    sp.forEach(function (s) {
      var k = [s.b ? 1 : 0, s.i ? 1 : 0, s.u ? 1 : 0, s.sup, s.c, s.sup ? 0 : r1(s.s), s.a, s.f.sym ? '-' : family(s.f), s.hl || ''].join('|');
      if (last && (last.k === k || !s.t.trim())) { last.t += s.t; return; }
      last = { k: k, t: s.t, s: s }; out.push(last);
    });
    return out.map(function (o) {
      var s = o.s, h = esc(o.t), st = '', lead = /^\s*/.exec(h)[0], tail = h.trim() ? /\s*$/.exec(h)[0] : ''; h = h.trim(); if (!h) return ' ';
      if (s.b && !base.b) h = '<b>' + h + '</b>'; else if (!s.b && base.b) st += 'font-weight:400;';
      if (s.i && !base.i) h = '<i>' + h + '</i>';
      if (s.u) h = '<u>' + h + '</u>';
      if (s.sup) h = '<' + s.sup + '>' + h + '</' + s.sup + '>';
      if (s.c !== base.c && !(inky(s.c) && inky(base.c))) st += 'color:' + s.c + ';';
      if (!s.sup && Math.abs(s.s - base.s) > 0.07 * base.s) st += 'font-size:' + r2(s.s / base.s) + 'em;';
      var fm = family(s.f); if (fm !== '-' && fm !== base.fam && !/nirmala/i.test(fm + base.fam)) st += 'font-family:' + fm.replace(/"/g, "'") + ';';
      if (s.hl) st += 'background:' + s.hl + ';';
      if (s.a) h = '<a href="' + esc(s.a).replace(/"/g, '&quot;') + '" target="_blank" rel="noopener">' + h + '</a>';
      return lead + (st ? '<span style="' + st.replace(/;$/, '') + '">' + h + '</span>' : h) + tail;
    }).join('').replace(/<\/b>(\s*)<b>/g, '$1').replace(/<\/i>(\s*)<i>/g, '$1').replace(/<\/u>(\s*)<u>/g, '$1').replace(/\s+/g, ' ').trim();
  }
  var major = function (sp, get) { var m = {}, b = null; sp.forEach(function (s) { var k = get(s); if (k == null) return; m[k] = (m[k] || 0) + s.t.replace(/\s/g, '').length; }); Object.keys(m).forEach(function (k) { if (b == null || m[k] > m[b]) b = k; }); return b; };

  /* ---- paragraphs ---- */
  function pitch(ls) { var v = []; for (var i = 1; i < ls.length; i++) { var a = ls[i - 1], b = ls[i], d = (b.y - a.y) / a.s; if (Math.abs(a.s - b.s) < 0.5 && d > 0.9 && d < 2.6) v.push(d); } if (v.length < 3) return 1.25; v.sort(function (a, b) { return a - b; }); return Math.max(1.05, v[Math.floor(v.length * 0.35)]); }
  function flow(ls, L, R, D, cell, lpad) {
    var out = [], p = null, lp = cell ? Math.min(1.35, pitch(ls)) : D.lp, C = (L + R) / 2, pc = cell ? C : D.C;
    var even0 = cell && ls.length > 1 && ls.every(function (l) { return Math.abs(l.x0 - ls[0].x0) < 1.2; }) && ls.some(function (l) { return Math.abs(l.x1 - ls[0].x1) > 4; });   // lines that all begin at one place stand to the left
    var al = function (l, i) {
      if (even0) return '';
      var mid = (l.x0 + l.x1) / 2, w = l.x1 - l.x0, tol = cell ? 2.2 : 7;
      if (l.toc || l.mark && !cell) return '';
      if (cell && lpad != null && l.x0 - L < lpad + 1.2) return '';
      if (Math.min(l.x0 - L, R - l.x1) > (cell ? 3 : 12) && (Math.abs(mid - C) < tol || (!cell && (Math.abs(mid - pc) < tol || D.M && Math.abs(mid - D.M) < 3 && (l.bold || l.s > 1.12 * D.s)))) && (cell || w < (R - L) * (l.bold ? 0.96 : 0.86))) return 'center';
      if (cell ? (R - l.x1 < 7 && l.x0 - L > 9 && l.x0 - L > 2.5 * (R - l.x1) && !(ls[i + 1] && ls[i + 1].x0 - L < 7 && ls[i + 1].y - l.y < 1.8 * l.s && l.x1 - l.x0 > 0.45 * (R - L))) : (Math.abs(R - l.x1) < 14 && l.x0 > L + (R - L) * 0.42)) return 'right';
      return '';
    };
    if (!cell) ls.forEach(function (l, i) {
      var eq = function (o) { return o && Math.abs(o.x1 - l.x1) < 1.5 && Math.abs(o.s - l.s) < 0.5 && Math.abs(o.y - l.y) < 2.6 * l.s && l.x1 - l.x0 > 0.3 * (R - L) && !o.toc; }, q = ls[i - 1], n = ls[i + 1];
      l.bk = (eq(q) && Math.abs(q.x0 - l.x0) < 1.5) || (eq(n) && (Math.abs(n.x0 - l.x0) < 1.5 || ls[i + 2] && Math.abs(ls[i + 2].x1 - l.x1) < 1.5 && Math.abs(ls[i + 2].s - l.s) < 0.5 && ls[i + 2].y - n.y < 2.6 * l.s && Math.abs(ls[i + 2].x0 - n.x0) < 1.5 && l.x0 > n.x0)) || !!(q && q.bk && Math.abs(q.x0 - l.x0) < 1.5 && l.x1 < q.x1 && Math.abs(q.s - l.s) < 0.5 && l.y - q.y < 2.6 * l.s);
    });
    if (!cell) ls.forEach(function (l) {
      if (!l.bk || l.segs.length < 2 || l.segs.some(function (g, j) { return j && g.x0 - l.segs[j - 1].x1 > 3.2 * l.s; }) || l.t.split(' ').filter(function (w) { return /[a-z\u0900-\u097f]{2}/i.test(w); }).length < 0.6 * l.t.split(' ').length) return;
      var g = l.segs[0]; l.segs.slice(1).forEach(function (o) { var z = g.sp[g.sp.length - 1]; if (!/\s$/.test(z.t)) z.t += ' '; g.sp = g.sp.concat(o.sp); g.x1 = o.x1; g.t += ' ' + o.t; }); l.segs = [g];
    });
    ls.forEach(function (l, i) {
      var q = ls[i - 1], a = l.bk ? '' : al(l, i), br = !p;
      if (p) {
        var dy = l.y - q.y, room = p.R - q.x1, same = Math.abs(l.s - q.s) <= 0.08 * q.s;
        var full = (p.a ? (p.R - L) * 0.97 - (q.x1 - q.x0) : room) < first(l) + 0.34 * l.s, tight = dy <= Math.max(lp * 1.22, (p.dy || 0) * 1.12) * l.s + 0.6;
        // a part set with wider line spacing than the rest: its lines still belong together
        if (!tight && !cell && same && !l.mark && !l.toc && !q.toc && dy < 2.75 * l.s && l.segs.length < 2 && q.segs.length < 2 && p.a === a) {
          var nx = ls[i + 1], evn = p.dy ? Math.abs(p.dy * l.s - dy) < 0.15 * l.s : !!(nx && Math.abs(nx.y - l.y - dy) < 0.15 * l.s && Math.abs(nx.s - l.s) < 0.5), low = /^[a-z]/.test(l.t), dot = /[.;:!?]$/.test(q.t), at = Math.abs(l.x0 - (p.ls.length > 1 ? p.cx : p.mark ? p.mk || p.x0 : L)) < (p.ls.length > 1 ? 0.9 : 5) * l.s;
          if (at && (low && !dot && (evn || full) || full && evn && (!dot || p.ls.length > 1 && !/\.$/.test(q.t)))) tight = true;
        }
        var on = tight && same && !l.mark && /^[a-z]/.test(l.t) && !/[.;:!?]$/.test(q.t) && (p.a === a || p.a === '' && a === '') && (p.a === '' ? p.ls.length === 1 || Math.abs(l.x0 - p.cx) < 0.9 * l.s : cell); if (on) full = true;
        var far = !cell && !l.bk && p.x0 > L + 0.55 * (R - L); if (far) full = false;
        // "181.    Any official ... must at once" goes on in the next line, though its number stands apart
        var lead = !cell && p.ls.length === 1 && q.segs.length === 2 && l.segs.length === 1 && !l.mark && full && tight && q.segs[1].x1 - q.segs[1].x0 > 0.42 * (R - L) && l.x0 > p.x0 - 3 && l.x0 < q.segs[1].x0 + (/^[a-z]/.test(l.t) ? 4 * l.s : 3) && !/[.:;!?]$/.test(q.t);
        if (l.toc || q.toc || !same || !tight || l.segs.length > 1 || q.segs.length > 1 && !lead) br = true;
        else if (lead) br = false;
        else if (p.a !== a && !(p.a === '' && p.ls.length && full && a === 'right' && !l.mark)) { br = !(full && p.a === 'center' && a === '' && !l.mark) && !(full && p.a === '' && a === 'center' && !l.mark && (Math.abs(l.x0 - p.cx) < 3 || p.mark && p.ls.length === 1 && (Math.abs(l.x0 - (p.mk || 0)) < 8 || Math.abs(l.x0 - p.x0) < 3))); }
        else if (l.bold !== q.bold && !full) br = true;
        else if (l.mark && (!full || l.x0 <= p.x0 + 3 && (p.mark || /[.;:]$/.test(q.t)))) br = true;
        else if (!full && p.a !== 'center') br = true;
        else if (!full || p.a === 'right') br = true;
        else if (p.a === '') { if (p.ls.length === 1) br = l.x0 > p.x0 + 9 * l.s || l.x0 < p.x0 - 9 * l.s || (!p.mark && l.x0 > p.x0 + 1.2 * l.s && !l.bold && !cell && l.x0 - L > 1.2 * l.s && false); else br = Math.abs(l.x0 - p.cx) > 0.9 * l.s; }
      }
      if (br) { p = { k: 'p', a: a, x0: l.x0, cx: l.x0, ls: [l], mark: l.mark, mk: l.mk, R: local(ls, i, R, D, cell, cell ? Math.max(2, Math.min(7, lpad == null ? 3 : lpad - 0.5)) : 0), y: l.y, top: l.y - l.s, pre: q ? (l.y - q.y) / l.s - lp : 0, toc: l.toc }; out.push(p); }
      else { if (p.ls.length === 1) { p.cx = l.x0; p.dy = (l.y - q.y) / l.s; } p.ls.push(l); }
    });
    out.forEach(function (p, i) { if (!p.mark || p.ls.length > 1) return; for (var d = 1; d < 9; d++) { var n = [out[i - d], out[i + d]].filter(function (o) { return o && o.mark && o.ls.length > 1 && Math.abs(o.x0 - p.x0) < 3 && o.cx > o.x0 + 2; })[0]; if (n) { p.hx = n.cx; return; } } });
    out.forEach(function (p) {
      p.L = L; p.RR = R; p.sp = []; p.ls.forEach(function (l, i) { l.segs.forEach(function (g, j) { var c = g.sp.map(function (s) { return s; }); if (p.sp.length) { var z = p.sp[p.sp.length - 1]; if (!j && /[a-z]-$/.test(z.t.trim()) && /^[a-z]/.test(c[0].t) && p.ls.length > 1) z.t = z.t.trim(); else if (!/\s$/.test(z.t)) z.t += ' '; if (j) c[0].gap = g.x0 - l.segs[j - 1].x1; } p.sp = p.sp.concat(c); }); });
      p.s = +major(p.sp, function (s) { return s.sup ? null : r1(s.s); }) || p.ls[0].s; p.end = p.ls[p.ls.length - 1]; p.t = p.ls.map(function (l) { return l.t; }).join(' ').replace(/\s+/g, ' ');
      var fullL = p.ls.slice(0, -1).filter(function (l) { return Math.abs(l.x1 - p.R) < 2; }).length;
      if (!cell && !p.a && !p.mark && !p.toc && p.ls.length > 1 && (p.s > 1.12 * D.s || p.ls.every(function (l) { return l.bold; })) && p.ls.every(function (l) { var m = (l.x0 + l.x1) / 2; return Math.abs(m - C) < 6 || Math.abs(m - (D.M || C)) < 4; }) && p.ls.some(function (l) { return l.x0 - L > 14; })) p.a = 'center';
      if (!cell && !p.a && !p.mark && !p.toc && p.ls.length > 1 && p.ls.length < 6 && (p.s > 1.12 * D.s || p.ls.every(function (l) { return l.bold; })) && (function () { var M = p.ls.map(function (l) { return (l.x0 + l.x1) / 2; }), X = p.ls.map(function (l) { return l.x0; }); return Math.max.apply(null, M) - Math.min.apply(null, M) < 3 && Math.max.apply(null, X) - Math.min.apply(null, X) > 9 && Math.abs(M[0] - C) < 0.12 * (R - L); })()) p.a = 'center';
      p.just = p.a === '' && p.ls.length > 2 && fullL >= (p.ls.length - 1) * 0.8 && p.ls.length > 2; p.rag = p.a === '' && p.ls.length > 2 && !p.just;
    });
    return out;
  }
  // the right edge these lines keep to: the page's own, or a narrower one that several lines share
  function local(ls, i, R, D, cell, rp) {
    if (cell) return R - rp; var x = ls[i].x1, n = 1, hits = 0, v = [x];
    if (ls[i].bk && ls[i + 1] && ls[i + 1].bk && Math.abs(ls[i + 1].x1 - x) < 1.5 && x < R - 12) return x;
    for (var k = i + 1; k < ls.length && k < i + 12; k++) { if (Math.abs(ls[k].s - ls[i].s) > 0.5 || ls[k].y - ls[k - 1].y > 2.2 * ls[i].s || ls[k].mark) break; v.push(ls[k].x1); n++; }
    var m = Math.max.apply(null, v); hits = v.filter(function (a) { return m - a < 1.5; }).length;
    return n >= 4 && hits >= 3 && m < R - 12 ? m : Math.max(R, 0);
  }

  function para(p, D, o) {
    o = o || {}; var W0 = Math.max(60, p.RR - p.L), base = { s: p.s, c: major(p.sp, function (s) { return s.c; }) || D.c, b: false, i: false, fam: D.fam }, st = [], bs = o.s || D.s;
    var allb = p.sp.every(function (s) { return s.b || !/[\wऀ-ॿ]/.test(s.t); }), fam = major(p.sp, function (s) { var f = family(s.f); return f === '-' ? null : f; }) || D.fam;
    var r = p.s / bs;
    if (Math.abs(r - 1) > 0.045) { if (r > 1.45 && !o.cell) { var vw = p.s / (D.R - D.L) * 120; st.push('font-size:clamp(' + r2(Math.min(r, 1.35)) + 'em,' + r1(vw) + 'vw,' + r2(r) + 'em)'); } else st.push('font-size:' + r2(r) + 'em'); }
    if (base.c !== (o.c || D.c) && !(inky(base.c) && inky(o.c || D.c))) st.push('color:' + base.c);
    if (fam !== D.fam && !/nirmala/i.test(fam + D.fam)) { st.push('font-family:' + fam.replace(/"/g, "'")); } base.fam = fam;
    var em = function (v) { return r2(v / p.s) + 'em'; }, html, al = p.a || ((p.just || (!p.rag && D.just)) && (o.cell || p.s < 1.12 * D.s || p.ls.length > 3) && (o.cell || p.x0 - p.L < 0.55 * W0) ? 'justify' : 'left');
    if (p.toc) {
      var m = /^(.*?)[\s.…]*?(?:\.{4,}|(?:\s\.){4,}|…{2,})[\s.…]*(\d{1,4}(?:\s?[-\u2013]\s?\d{1,4})?|[ivxlc]{1,6})?$/i.exec(p.t), a = m ? m[1].trim() : p.t, b = (m && m[2]) || '', ind = Math.max(0, p.x0 - p.L);
      html = '<span>' + (allb ? '<b>' + esc(a) + '</b>' : esc(a)) + '</span><span style="flex:1 1 1em;min-width:1em;border-bottom:1px dotted currentColor;margin:0 .3em .3em;opacity:.6"></span><span>' + esc(b) + '</span>';
      return '<p' + (p.id ? ' id="' + p.id + '"' : '') + ' data-rl-ua="left" style="display:flex;align-items:flex-end;margin:0 0 .35em' + (ind > 4 ? ' ' + em(Math.min(ind, 60)) : ' 0') + (st.length ? ';' + st.join(';') : '') + '">' + html + '</p>';
    }
    var gaps = p.ls.length === 1 && p.ls[0].segs.length > 1 ? p.ls[0].segs : null;
    if (gaps && !o.cell && Math.abs(p.ls[0].x1 - p.RR) < 14 && gaps[gaps.length - 1].x0 - gaps[gaps.length - 2].x1 > 3 * p.s) {
      // one thing at the left and one at the right of the same line (number and date)
      html = gaps.map(function (g) { return '<span>' + spans(g.sp, D, base) + '</span>'; }).join('');
      return '<p' + (p.id ? ' id="' + p.id + '"' : '') + ' data-rl-ua="left" style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:0 1.5em;margin:' + r2(pre(p, o)) + 'em 0 .3em' + (st.length ? ';' + st.join(';') : '') + '">' + html + '</p>';
    }
    if (gaps) html = gaps.map(function (g, i) { var h = spans(g.sp, D, base); return i ? ' <span style="display:inline-block;width:' + em(Math.min(g.x0 - gaps[i - 1].x1, 12 * p.s)) + '"></span>' + h : h; }).join('');
    else html = spans(p.sp, D, base);
    var ml = 0, ti = 0, x0 = p.x0 - p.L, x2 = p.cx - p.L;
    if (!p.a) {
      if (p.mark) { var h2 = p.ls.length > 1 && p.cx > p.x0 + 2 ? p.cx : p.ls.length > 1 ? p.x0 : p.hx ? p.hx : p.mk && p.mk - p.x0 < 5 * p.s ? p.mk : p.x0; ml = Math.max(0, h2 - p.L); ti = p.x0 - p.L - ml; }
      else if (p.ls.length > 1) { ml = Math.max(0, x2); ti = x0 - ml; } else if (x0 > 3) ml = x0;
      if (ml + ti < -2) { if (p.mark) ml = -ti; else ti = -ml; }   // nothing stands out to the left of the page
      if (Math.abs(ti) < 2) ti = 0; if (ml < 2.5) { ml = 0; }
    }
    // what stands out at the right of the column keeps to its right edge
    if (!p.a && !o.cell && !p.mark && ml > 0.45 * W0 && Math.max.apply(null, p.ls.map(function (l) { return l.x1; })) > p.RR + 4) { al = 'right'; ml = 0; ti = 0; }
    var mls = !ml ? '0' : ml > 7 * p.s && !o.cell ? r1(ml / W0 * 100) + '%' : em(ml);
    st.unshift('margin:' + (pre(p, o) ? r2(pre(p, o)) + 'em' : '0') + ' ' + (!o.cell && p.a === '' && p.ls.length > 1 && p.RR - p.R > 12 ? r1((p.RR - p.R) / W0 * 100) + '%' : '0') + ' ' + (o.cell ? '0' : '.35em') + ' ' + mls); if (ti) st.push('text-indent:' + em(ti)); st.push('text-align:' + al);
    // the sign and its text keep the distance they have on the page
    if (p.mark && ti < -2) {
      var mm = /^((?:<[^>]+>)*)([^\s<]+)((?:<\/[^>]+>)*)\s+/.exec(html), wd = Math.max(0, (p.mk && p.mk < p.x0 + 5 * p.s ? p.mk : p.x0 - ti) - p.x0);
      if (mm && isMark(mm[2].replace(/&[a-z]+;/g, '-'))) { var open = mm[1] && !mm[3] ? mm[1] : '', shut = open ? (open.match(/<(\w+)/g) || []).reverse().map(function (t) { return '</' + t.slice(1) + '>'; }).join('') : mm[3]; html = '<span style="display:inline-block;min-width:' + em(wd) + ';text-indent:0">' + mm[1] + mm[2] + shut + '</span>' + open + html.slice(mm[0].length); }
    }
    return '<p' + (p.id ? ' id="' + p.id + '"' : '') + ' data-rl-ua="' + al + '" style="' + st.join(';') + '">' + html + '</p>';
  }
  function pre(p, o) { if (o.first || o.cell && p.pre < 0.4) return 0; return Math.max(0, Math.min(1.3, p.pre * (o.cell ? 0.6 : 0.75) - (o.cell ? 0 : 0.35))); }

  /* ---- ruled tables ---- */
  function joinSegs(a, pos, lo, hi) { // pieces of one ruling line become one
    a.sort(function (p, q) { return p[pos] - q[pos] || p[lo] - q[lo]; }); var out = [];
    a.forEach(function (s) { for (var k = out.length - 1; k >= 0 && s[pos] - out[k][pos] < 1.6; k--) { var o = out[k]; if (s[lo] <= o[hi] + 3.5 && s[hi] >= o[lo] - 3.5) { o[lo] = Math.min(o[lo], s[lo]); o[hi] = Math.max(o[hi], s[hi]); o.w = Math.max(o.w, s.w); if (!s.dot) o.dot = 0; o.cs[s.c] = (o.cs[s.c] || 0) + s[hi] - s[lo]; return; } } var n = {}; for (var k2 in s) n[k2] = s[k2]; n.cs = {}; n.cs[s.c] = s[hi] - s[lo]; out.push(n); });
    return out;
  }
  function grids(P) {
    var H = joinSegs(P.H_, 'y', 'x0', 'x1'), V = joinSegs(P.V_, 'x', 'y0', 'y1'), N = H.map(function (h) { return { h: h }; }).concat(V.map(function (v) { return { v: v }; })), id = N.map(function (_, i) { return i; });
    var find = function (i) { while (id[i] !== i) i = id[i] = id[id[i]]; return i; }, t = 3.2;
    N.forEach(function (a, i) { if (!a.h) return; N.forEach(function (b, j) { if (!b.v) return; if (b.v.x >= a.h.x0 - t && b.v.x <= a.h.x1 + t && a.h.y >= b.v.y0 - t && a.h.y <= b.v.y1 + t) id[find(i)] = find(j); }); });
    var G = {}; N.forEach(function (a, i) { var r = find(i); (G[r] = G[r] || { h: [], v: [] })[a.h ? 'h' : 'v'].push(a.h || a.v); });
    var out = [], loose = { h: [], v: [] };
    Object.keys(G).forEach(function (k) {
      var g = G[k], uni = function (a, tol) { a.sort(function (x, y) { return x - y; }); var o = []; a.forEach(function (x) { var l = o[o.length - 1]; if (l && x - l.m <= tol) { l.s += x; l.n++; l.m = x; } else o.push({ s: x, n: 1, m: x }); }); return o.map(function (c) { return c.s / c.n; }); };
      if (g.v.length < 2 || g.h.length < 2) { loose.h = loose.h.concat(g.h); loose.v = loose.v.concat(g.v); return; }
      var ends = []; g.h.forEach(function (h) { ends.push(h.x0, h.x1); });
      var xs = uni(g.v.map(function (v) { return v.x; }), 4), ys = uni(g.h.map(function (h) { return h.y; }), 4), mn = Math.min.apply(null, ends), mx = Math.max.apply(null, ends);
      if (mn < xs[0] - 12 && g.h.filter(function (h) { return h.x0 < xs[0] - 12; }).length > 1) xs.unshift(mn); if (mx > xs[xs.length - 1] + 12 && g.h.filter(function (h) { return h.x1 > xs[xs.length - 1] + 12; }).length > 1) xs.push(mx);
      var vy = []; g.v.forEach(function (v) { vy.push(v.y0, v.y1); }); var vmn = Math.min.apply(null, vy), vmx = Math.max.apply(null, vy); if (vmn < ys[0] - 9) ys.unshift(vmn); if (vmx > ys[ys.length - 1] + 9) ys.push(vmx);
      var nc = xs.length - 1, nr = ys.length - 1; if (nc < 1 || nr < 1) { loose.h = loose.h.concat(g.h); loose.v = loose.v.concat(g.v); return; }
      var hasV = function (c, r) { var a = ys[r], b = ys[r + 1], cov = 0; g.v.forEach(function (v) { if (Math.abs(v.x - xs[c]) < 4) cov += Math.max(0, Math.min(v.y1, b) - Math.max(v.y0, a)); }); return cov > 0.55 * (b - a); };
      var hasH = function (r, c) { var a = xs[c], b = xs[c + 1], cov = 0; g.h.forEach(function (h) { if (Math.abs(h.y - ys[r]) < 4) cov += Math.max(0, Math.min(h.x1, b) - Math.max(h.x0, a)); }); return cov > 0.55 * (b - a); };
      var own = [], cells = []; for (var r = 0; r < nr; r++) own.push([]);
      for (r = 0; r < nr; r++) for (var c = 0; c < nc; c++) {
        if (own[r][c]) continue; var cs = 1, rs = 1;
        while (c + cs < nc && !own[r][c + cs] && !hasV(c + cs, r)) cs++;
        for (;;) { if (r + rs >= nr) break; var okk = true; for (var q = c; q < c + cs; q++) if (own[r + rs][q] || hasH(r + rs, q)) okk = false; for (q = c + 1; q < c + cs; q++) if (hasV(q, r + rs)) okk = false; if (!okk) break; rs++; }
        var ce = { r: r, c: c, cs: cs, rs: rs, x0: xs[c], x1: xs[c + cs], y0: ys[r], y1: ys[r + rs], runs: [], imgs: [] }; cells.push(ce); for (var a2 = r; a2 < r + rs; a2++) for (q = c; q < c + cs; q++) own[a2][q] = ce;
      }
      var col = {}; g.h.concat(g.v).forEach(function (s) { Object.keys(s.cs).forEach(function (k) { col[k] = (col[k] || 0) + s.cs[k]; }); });
      out.push({ x0: xs[0], x1: xs[nc], y0: ys[0], y1: ys[nr], xs: xs, ys: ys, nc: nc, nr: nr, cells: cells, own: own, c: (function (ks) { var all = ks.reduce(function (a, k) { return a + col[k]; }, 0), dk = ks.filter(function (k) { return col[k] > 0.2 * all; }).sort(function (a, b) { return Math.max.apply(null, rgb(a)) - Math.max.apply(null, rgb(b)); }); return dk[0] || ks[0]; })(Object.keys(col).sort(function (a, b) { return col[b] - col[a]; })), bw: g.h.concat(g.v).map(function (s) { return s.w; }).sort(function (a, b) { return a - b; })[Math.floor((g.h.length + g.v.length) / 2)], segs: g });
    });
    // a table drawn inside a cell of another stays with the outer one
    out.sort(function (a, b) { return (b.x1 - b.x0) * (b.y1 - b.y0) - (a.x1 - a.x0) * (a.y1 - a.y0); });
    return { g: out, loose: loose };
  }
  var inside = function (x, y, b, t) { t = t || 0; return x >= b.x0 - t && x <= b.x1 + t && y >= b.y0 - t && y <= b.y1 + t; };

  /* ---- columns without ruling lines ---- */
  function columns(ls, L, R) {
    var out = [], i = 0;
    var gapsOf = function (l) { var g = [], k; for (k = 1; k < l.segs.length; k++) g.push([l.segs[k - 1].x1, l.segs[k].x0]); return g; };
    while (i < ls.length) {
      if (ls[i].segs.length < 2 || ls[i].toc) { i++; continue; }
      var g = gapsOf(ls[i]), j = i + 1, last = i, multi = 1, n0 = g.length;
      while (j < ls.length) {
        var l = ls[j], q = ls[j - 1]; if (l.toc || l.y - q.y > 2.7 * Math.max(l.s, q.s)) break;
        var ng = []; g.forEach(function (a) { var p = [a]; l.segs.forEach(function (s) { var z = []; p.forEach(function (b) { if (s.x1 <= b[0] || s.x0 >= b[1]) z.push(b); else { if (s.x0 - b[0] >= 5) z.push([b[0], s.x0]); if (b[1] - s.x1 >= 5) z.push([s.x1, b[1]]); } }); p = z; }); p.sort(function (b, c) { return (c[1] - c[0]) - (b[1] - b[0]); }); if (p[0]) ng.push(p[0]); });
        if (!ng.length || (ng.length < g.length && (l.segs.length < 2 || multi > 2))) break;
        if (l.segs.length < 2 && l.x0 < L + 4 && l.x1 > L + 0.6 * (R - L)) break;
        g = ng; if (l.segs.length >= 2) { multi++; last = j; } else if (j - last > 3) break; j++;
      }
      var e = last; while (e + 1 < ls.length && ls[e + 1].segs.length === 1 && ls[e + 1].x0 >= g[0][1] - 4 && ls[e + 1].y - ls[e].y < 1.6 * ls[e].s && !g.some(function (b) { return ls[e + 1].x0 < b[0] && ls[e + 1].x1 > b[1]; })) e++;
      var block = ls.slice(i, e + 1);
      if (multi >= 3 || (multi === 2 && g.length >= 1 && block.length <= 4 && Math.abs(ls[i].segs[0].x0 - ls[last].segs[0].x0) < 25)) { out.push({ from: i, to: e, g: g, multi: multi }); i = e + 1; } else i = Math.max(i + 1, last + 1);
    }
    return out;
  }
  function columnBlock(ls, t, L, R, D) {
    var g = t.g, nc = g.length + 1, cut = g.map(function (b) { return (b[0] + b[1]) / 2; }), colOf = function (s) { var m = (s.x0 + s.x1) / 2, c = 0; while (c < cut.length && m > cut[c]) c++; return c; };
    var P = ls.slice(t.from, t.to + 1), gaps = []; P.forEach(function (l, i) { if (i) gaps.push(l.y - P[i - 1].y); }); var mn = Math.min.apply(null, gaps.length ? gaps : [12]);
    var rows = [], cur = null;
    P.forEach(function (l, i) {
      var c = []; for (var k = 0; k < nc; k++) c.push([]); l.segs.forEach(function (s) { c[colOf(s)].push(s); });
      var fill = c.filter(function (a) { return a.length; }).length, dy = i ? l.y - P[i - 1].y : 99;
      if (!cur || (c[0].length && (fill >= 2 || dy > 1.35 * mn)) || dy > 1.7 * mn) { cur = c.map(function () { return []; }); rows.push(cur); }
      c.forEach(function (a, k2) { if (a.length) { var ln = { y: l.y, s: l.s, segs: a }; set(ln); cur[k2].push(ln); } });
    });
    var ed = [Math.min(L, P.reduce(function (a, l) { return Math.min(a, l.x0); }, 1e9))].concat(g.map(function (b) { return b[1]; }));   // where each column begins
    var rt = g.map(function (b) { return b[0]; }).concat([Math.max.apply(null, P.map(function (l) { return l.x1; }))]);
    return { k: 'c', rows: rows, nc: nc, ed: ed, rt: rt, y: P[0].y, top: P[0].y - P[0].s, L: L, RR: R, prose: nc === 2 && P.length >= 14 && t.multi >= 0.7 * P.length && P.filter(function (l) { return l.segs.length === 2 && l.segs[0].x1 - l.segs[0].x0 > 0.3 * (R - L) && l.segs[1].x1 - l.segs[1].x0 > 0.3 * (R - L); }).length > 0.6 * P.length, P: P, cut: cut };
  }

  // a table made of coloured cells, without lines: the edges of its colours are its lines
  function tiles(P, tabs) {
    var F = P.fills.filter(function (f) { var w = f.x1 - f.x0, h = f.y1 - f.y0; return Math.min.apply(null, rgb(f.c)) < 253 && w > 24 && h > 7 && h < 0.5 * P.H && !tabs.some(function (g) { return inside((f.x0 + f.x1) / 2, (f.y0 + f.y1) / 2, g, 2); }); }); if (F.length < 4 || F.length > 900) return [];
    F = F.filter(function (f, i) { return !F.some(function (q, j) { return i !== j && f.x0 >= q.x0 - 0.6 && f.x1 <= q.x1 + 0.6 && f.y0 >= q.y0 - 0.6 && f.y1 <= q.y1 + 0.6 && (j < i || (q.x1 - q.x0) * (q.y1 - q.y0) > (f.x1 - f.x0) * (f.y1 - f.y0) + 1); }); });
    var id = F.map(function (_, i) { return i; }), find = function (i) { while (id[i] !== i) i = id[i]; return i; }, lap = function (a, b, c, d) { return Math.min(b, d) - Math.max(a, c); };
    F.forEach(function (a, i) { F.forEach(function (b, j) { if (j <= i) return; var gx = -lap(a.x0, a.x1, b.x0, b.x1), gy = -lap(a.y0, a.y1, b.y0, b.y1); if (gx < 2.5 && gx > -2 && gy < -6 && Math.abs(a.y0 - b.y0) < 2.5 || gy < 2.5 && gy > -2 && gx < -20 && (Math.abs(a.x0 - b.x0) < 2.5 || Math.abs(a.x1 - b.x1) < 2.5)) id[find(i)] = find(j); }); });
    var C = {}; F.forEach(function (f, i) { var k = find(i); (C[k] = C[k] || []).push(f); });
    var H = [], V = []; Object.keys(C).forEach(function (k) {
      var L = C[k], u = function (v) { v.sort(function (a, b) { return a - b; }); return v.filter(function (x, i) { return !i || x - v[i - 1] > 4; }).length; }; if (L.length < 4 || u(L.map(function (f) { return f.x0; })) < 2 || u(L.map(function (f) { return f.y0; })) < 2) return;
      var xs = []; L.forEach(function (f) { if (!xs.some(function (x) { return Math.abs(x - f.x0) < 4; })) xs.push(f.x0); });
      L.forEach(function (f) { var c = '#d9e0ea'; H.push({ y: f.y0, x0: f.x0, x1: f.x1, w: 0.5, c: c }, { y: f.y1, x0: f.x0, x1: f.x1, w: 0.5, c: c }); V.push({ x: f.x0, y0: f.y0, y1: f.y1, w: 0.5, c: c }, { x: f.x1, y0: f.y0, y1: f.y1, w: 0.5, c: c });
        // two cells of one colour
        var R = P.runs.filter(function (r) { return inside((r.x0 + r.x1) / 2, r.y - 0.3 * r.s, f); }); xs.forEach(function (x) { if (x > f.x0 + 10 && x < f.x1 - 10 && R.some(function (r) { return r.x1 <= x + 1; }) && R.some(function (r) { return r.x0 >= x - 1; }) && !R.some(function (r) { return r.x0 < x - 1 && r.x1 > x + 1; })) V.push({ x: x, y0: f.y0, y1: f.y1, w: 0.5, c: c }); });
      });
    });
    if (!H.length) return []; return grids({ H_: H, V_: V }).g.filter(function (g) { return g.cells.length > 3 && P.runs.some(function (r) { return inside((r.x0 + r.x1) / 2, r.y - 0.3 * r.s, g); }); });
  }

  /* ---- one page ---- */
  function page(P, D) {
    if (P.col) { var D2 = {}; for (var dk in D) D2[dk] = D[dk]; D2.L = P.col[0]; D2.R = P.col[1]; D2.C = (D2.L + D2.R) / 2; D2.M = 0; D = D2; }
    var G = grids(P), L = D.L, R = D.R, blocks = [], used = [];
    // single boxes are notes; grids of cells are tables
    var tabs = [], boxes = [];
    G.g.forEach(function (g) {
      var host = tabs.filter(function (t) { return t.x0 <= g.x0 + 2 && t.x1 >= g.x1 - 2 && t.y0 <= g.y0 + 2 && t.y1 >= g.y1 - 2; })[0]; if (host) return;
      var txt = P.runs.filter(function (r) { return inside((r.x0 + r.x1) / 2, r.y - 0.3 * r.s, g, 1); }).length, pic = P.imgs.filter(function (m) { return inside((m.x0 + m.x1) / 2, (m.y0 + m.y1) / 2, g); }).length;
      if (!txt && !pic) return; if (!txt && g.cells.length === 1) { P.imgs.forEach(function (m) { if (inside((m.x0 + m.x1) / 2, (m.y0 + m.y1) / 2, g)) m.bd = g.c; }); return; }
      if (g.cells.length === 1) boxes.push({ x0: g.x0, x1: g.x1, y0: g.y0, y1: g.y1, bc: g.c, bw: g.bw }); else tabs.push(g);
    });
    tiles(P, tabs).forEach(function (g) { if (!tabs.some(function (t) { return Math.min(t.x1, g.x1) - Math.max(t.x0, g.x0) > 4 && Math.min(t.y1, g.y1) - Math.max(t.y0, g.y0) > 4; })) tabs.push(g); });
    var rest = P.runs.slice(), imgs = P.imgs.slice();
    tabs.forEach(function (g) {
      rest = rest.filter(function (r) { var mx = (r.x0 + r.x1) / 2, my = r.y - 0.3 * r.s; if (!inside(mx, my, g, 1)) return true; cut(r, g).forEach(function (q) { var m = (q.x0 + q.x1) / 2, ce = g.cells.filter(function (c) { return inside(m, my, c, 0.5); })[0]; if (ce) ce.runs.push(q); }); return false; });
      imgs = imgs.filter(function (m) { var ce = g.cells.filter(function (c) { return inside((m.x0 + m.x1) / 2, (m.y0 + m.y1) / 2, c); })[0]; if (!ce) return true; ce.imgs.push(m); return false; });
      g.cells.forEach(function (c) { var a = (c.x1 - c.x0) * (c.y1 - c.y0); P.fills.forEach(function (f) { var o = Math.max(0, Math.min(f.x1, c.x1) - Math.max(f.x0, c.x0)) * Math.max(0, Math.min(f.y1, c.y1) - Math.max(f.y0, c.y0)); if (o > 0.55 * a) c.bg = pale(f.c) ? '' : f.c; }); });
      if (P.col) g.cw = R - L; blocks.push({ k: 't', g: g, y: g.y0, top: g.y0, bot: g.y1 });
    });
    // shaded notes: strips of one colour, one under another, are one box
    var F = P.fills.filter(function (f) { return !pale(f.c) && f.x1 - f.x0 > 20 && f.y1 - f.y0 > 5 && !tabs.some(function (g) { return inside((f.x0 + f.x1) / 2, (f.y0 + f.y1) / 2, g, 2); }); }).sort(function (a, b) { return a.y0 - b.y0; }), B = [];
    F.forEach(function (f) { var o = B.filter(function (b) { return b.c === f.c && Math.abs(b.x0 - f.x0) < 4 && Math.abs(b.x1 - f.x1) < 4 && f.y0 - b.y1 < 3; })[0]; if (o) { o.y1 = Math.max(o.y1, f.y1); o.y0 = Math.min(o.y0, f.y0); } else B.push({ x0: f.x0, x1: f.x1, y0: f.y0, y1: f.y1, c: f.c }); });
    B.forEach(function (b) {
      var rr = rest.filter(function (r) { return inside((r.x0 + r.x1) / 2, r.y - 0.3 * r.s, b); }); if (!rr.length) return;
      if (b.x1 - b.x0 > 0.55 * (R - L) || b.y1 - b.y0 > 30) { var o = boxes.filter(function (q) { return Math.abs(q.y0 - b.y0) < 6 && Math.abs(q.y1 - b.y1) < 6; })[0]; if (o) o.c = b.c; else boxes.push(b); }
      else rr.forEach(function (r) { r.hl = b.c; });
    });
    boxes.forEach(function (b) {
      var mine = rest.filter(function (r) { return inside((r.x0 + r.x1) / 2, r.y - 0.3 * r.s, b, 1); }); if (!mine.length) return;
      rest = rest.filter(function (r) { return mine.indexOf(r) < 0; });
      var bi = imgs.filter(function (m) { return inside((m.x0 + m.x1) / 2, (m.y0 + m.y1) / 2, b); }); imgs = imgs.filter(function (m) { return bi.indexOf(m) < 0; });
      G.loose.v.forEach(function (v) { if (v.y0 < b.y1 && v.y1 > b.y0 && v.x < b.x0 + 4 && v.x > b.x0 - 8 && v.y1 - v.y0 > 0.5 * (b.y1 - b.y0)) { b.bar = v.c; b.barw = v.w; } });
      var ls = lines(mine, P.links), x0 = Math.min.apply(null, ls.map(function (l) { return l.x0; })), x1 = Math.max(b.x1 - Math.max(3, Math.min(12, x0 - b.x0)), Math.max.apply(null, ls.map(function (l) { return l.x1; })));
      blocks.push({ k: 'b', b: b, ps: flowAll(ls, Math.min(x0, b.x0 + 8), x1, D, bi), y: b.y0, top: b.y0, bot: b.y1 });
    });
    // what is left of the lines: underlines, and rules across the page
    var ls = lines(rest, P.links), hr = [];
    G.loose.h.forEach(function (h) {
      var hit = false, span = h.x1 - h.x0;
      rest.forEach(function (r) { var d = h.y - r.y, o = Math.min(h.x1, r.x1) - Math.max(h.x0, r.x0); if (d > -0.5 && d < 0.32 * r.s && o > 0 && h.w < 2.2) { hit = true; if (o > 0.6 * (r.x1 - r.x0)) r.u = 1; else if (span > 3) under(r, h); } });
      tabs.forEach(function (g) { g.cells.forEach(function (c) { c.runs.forEach(function (r) { var d = h.y - r.y, o = Math.min(h.x1, r.x1) - Math.max(h.x0, r.x0); if (d > -0.5 && d < 0.32 * r.s && o > 0.6 * (r.x1 - r.x0)) { r.u = 1; hit = true; } }); }); });
      imgs.forEach(function (m) { if (Math.min(h.x1, m.x1) - Math.max(h.x0, m.x0) > 0.7 * (m.x1 - m.x0) && span < 1.15 * (m.x1 - m.x0) && Math.min(Math.abs(h.y - m.y0), Math.abs(h.y - m.y1)) < 5) { hit = true; m.bd = h.c; } });
      if (!hit && span > 40 && !h.dot && !tabs.some(function (g) { return inside((h.x0 + h.x1) / 2, h.y, g, 3); }) && !boxes.some(function (b) { return inside((h.x0 + h.x1) / 2, h.y, b, 3); })) hr.push(h);
    });
    if (G.loose.h.length) ls = lines(split(rest), P.links);
    hr.filter(function (h, i) { return !hr.some(function (o, j) { return j < i && Math.abs(o.y - h.y) < 4 && Math.abs(o.x0 - h.x0) < 12; }); }).forEach(function (h) { blocks.push({ k: 'h', h: h, y: h.y, top: h.y, bot: h.y }); });
    // pictures: side by side ones make one row, each with the words printed under it
    var rowsI = []; imgs.sort(function (a, b) { return a.y0 - b.y0 || a.x0 - b.x0; }).forEach(function (m) { var o = rowsI.filter(function (w) { return Math.min(w.y1, m.y1) - Math.max(w.y0, m.y0) > 0.5 * Math.min(w.y1 - w.y0, m.y1 - m.y0) && w.m.every(function (q) { return q.x1 <= m.x0 + 3 || q.x0 >= m.x1 - 3; }); })[0]; if (o) { o.m.push(m); o.y0 = Math.min(o.y0, m.y0); o.y1 = Math.max(o.y1, m.y1); } else rowsI.push({ m: [m], y0: m.y0, y1: m.y1 }); });
    rowsI.forEach(function (w) {
      w.m.sort(function (a, b) { return a.x0 - b.x0; }); var b = { k: 'i', w: w, y: w.y0, top: w.y0, bot: w.y1, cap: w.m.map(function () { return []; }) };
      // words beside a picture that cross its height: the picture goes above them
      if (w.m.length > 1) {
        var cutx = w.m.slice(1).map(function (m, i) { return (w.m[i].x1 + m.x0) / 2; }), y = w.y1, c0 = null;
        for (var i = 0; i < ls.length; i++) {
          var l = ls[i]; if (l.y < w.y0 || l.taken) continue; if (l.y < w.y1 - 2) continue;
          if (l.y - y > (c0 ? 1.7 : 2.9) * l.s || (c0 && Math.abs(l.s - c0) > 0.5)) break;
          var g = l.segs.map(function (s) { var k = 0, m = (s.x0 + s.x1) / 2; while (k < cutx.length && m > cutx[k]) k++; return k; });
          if (l.segs.some(function (s, k) { var a = g[k] ? cutx[g[k] - 1] : -1e9, z = g[k] < cutx.length ? cutx[g[k]] : 1e9; return s.x0 < a - 6 || s.x1 > z + 6 || (!c0 && Math.abs((s.x0 + s.x1) / 2 - (w.m[g[k]].x0 + w.m[g[k]].x1) / 2) > 25); })) break;
          l.segs.forEach(function (s, k) { b.cap[g[k]].push(s); }); l.taken = 1; y = l.y; c0 = l.s; b.bot = l.y + 2;
        }
      }
      blocks.push(b);
    });
    ls = ls.filter(function (l) { return !l.taken; });
    // the rest is running text, cut where a table, box or picture stands
    var cuts = blocks.map(function (b) { return b.top; }).sort(function (a, b) { return a - b; }), grp = [], g0 = null, ci = 0;
    ls.forEach(function (l) { var moved = false; while (ci < cuts.length && cuts[ci] < l.y - 0.4 * l.s) { ci++; moved = true; } if (!g0 || moved) { g0 = []; grp.push(g0); } g0.push(l); });
    grp.forEach(function (g) { flowAll(g, L, R, D).forEach(function (p) { blocks.push(p); }); });
    blocks.sort(function (a, b) { return a.top - b.top; });
    blocks.forEach(function (b, i) { var a = blocks[i - 1]; if (b.k === 'p' && a && a.k !== 'p' && !b.pre) b.pre = Math.max(0, (b.y - b.s - (a.bot || a.top)) / b.s); });
    return blocks;
  }
  /* ---- text set in two columns, as in a newspaper: the left column is read first, then the right one ---- */
  function newspaper(pages) {
    var O = []; pages.forEach(function (P) {
      var T = []; try { T = grids({ H_: P.H_, V_: P.V_, fills: P.fills, runs: P.runs, W: P.W, H: P.H, imgs: P.imgs }).g.filter(function (g) { return g.cells.length > 1; }); } catch (e) {}
      var inT = function (r) { var mx = (r.x0 + r.x1) / 2, my = r.y - 0.3 * r.s; return T.some(function (g) { return inside(mx, my, g, 1); }); }, S = [], free = P.runs.filter(function (r) { return !inT(r); });
      free.slice().sort(function (a, b) { return a.y - b.y || a.x0 - b.x0; }).forEach(function (r) { var o = null; for (var k = S.length - 1; k >= 0 && k > S.length - 5; k--) if (Math.abs(S[k].y - r.y) < 2.5) { o = S[k]; break; } if (!o) S.push(o = { y: r.y, r: [] }); o.r.push(r); });
      S.forEach(function (o) { o.r.sort(function (a, b) { return a.x0 - b.x0; }); o.g = []; o.r.forEach(function (r) { var a = o.g[o.g.length - 1]; if (a && r.x0 - a.x1 < 0.75 * r.s) { a.x1 = Math.max(a.x1, r.x1); } else o.g.push({ x0: r.x0, x1: r.x1, s: r.s }); }); });
      T.forEach(function (g) { S.push({ y: (g.y0 + g.y1) / 2, r: [], g: [{ x0: g.x0, x1: g.x1, s: 0 }], t: g }); }); S.sort(function (a, b) { return a.y - b.y; });
      if (S.length < 9) return O.push(P);
      // the gutter: where the most lines stand on both sides and none goes across
      var best = null; for (var x = 0.34 * P.W; x < 0.66 * P.W; x += 2) { var c = 0, e = 0; S.forEach(function (o) { var l = 0, q = 0, z = 0; o.g.forEach(function (a) { var wd = a.x1 - a.x0 > 0.1 * P.W ? 1 : 0; if (a.x1 <= x + 1) l = l || wd; else if (a.x0 >= x - 1) q = q || wd; else z = 1; }); if (z) c++; else if (l && q) e += 2; else e++; }); if (!best || e - 1.5 * c > best.v + 0.01) best = { v: e - 1.5 * c, x: x, n: 1, a: x }; else if (Math.abs(e - 1.5 * c - best.v) < 0.02 && x - (best.b || best.a) < 3) { best.b = x; } }
      var gx = best.b ? (best.a + best.b) / 2 : best.x, bands = [], cur = null, side = function (o, k) { return o.g.filter(function (a) { return k ? a.x0 >= gx - 2 : a.x1 <= gx + 2; }); };
      S.forEach(function (o, i) { var z = o.g.some(function (a) { return a.x0 < gx - 2 && a.x1 > gx + 2; }); if (z) { cur = null; return; } if (!cur) { cur = { a: i, b: i }; bands.push(cur); } cur.b = i; });
      bands = bands.filter(function (b) {
        while (b.b > b.a && !side(S[b.b], 1).length && (function () { for (var k = b.b - 1; k >= b.a; k--) if (side(S[k], 0).length) return S[b.b].y - S[k].y > 2.1 * (S[b.b].g[0].s || 11); return true; })()) b.b--;
        var R = S.slice(b.a, b.b + 1), ok = true; b.e = [];
        [0, 1].forEach(function (k) {
          var v = []; R.forEach(function (o) { var q = side(o, k).filter(function (a) { return a.s; }); if (q.length) v.push({ y: o.y, x0: q[0].x0, x1: q[q.length - 1].x1, m: q.length }); }); if (v.length < 5) { ok = false; return; }
          var x0 = Math.min.apply(null, v.map(function (a) { return a.x0; })), x1 = Math.max.apply(null, v.map(function (a) { return a.x1; })), w = x1 - x0;
          b.e.push({ x0: x0, x1: x1, y0: v[0].y, y1: v[v.length - 1].y }); if (w < 0.24 * P.W || v.filter(function (a) { return a.x1 - a.x0 > 0.7 * w; }).length < 0.45 * v.length || v.filter(function (a) { return a.m > 2; }).length > 0.25 * v.length || v.filter(function (a) { return a.m === 2; }).length > 0.3 * v.length && (function () { var z = {}, t = 0; R.forEach(function (o) { var q = side(o, k).filter(function (a) { return a.s; }); if (q.length === 2 && q[1].x0 - q[0].x1 > 14) { var c = Math.round(q[1].x0 / 5); z[c] = (z[c] || 0) + 1; t = Math.max(t, z[c] + (z[c - 1] || 0)); } }); return t > 0.25 * v.length && t > 2; })()) ok = false;
        });
        return ok && b.e[1].x0 - b.e[0].x1 > 5 && Math.min(b.e[0].y1, b.e[1].y1) - Math.max(b.e[0].y0, b.e[1].y0) > 30;
      });
      if (!bands.length) return O.push(P);
      var H = P.H_.concat(P.fills.map(function (f) { return { x0: f.x0, x1: f.x1, y: f.y0 }; })).filter(function (h) { return h.x0 < gx - 6 && h.x1 > gx + 6; }), part = [], at = -1e9;
      var edge = function (i, j, up) { if (i < 0) return -1e9; if (j >= S.length) return 1e9; var ya = S[i].t ? S[i].t.y1 : S[i].y + 2, yb = S[j].t ? S[j].t.y0 : S[j].y - 0.9 * (S[j].g[0].s || 10), h = H.filter(function (q) { return q.y > ya - 1 && q.y < yb + 1; }).map(function (q) { return q.y; }); return up ? (h.length ? Math.max.apply(null, h) + 1 : (ya + yb) / 2) : (h.length ? Math.min.apply(null, h) - 1 : (ya + yb) / 2); };
      bands.forEach(function (b) { var y0 = edge(b.a - 1, b.a, 1), y1 = edge(b.b, b.b + 1, 0); part.push({ y0: at, y1: y0 }); part.push({ y0: y0, y1: y1, e: b.e, k: 0 }); part.push({ y0: y0, y1: y1, e: b.e, k: 1 }); at = y1; }); part.push({ y0: at, y1: 1e9 });
      var one = 0; part.forEach(function (q) {
        var Q = {}; for (var k in P) Q[k] = P[k]; var dx = q.e && q.k ? q.e[1].x0 - q.e[0].x0 : 0; Q.dx = (P.dx || 0) + dx;
        var mv = function (o) { if (!dx) return o; var c = {}; for (var k in o) c[k] = o[k]; ['x0', 'x1', 'x'].forEach(function (k) { if (typeof c[k] === 'number') c[k] -= dx; }); if (c.cx) c.cx = c.cx.map(function (v) { return v - dx; }); return c; };
        ['runs', 'H_', 'V_', 'fills', 'imgs', 'links'].forEach(function (k) { Q[k] = (P[k] || []).filter(function (o) { var y = k === 'runs' ? o.y - 0.3 * o.s : o.y != null ? o.y : (o.y0 + o.y1) / 2, x = o.x != null ? o.x : (o.x0 + o.x1) / 2; if (y <= q.y0 || y > q.y1) return false; if (!q.e) return true; if (k !== 'runs' && k !== 'imgs' && o.x0 < gx - 6 && o.x1 > gx + 6) return false; return q.k ? x > gx : x <= gx; }).map(mv); });
        if (!Q.runs.length && !Q.imgs.length) return; if (one++) { Q.dia = 0; Q.full = 0; } if (q.e) Q.col = [q.e[0].x0, q.e[0].x0 + Math.max(q.e[0].x1 - q.e[0].x0, q.e[1].x1 - q.e[1].x0)]; O.push(Q);
      });
    });
    return O;
  }
  // words of one run that lie in two cells are cut at the line between them
  /* ---- small notes in the margin beside the text, as Acts have them: set beside the paragraph they stand at ---- */
  function margins(pages) {
    var all = pages.map(function (P) {
      var z = {}; P.runs.forEach(function (r) { var k = r1(r.s); z[k] = (z[k] || 0) + r.t.trim().length; }); var u = +Object.keys(z).sort(function (a, b) { return z[b] - z[a]; })[0]; if (!u) return [];
      var M = lines(P.runs.filter(function (r) { return r.s > 0.93 * u; }), []).filter(function (l) { return l.x1 - l.x0 > 0.35 * P.W; }); if (M.length < 8) return [];
      var a = M.map(function (l) { return l.x0; }).sort(function (x, y) { return x - y; })[Math.floor(M.length / 5)], b = M.map(function (l) { return l.x1; }).sort(function (x, y) { return y - x; })[Math.floor(M.length / 5)];
      var N = P.runs.filter(function (r) { return r.s < 0.9 * u && (r.x0 > b + 1 || r.x1 < a - 1) && r.y > P.H * 0.07 && r.y < P.H * 0.93 && r.t.trim() && P.V_.filter(function (v) { return v.y0 < r.y && v.y1 > r.y - r.s; }).length < 2 && !P.runs.some(function (q) { return q !== r && Math.abs(q.y - r.y) < 2 && q.x1 > a && q.x0 < b && (r.x0 > b ? r.x0 - q.x1 : q.x0 - r.x1) < 0.8 * r.s; }); }); var five = N.filter(function (r) { return /^\s*\d{1,2}\s*$/.test(r.t) && +r.t % 5 === 0; }); N = N.filter(function (r) { return /[a-z\u0900-\u097f]/i.test(r.t) || five.length && five.indexOf(r) < 0 || N.some(function (q) { return q !== r && Math.abs(q.y - r.y) < 2 && /[a-z\u0900-\u097f]/i.test(q.t) && (q.x0 > b) === (r.x0 > b); }) && five.indexOf(r) < 0; }); if (N.length < 2 && five.length < 3) return [];   // a Bill counts its lines by fives in the margin
      var G = [], g = null; [1, 0].forEach(function (k) { g = null; lines(N.filter(function (r) { return (r.x0 > b) == !!k; }), []).forEach(function (l) { if (g && l.y - g.y < 1.75 * l.s) { g.t += (/-$/.test(g.t) ? '' : ' ') + l.t.trim(); g.y = l.y; } else G.push(g = { k: 'n', y0: l.y, y: l.y, s: l.s, t: l.t.trim() }); }); });
      G = G.filter(function (g) { return /[a-z\u0900-\u097f]{2}/i.test(g.t); }); if (!G.length && five.length < 3 || G.some(function (g) { return g.t.length > 160; })) return []; G.N = N.concat(five); G.some5 = five.length; return G;
    });
    if (all.filter(function (G) { return G.length || G.some5; }).length < Math.max(2, 0.04 * pages.length)) return;
    var nt = {}; all.forEach(function (G) { G.forEach(function (g) { nt[g.t] = (nt[g.t] || 0) + 1; }); });   // a seal in the margin of page after page is no note
    pages.forEach(function (P, i) { if (!all[i].length && !all[i].some5) return; P.side = all[i].filter(function (g) { return pages.length < 6 || nt[g.t] < 0.6 * pages.length; }).sort(function (a, b) { return a.y0 - b.y0; }); P.runs = P.runs.filter(function (r) { return all[i].N.indexOf(r) < 0; }); });
  }
  /* ---- Hindi that the file stores wrongly (its letters come out jumbled) is shown as it is printed ---- */
  var H_BAD = /\u091c\u0928\u092f\u092e|\u091c\u093f\u092d\u093e\u0917|\u0905\u091c\u0927|\u092a\u094d\u0930\u0915\u093e\u091c|\u0938\u0902\u093f\u094b\u0927|\u0938\u0947\u093f\u093e|\u0930\u093e\u093f\u092a\u0924\u094d\u0930|\u093f\u0940\u093f\u0928|\u091c\u0928\u0926\u0947|\u092a\u0947\u0902\u093f\u0928|\u0926\u0926\u0928\u093e\u0902\u0915|\u091c\u093f\u0928|\u091c\u0928\u092e\u094d\u0928|\u091c\u0938\u091c/g,
    H_OK = /\u0928\u093f\u092f\u092e|\u0935\u093f\u092d\u093e\u0917|\u0905\u0927\u093f|\u092a\u094d\u0930\u0915\u093e\u0936\u093f\u0924|\u0938\u0902\u0936\u094b\u0927|\u0938\u0947\u0935\u093e|\u0930\u093e\u091c\u092a\u0924\u094d\u0930|\u091c\u0940\u0935\u0928|\u0928\u093f\u0926\u0947|\u092a\u0947\u0902\u0936\u0928|\u0926\u093f\u0928\u093e\u0902\u0915|\u0928\u093f\u092e\u094d\u0928/g,
    ODD = /[\u0100-\u02af\u0370-\u08ff\u0980-\u0dff\u0e00-\u1fff\u2e80-\ud7ff\ue000-\uf8ff\ufb50-\ufdff\ufffd]/g, DEVA = /[\u0900-\u097f]/g, OLDF = /kruti|dev\s?lys|chanakya|walkman|shusha|shivaji|dvb?-?tt|agra|aps-dv|krishna|vivek/i, OLDW = /ea=ky|izk[sS]|[fF]?oHkkx|Hkkx|f'kdk|vf\/k|izdk|deZpk|jftL|ljdkj|yksd f/g;
  // Hindi that lost its vowel signs, and Hindi broken up into loose letters
  var H_LOST = /(?:^|[^\u0900-\u097f])(?:\u0935\u092d\u093e\u0917|\u0936\u0915\u094d\u0937\u0923|\u0928\u0926\u0947\u0936\u0915?|\u0935\u0924\u094d\u0924)(?![\u0900-\u097f])/g, H_LOOSE = /(?:^|[^\u0900-\u097f(])[\u0930\u0932\u092f\u0923\u0924\u0937](?![\u0900-\u097f).])/gm;
  var H_BRK = /(?:^|[^\u0900-\u097f\u25cc\u200c\u200d])[\u093e\u0940-\u094c\u0901-\u0903](?=[\u0900-\u097f])|[\u0900-\u097f][\u00a1-\u00a8\u00aa\u00ac\u00af-\u00b6\u00b8-\u02ff\u0370-\u08ff\u0980-\u0dff\u1e00-\u1fff\ue000-\uf8ff]|[\u00b4\u00c0-\u02ff\u0370-\u08ff\u0980-\u0dff\u1e00-\u1fff\ue000-\uf8ff][\u0900-\u097f]/gm;
  // one family of fonts gives pra as the long u sign and shra as the au sign
  var H_PRA = /(?:^|[^\u0900-\u097f])(?:\u0942(?=[\u0905-\u094c])|\u094c(?=\u0940))/gm;
  function praFix(t) { return t.replace(/(^|[^\u0915-\u0939\u0958-\u095f\u093c])\u0942(?=[\u0905-\u094c\u0902])|()\u0942(?=[\u093e-\u094c])/g, '$1\u092a\u094d\u0930').replace(/(^|[^\u0915-\u0939\u0958-\u095f\u093c])\u094c(?=[\u0905-\u094c\u0902])|()\u094c(?=[\u093e-\u094c])/g, '$1\u0936\u094d\u0930'); }
  function joined(rs) { var o = '', p = null; rs.slice().sort(function (a, b) { return Math.abs(a.y - b.y) < 2 ? a.x0 - b.x0 : a.y - b.y; }).forEach(function (r) { if (p) o += Math.abs(p.y - r.y) > 2 ? '\n' : r.x0 - p.x1 > 0.16 * r.s && !/\s$/.test(p.t) ? ' ' : ''; o += r.t; p = r; }); return o; }
  // Such words within a line of English: each is a small picture in its line.
  function words1(P, bs, D, oldf, taken) {
    var U = [], DE = /[\u0900-\u097f]/, FO = /^[\u00a1-\u00ff\u0100-\u02ff\u0300-\u036f\u0370-\u08ff\u0980-\u0dff\u1e00-\u1fff\ue000-\uf8ff]+$/, sets = [];
    var into = function (b) { if (b.k === 'p') b.ls.forEach(function (l) { l.segs.forEach(function (g) { g.sp.forEach(function (r) { if (r.y == null) r.y = l.y; }); sets.push(g.sp); }); }); if (b.k === 't') b.g.cells.forEach(function (c) { sets.push(c.runs); }); if (b.k === 'c') b.rows.forEach(function (r) { r.forEach(function (c) { c.forEach(function (l) { l.segs.forEach(function (g) { g.sp.forEach(function (r) { if (r.y == null) r.y = l.y; }); sets.push(g.sp); }); }); }); }); if (b.k === 'b') b.ps.forEach(into); };
    bs.forEach(into);
    sets.forEach(function (A) {
      var S = A.slice().sort(function (a, b) { return Math.abs(a.y - b.y) < 2 ? a.x0 - b.x0 : a.y - b.y; }), L = [], ed = [];
      S.forEach(function (r) { if (!r.cx) return; if (r.cx.length !== r.t.length) { r.cx = r.cx.slice(); while (r.cx.length < r.t.length) { if (r.t.replace(/\s+$/, '').length > r.cx.length) r.cx.unshift(r.x0); else r.cx.push(r.x1); } } var re = oldf(r) ? /\S+/g : /[^\s\/()\[\]:;,"\u201c\u201d|=_]+/g, m; while (m = re.exec(r.t)) { var a = m.index, e = a + m[0].length, hi = oldf(r) ? /[A-Za-z\u00a1-\u00ff]/.test(m[0]) : DE.test(m[0]), q = /^[\d.\-\u2013*]+(?=[^\d.])/.exec(m[0]); if (hi && q && !oldf(r)) a += q[0].length; if (!hi && !FO.test(m[0])) { L.push(null); continue; }
        var x1 = e < r.t.length ? r.cx[e] : r.x1, x0 = r.cx[a]; for (var k = a; k < e; k++) { x0 = Math.min(x0, r.cx[k]); x1 = Math.max(x1, r.cx[k]); } L.push({ r: r, a: a, e: e, x0: x0, x1: x1, y: r.y, s: r.s, hi: hi }); } });
      var g = null; L.forEach(function (u) { if (!u) { g = null; return; } var p = g && g[g.length - 1]; if (p && Math.abs(p.y - u.y) < 0.4 * u.s && u.x0 - p.x1 < 0.7 * u.s && u.x0 - p.x1 > -1.2 * u.s && (u.x1 - g[0].x0 < 11 * u.s || u.x0 - p.x1 < 0.14 * u.s)) g.push(u); else ed.push(g = [u]); });
      ed.forEach(function (g) { if (!g.some(function (u) { return u.hi; })) return; U.push({ g: g, A: A, x0: Math.min.apply(null, g.map(function (u) { return u.x0; })), x1: Math.max.apply(null, g.map(function (u) { return u.x1; })), y: g[0].y, s: Math.max.apply(null, g.map(function (u) { return u.s; })) }); });
    });
    U = U.filter(function (u) { return u.x1 - u.x0 > 1 && u.s > 3; }); if (!U.length) return Promise.resolve();
    var y0 = Math.max(0, Math.min.apply(null, U.map(function (u) { return u.y - 1.1 * u.s; }))), y1 = Math.min(P.H, Math.max.apply(null, U.map(function (u) { return u.y + 0.45 * u.s; })));
    return draw(P, { x0: 0, x1: P.W, y0: y0, y1: y1, mx: 2100 }).then(function (m) {
      if (!m) return; var z = m.cv.width / P.W, cut = new Map();
      U.forEach(function (u) {
        var code = 0xe000; while (code < 0xf000 && (taken.indexOf(String.fromCharCode(code)) >= 0 || D.pix[String.fromCharCode(code)])) code++; if (code >= 0xf000) return;
        var ch = String.fromCharCode(code), X = Math.max(0, u.x0 - 0.5), Y = Math.max(y0, u.y - u.s), w = Math.min(P.W, u.x1 + 0.5) - X, h = Math.min(y1, u.y + 0.38 * u.s) - Y, c = document.createElement('canvas'); c.width = Math.max(2, Math.round(w * z)); c.height = Math.max(2, Math.round(h * z));
        var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(m.cv, -Math.round(X * z), -Math.round((Y - y0) * z)); var src = greys(c) || c.toDataURL('image/webp', 0.85);
        D.pix[ch] = '<img src="' + src + '" alt="Hindi text, as printed" data-rl-asprinted="1" data-rl-inline="1" width="' + c.width + '" height="' + c.height + '" style="display:inline;height:' + r2(h / u.s) + 'em;width:' + r2(w / u.s) + 'em;max-width:100%;vertical-align:' + r2(-0.38) + 'em;margin:0;padding:0;border:0;border-radius:0;box-shadow:none">';
        u.g.forEach(function (p, i) { if (!cut.has(p.r)) cut.set(p.r, []); cut.get(p.r).push({ a: p.a, e: p.e, to: i ? '' : ch, A: u.A }); var q = u.g[i + 1]; if (q && q.r === p.r) cut.get(p.r).push({ a: p.e, e: q.a, to: '', A: u.A }); else if (q) cut.get(p.r).push({ a: p.e, e: p.r.t.length, to: '', A: u.A }); });
        var f = u.g[0].r; f.x1 = Math.max(f.x1, u.x1);
      });
      cut.forEach(function (E, r) { E.sort(function (a, b) { return b.a - a.a || b.e - a.e; }).forEach(function (o) { if (o.e < o.a) return; r.cx = r.cx.slice(0, o.a).concat(o.to ? [r.cx[o.a]] : [], r.cx.slice(o.e)); r.t = r.t.slice(0, o.a) + o.to + r.t.slice(o.e); }); if (!r.t && E[0].A.length > 1) { var k = E[0].A.indexOf(r); if (k >= 0) E[0].A.splice(k, 1); } });
      bs.forEach(fresh1); m.cv = null;
    });
  }
  // the lines' own copies of their words, made again
  function fresh1(b) { var ln = function (l) { l.segs.forEach(function (g) { g.t = g.sp.map(function (r) { return r.t; }).join(''); }); l.t = l.segs.map(function (g) { return g.t; }).join(' '); }; if (b.k === 'p' && b.ls.some(function (l) { return l.segs.some(function (g) { return g.sp.some(function (r) { return /[\ue000-\uefff]/.test(r.t); }); }); })) { b.ls.forEach(ln); b.t = b.ls.map(function (l) { return l.t; }).join(' ').replace(/\s+/g, ' ').trim(); } if (b.k === 'c') b.rows.forEach(function (r) { r.forEach(function (c) { c.forEach(ln); }); }); if (b.k === 'b') b.ps.forEach(fresh1); }
  function hindi(pages, bl, D) {
    var many = function (t, re) { return (t.match(re) || []).length; }, oldf = function (r) { var f = r.f || {}; if (f.old == null) f.old = OLDF.test(f.n || '') || OLDF.test(f.alt || ''); return f.old; }, all = '', old = 0, W = {};
    // a font of no known name that holds the old typists' Hindi
    pages.forEach(function (P) { P.runs.forEach(function (r) { var f = r.f || {}, k = f.n || f.alt; if (!k) return; var w = W[k] = W[k] || { t: '', f: [] }; w.t += r.t + ' '; if (w.f.indexOf(f) < 0) w.f.push(f); }); });
    Object.keys(W).forEach(function (k) { var w = W[k], n = many(w.t, OLDW); if (n && n > 3 * many(w.t, /\b(?:the|and|shall|with|from)\b/g)) w.f.forEach(function (f) { f.old = true; }); });
    pages.forEach(function (P) { P.runs.forEach(function (r) { all += r.t + (/\s$/.test(r.t) ? '' : ' '); if (oldf(r)) old += r.t.trim().length; }); });
    var dv = many(all, DEVA), odd = many(all, ODD), bad = many(all, H_BAD), lat = many(all, /[A-Za-z]/g);
    bl.forEach(function (bs) { bs.forEach(function at(b) { var f = function (l) { l.segs.forEach(function (g) { g.sp.forEach(function (r) { if (r.y == null) r.y = l.y; }); }); }; if (b.k === 'p') b.ls.forEach(f); if (b.k === 'c') b.rows.forEach(function (r) { r.forEach(function (c) { c.forEach(f); }); }); if (b.k === 'b') b.ps.forEach(at); }); });
    var own = bl.map(function (bs) { return bs.map(function (b) { return joined(runsOf(b)); }).join('\n'); }).join('\n'), hw = many(own, /[\u0900-\u097f]+/g), swp = many(own, H_PRA); if (swp > 2) { D.pra = 1; own = praFix(own); } var brk = many(own, H_BRK) + many(own, /\u093f[\u093e-\u0940\u0945-\u094c]/g) + 2 * many(own, H_LOST), loose = many(own, H_LOOSE); if (loose > 1 && loose > 0.05 * hw) brk += loose;
    var coded = brk > 0.01 * hw && (brk > 1 || hw < 30) || dv > 40 && (odd > 0.012 * dv || bad > 2 && bad > 0.3 * many(all.replace(/\u093f([\u0915-\u0939])/g, '$1\u093f'), H_OK)); if (!coded && old < 6) return Promise.resolve();
    function runsOf(b) { var o = []; var ln = function (l) { l.segs.forEach(function (g) { o = o.concat(g.sp); }); }; if (b.k === 'p') b.ls.forEach(ln); if (b.k === 't') b.g.cells.forEach(function (c) { o = o.concat(c.runs); }); if (b.k === 'c') b.rows.forEach(function (r) { r.forEach(function (c) { c.forEach(ln); }); }); if (b.k === 'b') b.ps.forEach(function (p) { o = o.concat(runsOf(p)); }); return o; }
    var size = function (b) { var q = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 }, ln = function (l) { q.x0 = Math.min(q.x0, l.x0); q.x1 = Math.max(q.x1, l.x1); q.y0 = Math.min(q.y0, l.y - 1.06 * l.s); q.y1 = Math.max(q.y1, l.y + 0.42 * l.s); }, bx = function (g) { q.x0 = Math.min(q.x0, g.x0); q.x1 = Math.max(q.x1, g.x1); q.y0 = Math.min(q.y0, g.y0 - 1); q.y1 = Math.max(q.y1, g.y1 + 1); };
      if (b.k === 'p') b.ls.forEach(ln); if (b.k === 't') bx(b.g); if (b.k === 'c') b.rows.forEach(function (r) { r.forEach(function (c) { c.forEach(ln); }); }); if (b.k === 'b') bx(b.b); if (b.k === 'h') bx({ x0: b.h.x0, x1: b.h.x1, y0: b.h.y, y1: b.h.y }); return q; };
    var kind = function (b) { if (b.k === 'h') return 0; if (!/^[ptcb]$/.test(b.k)) return -1; var d = 0, l = 0, t = ''; runsOf(b).forEach(function (r) { t += r.t; if (oldf(r)) d += r.t.replace(/\s/g, '').length; else { d += coded ? many(r.t, DEVA) + 2 * many(r.t, ODD) : 0; l += many(r.t, /[A-Za-z]/g); } }); if (!d) return l > 1 || b.k !== 'p' || t.length > 14 ? -1 : 0; return d > 0.55 * (d + l) && d > 1 ? 1 : -1; };
    var p = Promise.resolve(); D.coded = 1;
    pages.forEach(function (P, i) {
      var bs = bl[i]; for (var q = bs.length - 1; q >= 0; q--) if (bs[q].k === 'c' && bs[q].rows.length > 1) { var parts = [], b0 = bs[q]; b0.rows.forEach(function (r) { var n = {}; for (var k in b0) n[k] = b0[k]; n.rows = [r]; var z = parts[parts.length - 1]; n.hk = kind(n) === 1; if (z && z.hk === n.hk) z.rows.push(r); else parts.push(n); }); if (parts.length > 1) [].splice.apply(bs, [q, 1].concat(parts)); }
      var K = bs.map(kind), G = [], g = null, lim = P.col || [D.L, D.R];
      K.forEach(function (k, j) { if (k === 1) { if (!g) G.push(g = { a: j, b: j }); g.b = j; } else if (k === -1) g = null; });
      G.reverse().forEach(function (g) {
        var f = { x0: Math.min(lim[0], 1e9), x1: lim[1], y0: 1e9, y1: -1e9, mx: 1040 }; bs.slice(g.a, g.b + 1).forEach(function (b) { var q = size(b); if (q.y0 > q.y1) return; f.x0 = Math.min(f.x0, q.x0); f.x1 = Math.max(f.x1, q.x1); f.y0 = Math.min(f.y0, q.y0); f.y1 = Math.max(f.y1, q.y1); });
        [g.a - 1, g.b + 1].forEach(function (j, e) { if (!bs[j]) return; var q = size(bs[j]); if (q.y0 > q.y1) return; if (!e && q.y1 > f.y0 && q.y0 < f.y0) f.y0 = Math.min(q.y1, f.y0 + 4); if (e && q.y0 < f.y1 && q.y1 > f.y1) f.y1 = Math.max(q.y0, f.y1 - 4); });   // nothing of the lines beside it
        f.x0 = Math.max(0, f.x0 - 2); f.x1 = Math.min(P.W, f.x1 + 2); f.y0 = Math.max(0, f.y0); f.y1 = Math.min(P.H, f.y1); if (f.y1 - f.y0 < 5) return;
        p = p.then(function () { return draw(P, f); }).then(function (m) { if (!m) return; var c = m.cv, src = c.toDataURL('image/webp', 0.62), g6 = greys(c); if (!/^data:image\/webp/.test(src)) src = c.toDataURL('image/jpeg', 0.7); if (g6 && g6.length < src.length * 1.1) src = g6; m.src = src; m.pw = c.width; m.ph = c.height; m.alt = 'Hindi text, as printed'; m.asp = 1; m.cv = null; bs.splice(g.a, g.b - g.a + 1, { k: 'i', w: { m: [m] }, cap: [[]] }); });
      });
      p = p.then(function () { return words1(P, bs, D, oldf, all); }).then(function () { P.pg.cleanup(); });
    });
    return p;
  }
  function greys(c) {
    var x = c.getContext('2d'), im = x.getImageData(0, 0, c.width, c.height), d = im.data, col = 0;
    for (var i = 0; i < d.length; i += 4) { var a = Math.max(d[i], d[i + 1], d[i + 2]), b = Math.min(d[i], d[i + 1], d[i + 2]); if (a - b > 60 && ++col > 0.002 * d.length / 4) return ''; var v = Math.round((0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) / 85) * 85; d[i] = d[i + 1] = d[i + 2] = v; }
    x.putImageData(im, 0, 0); var s = c.toDataURL('image/webp', 1); return /^data:image\/webp/.test(s) ? s : c.toDataURL('image/png');
  }
  function beside(bs, P) {
    var top = function (b) { return b.ls && b.ls.length ? b.ls[0].y : b.g && b.g.y0 != null ? b.g.y0 : b.h && b.h.y != null ? b.h.y : null; };
    (P.side || []).forEach(function (n) { var at = bs.length; for (var i = 0; i < bs.length; i++) { var y = top(bs[i]); if (y != null && y > n.y0 - 0.7 * n.s) { at = i; break; } }
      var q = bs[at - 1]; if (q && q.k === 'p' && q.ls && q.ls.length && q.ls[q.ls.length - 1].y > n.y0 - 2) at = at > 1 ? at - 1 : at;   // it stands in the middle of a paragraph
      bs.splice(at, 0, n); });
    return bs;
  }
  function cut(r, g) {
    var xs = g.xs.filter(function (x) { return x > r.x0 + 2 && x < r.x1 - 2; }); if (!xs.length) return [r];
    var out = [], from = 0, t = r.t; xs.concat([1e9]).forEach(function (x) { var k = from; while (k < t.length && r.cx[k] < x - 0.5) k++; if (k > from) { var a = from, e = k; while (a < e && t[a] === ' ') a++; while (e > a && t[e - 1] === ' ') e--; var o = {}; for (var q in r) o[q] = r[q]; o.t = t.slice(a, e); o.cx = r.cx.slice(a, e); o.x0 = r.cx[a]; o.x1 = e < t.length ? r.cx[e] : r.x1; if (from) o.pre = a > from; if (k < t.length) o.post = e < k; if (o.t) out.push(o); } from = k; });
    return out;
  }
  function under(r, h) { (r.ul = r.ul || []).push([h.x0, h.x1]); }
  function split(rs) { // a run underlined only in part
    var out = []; rs.forEach(function (r) {
      if (!r.ul || r.u) { out.push(r); return; }
      var on = function (k) { var x = r.cx[k]; return r.ul.some(function (u) { return x >= u[0] - 1 && x < u[1] - 1; }); }, from = 0;
      for (var k = 1; k <= r.t.length; k++) if (k === r.t.length || on(k) !== on(from)) { var o = {}; for (var q in r) o[q] = r[q]; o.t = r.t.slice(from, k); o.cx = r.cx.slice(from, k); o.x0 = r.cx[from]; o.x1 = k < r.t.length ? r.cx[k] : r.x1; o.u = on(from) ? 1 : 0; o.ul = null; if (o.t.trim()) out.push(o); from = k; }
    }); return out;
  }
  function flowAll(ls, L, R, D, imgs) {
    var cs = columns(ls, L, R), out = [], pos = 0, put = function (a, b) { if (b > a) out = out.concat(flow(ls.slice(a, b), L, R, D)); };
    cs.forEach(function (t) { put(pos, t.from); var c = columnBlock(ls, t, L, R, D); if (c.prose) { [0, 1].forEach(function (k) { var q = []; c.P.forEach(function (l) { var a = l.segs.filter(function (s) { return ((s.x0 + s.x1) / 2 > c.cut[0] ? 1 : 0) === k; }); if (a.length) { var n = { y: l.y, s: l.s, segs: a }; set(n); q.push(n); } }); var x0 = Math.min.apply(null, q.map(function (l) { return l.x0; })), x1 = Math.max.apply(null, q.map(function (l) { return l.x1; })); flow(q, x0, x1, D).forEach(function (p) { p.top = c.top + p.top / 1e4 + k * 1e-1; out.push(p); }); }); } else out.push(c); pos = t.to + 1; });
    put(pos, ls.length); (imgs || []).forEach(function (m) { out.push({ k: 'i', w: { m: [m], y0: m.y0, y1: m.y1 }, top: m.y0, bot: m.y1, cap: [[]] }); });
    return out.sort(function (a, b) { return a.top - b.top; });
  }

  /* ---- blocks to HTML ---- */
  function cellHtml(c, D, s, head, lp) {
    var ls = lines(split(c.runs), [], true), pad = 5, h = '', ta = 'left';
    if (ls.length) {
      var x0 = Math.min.apply(null, ls.map(function (l) { return l.x0; })), ps = flow(ls, c.x0 + 0.5, c.x1 - 0.5, D, true, lp), L0 = Math.min(x0, c.x0 + 8), one = ps.every(function (p) { return p.a === ps[0].a; });
      ps.forEach(function (p) { p.L = L0; p.RR = c.x1 - 3; });
      ta = one && ps[0].a ? ps[0].a : 'left';
      if (ps.length === 1 && ps[0].ls.length && !ps[0].mark && ps[0].x0 - L0 < 4) { var p = ps[0], b = { s: s, c: D.c, b: !!head, i: false, fam: D.fam }; h = p.ls.length === 1 && p.ls[0].segs.length > 1 ? para(p, D, { cell: 1, s: s, first: 1 }) : spans(p.sp, D, b); }
      else h = ps.map(function (p, i) { return para(p, D, { cell: 1, s: s, first: !i }); }).join('');
      var mid = (ls[0].y - ls[0].s * 0.8 + ls[ls.length - 1].y) / 2, cm = (c.y0 + c.y1) / 2, ht = c.y1 - c.y0; var th = ls[ls.length - 1].y - ls[0].y + ls[0].s; c.va = ht - th < 1.1 * ls[0].s ? '' : Math.abs(mid - cm) < 2.5 ? 'middle' : mid > cm ? 'bottom' : 'top';
      c.text = ls.map(function (l) { return l.t; }).join(' ');
    } else c.text = '';
    c.imgs.forEach(function (m) { h += '<img src="' + m.src + '" alt="Picture from the document" style="display:block;max-width:100%;height:auto;width:' + Math.min(100, Math.round((m.x1 - m.x0) / (c.x1 - c.x0) * 100)) + '%;margin:2px auto">'; });
    c.ta = ta; return h;
  }
  function rowsOf(g, D) {
    // narrow empty strips at the sides (the faint grid of a spreadsheet) are not columns
    for (var side = 0; side < 2; side++) for (;;) { var nc = g.nc, tw = g.x1 - g.x0, w = side ? g.xs[nc] - g.xs[nc - 1] : g.xs[1] - g.xs[0], e = g.cells.filter(function (c) { return side ? c.c + c.cs === nc : c.c === 0; });
      if (nc < 3 || w > 0.06 * tw || e.some(function (c) { return c.cs > 1 || c.runs.length || c.imgs.length || c.bg; })) break;
      g.cells = g.cells.filter(function (c) { return e.indexOf(c) < 0; }); if (side) g.xs.pop(); else { g.xs.shift(); g.cells.forEach(function (c) { c.c--; }); } g.nc--; g.x0 = g.xs[0]; g.x1 = g.xs[g.nc]; }
    var all = []; g.cells.forEach(function (c) { c.runs.forEach(function (r) { all.push(r); }); }); var s = +major(all, function (r) { return r1(r.s); }) || D.s; g.s = s;
    var rows = []; for (var r = 0; r < g.nr; r++) rows.push([]); g.cells.forEach(function (c) { rows[c.r].push(c); });
    var bold = function (row) { var n = 0, ok = row.every(function (c) { return c.runs.every(function (q) { if (/[\wऀ-ॿ]/.test(q.t)) n++; return q.b || !/[\wऀ-ॿ]/.test(q.t); }); }); return ok && n > 0; };
    var hd = 0; if (g.nr > 1) while (hd < Math.min(3, g.nr - 1) && bold(rows[hd]) && rows[hd].length > 1 && (rows[hd].filter(function (c) { return c.runs.length; }).length >= Math.min(2, rows[hd].length))) { var sp = Math.max.apply(null, rows[hd].map(function (c) { return c.rs; })); hd += 1; if (sp < 2 && !rows[hd - 1].some(function (c) { return c.cs > 1; })) break; }
    if (rows.slice(hd).filter(bold).length > 0.5 * (g.nr - hd)) hd = Math.min(hd, rows[0].every(function (c) { return c.bg; }) ? hd : 0);
    var pads = []; g.cells.forEach(function (c) { if (!c.runs.length) return; pads.push(Math.round((Math.min.apply(null, c.runs.map(function (r) { return r.x0; })) - c.x0) * 2) / 2); }); pads.sort(function (a, b) { return a - b; });
    var lp = null; pads.forEach(function (v) { if (lp == null && v < 14 && pads.filter(function (q) { return Math.abs(q - v) < 1; }).length >= Math.max(2, pads.length * 0.15)) lp = v; });
    g.head = hd; rows.forEach(function (row, i) { row.forEach(function (c) { c.h = cellHtml(c, D, s, i < hd, lp); }); });
    [0, 1].forEach(function (k) { var v = {}, cs = g.cells.filter(function (c) { return (c.r < hd) === !k; }); cs.forEach(function (c) { if (c.va) v[c.va] = (v[c.va] || 0) + 1; }); var b = Object.keys(v).sort(function (x, y) { return v[y] - v[x]; })[0] || (k ? 'top' : 'middle'); cs.forEach(function (c) { if (!c.va) c.va = b; }); }); return rows;
  }
  function tableHtml(g, D) {
    var tw = g.x1 - g.x0, full = g.cw || D.R - D.L, rel = Math.min(100, Math.round(tw / full * 100)), fs = g.s / D.s, bd = '1px solid ' + (pale(g.c) || Math.min.apply(null, rgb(g.c)) > 225 ? '#c9d3e2' : g.c);
    if (rel > 88) rel = 100; var al = Math.abs((g.x0 + g.x1) / 2 - D.C) < 12 ? 'auto' : '0';
    var h = '<div data-rl-tblwrap="1" style="overflow-x:auto;margin:.5em 0 .8em"><table data-rl-design="1" data-rl-keepfmt="1" data-rl-styled="4" style="border-collapse:collapse;width:' + rel + '%;margin:0 ' + al + ';font-size:' + r2(Math.max(0.78, Math.min(1.15, fs))) + 'em;line-height:1.35">';
    h += '<colgroup>' + g.xs.slice(1).map(function (x, i) { return '<col style="width:' + r1((x - g.xs[i]) / tw * 100) + '%">'; }).join('') + '</colgroup>';
    g.rows.forEach(function (row, i) {
      if (!row.length) { if (g.cells.some(function (c) { return c.r < i && c.r + c.rs > i; })) h += '<tr></tr>'; return; }
      var th = i < g.head ? 'th' : 'td'; h += '<tr>' + row.map(function (c) { return '<' + th + (c.cs > 1 ? ' colspan="' + c.cs + '"' : '') + (c.rs > 1 ? ' rowspan="' + c.rs + '"' : '') + ' style="border:' + bd + ';padding:.3em .45em;text-align:' + c.ta + ';vertical-align:' + (c.va || 'top') + (c.bg ? ';background:' + c.bg : '') + (th === 'th' ? ';font-weight:700;color:' + (major(c.runs, function (r) { return r.c; }) || D.c) : '') + '">' + (c.h || '') + '</' + th + '>'; }).join('') + '</tr>';
    });
    return h + '</table></div>';
  }
  function colsHtml(b, D) {
    var x0 = b.ed[0], x1 = Math.max(b.rt[b.nc - 1], b.RR - 2), tw = x1 - x0, h = '<div data-rl-tblwrap="1" style="overflow-x:auto;margin:.3em 0 .6em"><table data-rl-design="1" data-rl-keepfmt="1" data-rl-styled="4" style="border-collapse:collapse;border:0;width:100%;line-height:1.35"><colgroup>';
    var sp = []; b.rows.forEach(function (r) { r.forEach(function (c) { c.forEach(function (l) { l.segs.forEach(function (g) { sp = sp.concat(g.sp); }); }); }); }); var s = +major(sp, function (q) { return r1(q.s); }) || D.s;
    h = h.replace('line-height:1.35', 'font-size:' + r2(Math.max(0.78, s / D.s)) + 'em;line-height:1.35');
    for (var k = 0; k < b.nc; k++) h += '<col style="width:' + r1(((k + 1 < b.nc ? b.ed[k + 1] : x1) - b.ed[k]) / tw * 100) + '%">';
    h += '</colgroup>';
    b.rows.forEach(function (r) { h += '<tr>' + r.map(function (c, k) {
      var L = b.ed[k], R = b.rt[k], t = ''; if (c.length) { var right = b.rows.length > 1 && c.every(function (l) { return Math.abs(l.x1 - R) < 2; }) && c[0].x0 - L > 6, mid = (c[0].x0 + c[0].x1) / 2; t = flow(c, L, R, D, true).map(function (p, i) { p.a = p.a === 'center' ? 'center' : right ? 'right' : ''; p.L = Math.min(L, p.x0); if (p.x0 - p.L < 12) p.L = p.x0 < p.cx ? p.x0 : Math.min(p.x0, p.cx); return para(p, D, { cell: 1, s: s, first: !i }); }).join(''); }
      return '<td style="border:0;padding:.1em .5em .1em 0;vertical-align:top;background:transparent">' + t + '</td>';
    }).join('') + '</tr>'; });
    return h + '</table></div>';
  }
  function imgsHtml(b, D, L, R) {
    var W0 = R - L, ms = b.w.m, one = function (m, pct, more) { return '<img src="' + m.src + '" alt="' + (m.alt ? esc(m.alt).replace(/"/g, '&quot;') : 'Picture from the document') + '"' + (m.asp ? ' data-rl-asprinted="1"' : '') + ' width="' + m.pw + '" height="' + m.ph + '" style="display:block;height:auto;max-width:100%;width:' + pct + '%' + more + (m.bd ? ';border:1px solid ' + m.bd + ';box-sizing:border-box' : '') + '">'; };
    if (ms.length === 1) {
      var m = ms[0], w = Math.min(100, r1((m.x1 - m.x0) / W0 * 100)), mid = (m.x0 + m.x1) / 2, px = Math.round((m.x1 - m.x0) * 96 / 72), ctr = Math.abs(mid - (L + R) / 2) < 14 || Math.abs(mid - D.C) < 9;
      if (w > 94) w = 100;
      if (ctr || w === 100) return one(m, w, ';margin:.6em auto' + (w < 70 ? ';min-width:min(100%,' + px + 'px)' : ''));
      if (m.x1 > R - 24) return one(m, w, ';margin:.3em 0 .8em auto');
      var ml = Math.max(0, r1((m.x0 - L) / W0 * 100)); return one(m, w, ';margin:.3em 0 .6em ' + (ml < 3 ? '0' : Math.min(ml, 100 - w) + '%'));
    }
    var x0 = Math.min(L, ms[0].x0), x1 = Math.max(R, ms[ms.length - 1].x1), T = x1 - x0, cut = [x0].concat(ms.slice(1).map(function (m, i) { return (ms[i].x1 + m.x0) / 2; })).concat([x1]);
    return '<div data-rl-figs="1" style="display:flex;align-items:flex-start;margin:.6em 0 .8em">' + ms.map(function (m, i) {
      var cw = cut[i + 1] - cut[i], c = b.cap[i], h = one(m, Math.min(100, r1((m.x1 - m.x0) / cw * 100)), ';margin:0 auto');
      if (c.length) { var sp = []; c.forEach(function (s) { if (sp.length && !/\s$/.test(sp[sp.length - 1].t)) sp[sp.length - 1].t += ' '; sp = sp.concat(s.sp); }); var s0 = +major(sp, function (s) { return r1(s.s); }), cc = major(sp, function (s) { return s.c; }); h += '<p data-rl-ua="center" style="margin:.35em 0 0;text-align:center;font-size:' + r2(Math.max(0.72, s0 / D.s)) + 'em;line-height:1.3' + (cc !== D.c ? ';color:' + cc : '') + '">' + spans(sp, D, { s: s0, c: cc, b: false, i: false, fam: D.fam }) + '</p>'; }
      return '<div style="flex:0 0 ' + r1(cw / T * 100) + '%;min-width:0;box-sizing:border-box;padding:0 .4em">' + h + '</div>';
    }).join('') + '</div>';
  }
  function html(bs, D, L, R) {
    return bs.map(function (b, i) {
      if (b.k === 'p') return para(b, D, { first: !i && !b.keep });
      if (b.k === 't') return tableHtml(b.g, D);
      if (b.k === 'c') return colsHtml(b, D);
      if (b.k === 'n') return '<p data-rl-ua="left" style="float:right;width:max(21%,6.4em);margin:.15em 0 .4em 1em;text-align:left;font-size:.76em;line-height:1.3">' + esc(b.t) + '</p>';
      if (b.k === 'i') return imgsHtml(b, D, L, R);
      if (b.k === 'h') { var w = Math.min(100, Math.round((b.h.x1 - b.h.x0) / (R - L) * 100)); return '<div style="height:0;border-top:' + (b.h.w > 1.6 ? 2 : 1) + 'px solid ' + b.h.c + ';margin:.8em auto;width:' + (w > 92 ? 100 : w) + '%"></div>'; }
      if (b.k === 'b') { var q = b.b, c = major([].concat.apply([], b.ps.map(function (p) { return p.sp || []; })), function (s) { return s.c; }) || D.c; return '<div data-rl-keepfmt="1" style="margin:.6em 0 .8em;padding:.5em .8em' + (q.c ? ';background:' + q.c : '') + (q.bc ? ';border:1px solid ' + q.bc : '') + (q.bar ? ';border-left:4px solid ' + q.bar : '') + ';color:' + c + '">' + b.ps.map(function (p, j) { return p.k === 'p' ? para(p, D, { first: !j, c: c }) : html([p], D, L, R); }).join('') + '</div>'; }
      return '';
    }).join('');
  }
  var plain = function (bs) { return bs.map(function (b) { if (b.k === 'p' || b.k === 'n') return b.t; if (b.k === 'i') return b.w.m.map(function (m) { return m.asp ? '' : m.alt || ''; }).filter(Boolean).join('\n'); if (b.k === 't') return b.g.rows.map(function (r) { return r.map(function (c) { return c.text || ''; }).join('\t'); }).join('\n'); if (b.k === 'c') return b.rows.map(function (r) { return r.map(function (c) { return c.map(function (l) { return l.t; }).join(' '); }).join('\t'); }).join('\n'); if (b.k === 'b') return plain(b.ps); if (b.k === 'i') return b.cap.map(function (c) { return c.map(function (s) { return s.t; }).join(' '); }).filter(Boolean).join('\n'); return ''; }).filter(Boolean).join('\n'); };

  /* ---- scanned pages inside a typed PDF ---- */
  // The app's own reader (RLScanX, in the page) gives the words it sees with their places. They are laid out like
  // typed words: the font by the widths of its letters, the size, bold, underline, ruling lines and pictures as scanned.
  // Words stored behind the scan by the scanner are a second opinion. Nothing is sent anywhere.
  var LC = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,-/()';
  var LW = { 'arial': [56,56,50,56,56,28,56,56,22,22,50,22,83,56,56,56,56,33,50,28,56,50,72,50,50,50,67,67,72,72,67,61,78,72,28,50,67,56,83,72,78,67,78,72,67,61,72,67,94,67,67,61,56,56,56,56,56,56,56,56,56,56,28,28,33,28,33,33], 'times': [44,50,44,50,44,33,50,50,28,28,50,28,78,50,50,50,50,33,39,28,50,50,72,50,50,44,72,67,67,72,61,56,72,72,33,39,72,61,89,72,72,56,72,67,56,61,72,72,94,72,72,61,50,50,50,50,50,50,50,50,50,50,25,25,33,28,33,33], 'calibri': [48,52,42,52,50,30,47,52,23,24,46,23,80,52,53,52,52,35,39,34,52,45,72,43,45,40,58,54,53,62,49,46,63,62,25,32,52,42,86,65,66,52,67,54,46,49,64,57,89,52,49,47,51,51,51,51,51,51,51,51,51,51,25,25,31,39,30,30], 'cambria': [49,55,44,56,49,30,49,55,28,27,52,27,83,56,53,56,55,41,43,34,55,50,77,48,50,46,62,61,56,66,58,54,61,69,32,31,63,54,82,68,65,57,65,62,50,59,65,60,92,57,57,54,55,55,55,55,55,55,55,55,55,55,20,20,33,49,38,38], 'verdana': [60,62,52,62,60,35,62,63,27,34,59,27,97,63,61,62,62,43,52,39,63,59,82,59,59,52,68,69,70,77,63,58,78,75,42,46,69,56,84,75,79,60,79,70,68,62,73,68,99,68,62,68,64,64,64,64,64,64,64,64,64,64,36,36,45,45,45,45], 'bookman': [58,62,52,62,52,32,54,66,30,30,62,30,94,66,56,62,58,44,52,38,68,52,78,56,54,48,68,74,74,80,72,64,80,80,34,60,72,60,92,74,80,62,80,72,66,62,78,70,96,72,64,64,62,62,62,62,62,62,62,62,62,62,32,32,40,60,30,30], 'century schoolbook': [56,56,44,57,50,33,54,61,32,30,59,32,89,61,50,57,56,44,46,39,61,54,78,54,54,48,72,72,72,78,72,67,78,83,41,56,78,67,94,82,78,67,78,72,63,67,82,72,98,70,70,61,56,56,56,56,56,56,56,56,56,56,28,28,33,28,33,33], 'georgia': [50,56,45,57,48,32,51,58,29,29,54,29,88,59,54,57,56,41,43,34,58,50,74,50,49,44,67,65,64,75,65,60,72,82,39,52,69,60,93,77,74,61,74,70,56,62,76,67,98,71,62,60,61,43,56,55,56,53,57,50,60,57,27,27,37,47,38,38], 'tahoma': [52,55,46,55,53,32,55,56,23,28,50,23,84,56,54,55,55,36,45,33,56,50,74,50,50,44,60,59,60,68,56,52,67,68,37,42,59,50,77,67,71,55,71,62,56,58,66,60,90,58,58,56,55,55,55,55,55,55,55,55,55,55,30,30,36,38,38,38], 'book antiqua': [50,55,44,61,48,33,56,58,29,23,56,29,88,58,55,60,56,40,42,33,60,56,83,52,56,50,78,61,71,77,61,56,76,83,34,33,73,61,95,83,79,60,79,67,52,61,78,72,100,67,67,67,50,50,50,50,50,50,50,50,50,50,25,25,33,61,33,33], 'courier': [60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60,60] };
  var LB = { 'arial': [56,61,56,61,56,33,61,61,28,28,56,28,89,61,61,61,61,39,56,33,61,56,78,56,56,50,72,72,72,72,67,61,78,72,28,56,72,61,83,72,78,67,78,72,67,61,72,67,94,67,67,61,56,56,56,56,56,56,56,56,56,56,28,28,33,28,33,33], 'times': [50,56,44,56,44,33,50,56,28,33,56,28,83,56,50,56,56,44,39,33,56,50,72,50,50,44,72,67,72,72,67,61,78,78,39,50,78,67,94,72,78,61,78,72,56,67,72,72,100,72,72,67,50,50,50,50,50,50,50,50,50,50,25,25,33,28,33,33], 'calibri': [49,54,42,54,50,32,47,54,25,26,48,25,81,54,54,54,54,36,40,35,54,47,74,46,47,40,61,56,53,63,49,46,64,63,27,33,55,42,87,66,68,53,69,56,47,50,65,59,91,55,52,48,51,51,51,51,51,51,51,51,51,51,27,26,31,43,31,31], 'cambria': [54,59,47,60,53,33,52,60,31,30,59,31,89,60,57,60,59,46,46,36,60,53,80,52,53,48,65,65,57,70,58,55,65,72,35,34,68,55,85,68,70,61,70,66,51,64,68,63,96,62,60,57,59,59,59,59,59,59,59,59,59,59,23,23,34,50,41,41], 'verdana': [67,70,59,70,66,42,70,71,34,40,67,34,106,71,69,70,70,50,59,46,71,65,98,67,65,60,78,76,72,83,68,65,81,84,55,56,77,64,95,85,85,73,85,78,71,68,81,76,113,76,74,69,71,71,71,71,71,71,71,71,71,71,36,36,48,69,54,54], 'bookman': [58,60,58,64,58,38,58,68,36,34,66,34,100,68,62,64,62,46,52,46,66,60,80,60,62,56,72,72,74,78,72,68,78,82,40,64,80,64,94,74,80,66,80,78,66,70,74,72,94,78,70,64,66,66,66,66,66,66,66,66,66,66,34,34,36,60,32,32], 'century schoolbook': [61,65,56,67,57,39,61,68,37,35,67,35,96,68,61,67,65,52,50,43,68,61,89,61,61,54,76,78,78,83,76,72,83,87,44,65,82,72,98,83,83,76,83,82,67,72,83,76,98,72,72,67,57,57,57,57,57,57,57,57,57,57,28,28,33,28,39,39] };
  var DIC = null;
  function dict() {
    if (DIC) return DIC;
    var f = document.querySelector('script[src*="rl-pdf.js"]') || document.querySelector('script[src*="rl-forms.js"]'), u = (f ? f.src.replace(/rl-(pdf|forms)\.js.*$/, '') : '') + 'rl-words.json';
    DIC = fetch(u).then(function (r) { return r.json(); }).then(function (d) { return d && d.u ? d : { u: {}, ok: {}, no: {} }; }, function () { DIC = null; return { u: {}, ok: {}, no: {} }; });
    return DIC;
  }
  var bare = function (t) { return t.replace(/[^A-Za-z0-9\u0900-\u097f]/g, ''); };
  var NUMB = /^[(\[]?(?:Rs\.?|\u20b9)?\d{1,3}(?:,\d{2,3})*(?:\.\d+)?(?:\/-|%)?[)\].,;:]?$|^[(\[]?\d+(?:\.\d+)?(?:\/-|%)?[)\].,;:]?$/, DATE = /^\(?\d{1,2}([.\/-])\d{1,2}\1(?:\d{2}|\d{4})[),.;:]?$/;
  // how likely a word is right by its look alone
  function good(t, U) {
    var w = t.replace(/^[("'\u201c\u2018\[{]+|[)"'\u201d\u2019\]},.;:!?]+$/g, ''), k = w.toLowerCase();
    if (!w) return /^[-\u2013\u2014:.,()&]$/.test(t) ? 1 : -1;
    if (/[~^|\\{}\u20ac\u00a2\u00a7\u00a9\u00ae\u00a5\u00ab\u00bb<>_=\u00b0]/.test(w)) return -2;
    if (DATE.test(w)) return 3; if (NUMB.test(w)) return w.length > 1 ? 2.4 : 1.2;
    if (/^[\u0900-\u097f.\-\/]+$/.test(w)) return w.length > 2 ? 1.6 : 0;
    if (/^[A-Za-z]+(?:['\u2019]s)?$/.test(w)) {
      if (/^I{2,3}$|^IV$|^VI{0,3}$|^IX$|^XI{0,3}$/.test(w)) return 2;
      if (w.length === 1) return /[aAI]/.test(w) ? 1 : -0.5;
      if (/^[a-z]+[A-Z]|^[A-Z]{2,}[a-z]+[A-Z]|^[A-Z][a-z]*[A-Z][a-z]{3,}$/.test(w) && !/^(Mc|Mac|De|Mo[A-Z]|Do[A-Z]|Ds[A-Z]|Cs[A-Z]|e[A-Z])/.test(w) && !U.ok[k]) return -0.6;
      if (U.no[k]) return -1; if (U.ok[k] || U.u[k] >= 8) return 3; if (U.u[k] >= 3) return 1.5; return /^[A-Z]/.test(w) ? 0.8 : 0;
    }
    var P = w.split(/[-\/.,()&'\u2019:@+]+/).filter(Boolean), s = 0; if (P.length > 1 || !/[A-Za-z]/.test(w)) { P.forEach(function (p) { s += /^\d+$/.test(p) ? 2 : /^[A-Za-z]+$/.test(p) ? (/^[A-Z]{1,5}$/.test(p) ? 1.6 : Math.max(-0.5, good(p, U) * 0.8)) : /^\d+(st|nd|rd|th|[A-Z]{1,2})$/.test(p) || /^[A-Z]{1,2}\d+$/.test(p) ? 1.2 : -1; }); return P.length ? s / P.length : -1; }
    return /^\d+(st|nd|rd|th)$/i.test(w) ? 2.4 : /^[A-Z]{1,3}\d{1,4}$|^\d{1,4}[A-Z]$/.test(w) ? 0.8 : -1;
  }
  // figures read as letters, in a cell that holds a number
  var fig = function (t) { return t.replace(/\s+/g, '').replace(/[oODQ\u0966]/g, '0').replace(/[lIi|!\]\[t]/g, '1').replace(/[Ss]/g, '5').replace(/B/g, '8').replace(/[Zz]/g, '2').replace(/[gq]/g, '9').replace(/['\u2019`]/g, ''); };
  // one or two letters misread alike everywhere
  var LIKE = [[/^l(?=[a-z])/, 'I'], [/^l(?=[A-Z])/, 'I'], [/rn/, 'm'], [/^lVl/, 'M'], [/0/g, 'o'], [/1/g, 'l'], [/vv/, 'w'], [/c(?=l)/, 'd'], [/tl(?=[a-z])/, 'th'], [/v/, 'y'], [/i(?=m)/, 't'], [/ri/, 'n'], [/ln/, 'in'], [/^t(?=[aeiou])/, 'f'], [/l(?=[a-z]?$)/, 't'], [/fi/, 'ff'], [/oi/, 'of'], [/I/g, 'l'], [/e/, 'c'], [/c/, 'e'], [/o/, 'e'], [/l/, 't'], [/l/, 'f']];
  function mend(t, U) {
    var m = /^([("'\u201c\u2018\[]*)(.*?)([)"'\u201d\u2019\],.;:!?]*)$/.exec(t); if (!m) return t;
    if (/^[lI1]{2,3}$/.test(m[2]) && /[lI]/.test(m[2]) && !/^11/.test(m[2])) return m[1] + m[2].replace(/./g, 'I') + m[3];
    if (/^[A-Za-z]{2,}-[lI]{1,3}$/.test(m[2])) return m[1] + m[2].replace(/[lI]+$/, function (x) { return x.replace(/./g, 'I'); }) + m[3];
    // two words run together
    var cm = /^([a-z]{2,})([A-Z][a-z]{2,})$/.exec(m[2]); if (cm && U.u[cm[1]] > 20 && U.u[cm[2].toLowerCase()] > 20) return m[1] + cm[1] + ' ' + cm[2] + m[3];
    var w = m[2]; if (!/^[A-Za-z01]{4,}$/.test(w) || !/[a-z]/.test(w) || U.u[w.toLowerCase()] >= 8 && !U.no[w.toLowerCase()] || U.ok[w.toLowerCase()]) return t;
    for (var i = 0, b = null; i < LIKE.length; i++) { var v = w.replace(LIKE[i][0], LIKE[i][1]); if (v !== w && U.ok[v.toLowerCase()] && (U.u[v.toLowerCase()] || 0) > 12 && (!b || U.u[v.toLowerCase()] > U.u[b.toLowerCase()])) b = v; }
    return b ? m[1] + b + m[3] : t;
  }
  function wide1(t, tab) { var s = 0; for (var i = 0; i < t.length; i++) { var k = LC.indexOf(t.charAt(i)); if (k < 0) return 0; s += tab[k]; } return s / 100; }
  var midOf = function (a) { a = a.slice().sort(function (x, y) { return x - y; }); return a.length ? a[a.length >> 1] : 0; };
  // stored words, each with its place
  function stored(P) {
    var o = []; P.runs.forEach(function (r) { var a = 0; r.t.split(/(\s+)/).forEach(function (w) { if (w.trim()) { var x0 = r.cx[a] != null ? r.cx[a] : r.x0, e = a + w.length, x1 = e < r.t.length && r.cx[e] != null ? r.cx[e] : r.x1; o.push({ t: w, x: (x0 + x1) / 2, x0: x0, x1: x1, y: (r.y0 == null ? r.y : r.y0) - 0.3 * r.s, s: r.s }); } a += w.length; }); });
    return o;
  }
  // the stored words are moved onto the straightened page by the words both readings share
  function onto(S, T) {
    var c = {}, d = {}, A = []; S.forEach(function (s) { var k = bare(s.t); if (k.length > 3) c[k] = c[k] ? 1 : s; }); T.forEach(function (t) { var k = bare(t.t); if (k.length > 3) d[k] = d[k] ? 1 : t; });
    Object.keys(c).forEach(function (k) { if (c[k] !== 1 && d[k] && d[k] !== 1) A.push([c[k].x, c[k].y, (d[k].x0 + d[k].x1) / 2, (d[k].y0 + d[k].y1) / 2]); });
    if (A.length < 5) return null;
    var solve = function (B, j) { // u = a x + b y + c
      var M = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]; B.forEach(function (p) { var v = [p[0], p[1], 1]; for (var r = 0; r < 3; r++) { for (var q = 0; q < 3; q++) M[r][q] += v[r] * v[q]; M[r][3] += v[r] * p[j]; } });
      for (var i = 0; i < 3; i++) { var m = i; for (var r = i + 1; r < 3; r++) if (Math.abs(M[r][i]) > Math.abs(M[m][i])) m = r; var z = M[i]; M[i] = M[m]; M[m] = z; if (Math.abs(M[i][i]) < 1e-9) return null; for (r = 0; r < 3; r++) if (r !== i) { var f = M[r][i] / M[i][i]; for (var q = i; q < 4; q++) M[r][q] -= f * M[i][q]; } }
      return [M[0][3] / M[0][0], M[1][3] / M[1][1], M[2][3] / M[2][2]];
    };
    var u, v; for (var n = 0; n < 3; n++) { u = solve(A, 2); v = solve(A, 3); if (!u || !v) return null; var E = A.map(function (p) { return Math.hypot(u[0] * p[0] + u[1] * p[1] + u[2] - p[2], v[0] * p[0] + v[1] * p[1] + v[2] - p[3]); }), lim = Math.max(6, 2.5 * midOf(E)), K = A.filter(function (p, i) { return E[i] <= lim; }); if (K.length < 5) break; A = K; }
    return S.map(function (s) { var X = u[0] * s.x + u[1] * s.y + u[2], h = (s.x1 - s.x0) / 2 * Math.abs(u[0]); return { t: s.t, x0: X - h, x1: X + h, y: v[0] * s.x + v[1] * s.y + v[2] }; });
  }
  // list numbers read wrong or not at all are known from the ones before and after; small repairs by the word beside
  function signs(T, h) {
    var L = {}; T.forEach(function (w) { (L[w.ln] = L[w.ln] || []).push(w); });
    var ls = Object.keys(L).map(function (n) { return L[n].sort(function (a, b) { return a.x0 - b.x0; }); }).sort(function (a, b) { return a[0].y0 - b[0].y0; });
    ls.forEach(function (l) { var hi = l.filter(function (w) { return /[\u0900-\u097f]/.test(w.t); }).length; l.forEach(function (w, i) { var n = l[i + 1];
      if (n && /^(?:s[tli1]|S[Il1i]|5[lI1])[.,]?$/.test(w.t) && /^no\.?$/i.test(n.t)) w.t = 'Sl.'; if (hi >= 1 && /^sro\W?$/.test(w.t)) w.t = '\u0921\u093e\u0915'; if (i && /^[lI|]$/.test(w.t) && /^[a-z]{2,}/.test(n ? n.t : '') && /[a-z,.]$/.test(l[i - 1].t)) w.t = 'I'; }); });
    // "10.Director": the number and its text apart
    ls.forEach(function (l) { var m = /^(\(?\d{1,2}[.)])([A-Z][A-Za-z]{2,}\W*|PPS\/?)$/.exec(l[0].t); if (m) l[0].t = m[1] + ' ' + m[2]; });
    // a lone figure that breaks the count of its column
    var C = T.filter(function (w) { return /^\d{1,2}$/.test(w.t); }).sort(function (a, b) { return a.y0 - b.y0; }); C.forEach(function (w) { var s = C.filter(function (o) { return Math.abs((o.x0 + o.x1) - (w.x0 + w.x1)) < 1.6 * h; }), i = s.indexOf(w); if (i > 1 && i < s.length - 2 && +s[i - 1].t + 2 === +s[i + 1].t && +s[i + 2].t === +s[i + 1].t + 1 && +s[i - 2].t === +s[i - 1].t - 1) w.t = String(+s[i - 1].t + 1); });
    var M = []; ls.forEach(function (l) { var w = l[0], m = /^([(\[]?)([0-9lIiJoOtTSsZzBgqa]{1,2})([.)]{1,2})$/.exec(w.t); if (l[1] && l[1].t === 'am' && /^\(?\d{1,2}[.)]$/.test(w.t)) { l[1].t = 'I am'; return; } if (/^[Il1|]$/.test(w.t) && l[1] && /^(am|have|had|has|do|did|was|will|would|shall|should|may|can|could|hereby|hope|wish|take|find|feel|thank|request|congratulate|also|certify|declare|agree|undertake|understand|solemnly|further|authori[sz]e|confirm)$/.test(l[1].t)) { w.t = 'I'; return; } if (!m && l[1] && l[1].x0 - w.x1 < 3 * h) m = /^(\(?)(\d{1,2}|[lIiJtSZB])(,?)$/.exec(w.t); if (m) M.push({ w: w, a: m[1], n: /^\d+$/.test(m[2]) ? +m[2] : NaN, z: m[3] || '.', x: w.x0 }); });
    M.forEach(function (c, i) { var side = M.filter(function (q) { return q !== c && Math.abs(q.x - c.x) < 1.2 * h && q.a === c.a; }), a = side.filter(function (q) { return M.indexOf(q) < i; }).pop(), b = side.filter(function (q) { return M.indexOf(q) > i; })[0], v = a && a.n === a.n ? a.n + 1 : b && b.n > 1 ? b.n - 1 : 0;
      if (!v || c.n === v) return; if (a && b && b.n === v + 1 || c.n !== c.n && (a && a.n === v - 1 || b && b.n === v + 1)) { c.n = v; c.w.t = c.a + v + (/[.)]/.test(c.z) ? c.z : '.'); } });
  }
  function layRead(P, r, k, U) {
    var T = r.words.map(function (w) { return { t: w.t, c: w.c, x0: w.x0, x1: w.x1, y0: w.y0, y1: w.y1, b: w.b, u: w.u, ln: w.ln }; }), h = r.h, mid = function (w) { return (w.y0 + w.y1) / 2; };
    var S = P.runs.length > 20 ? onto(stored(P), T) : null, inside = function (x, y, c) { return x > c.x0 && x < c.x1 && y > c.y0 && y < c.y1; };
    var say = function (ws) { return ws.map(function (w) { return w.t; }).join(' '); }, q = function (ws) { return ws.length ? ws.reduce(function (n, w) { return n + good(w.t, U) + (w.c == null ? 0 : w.c / 60); }, 0) / ws.length : -9; }, by = function (a, b) { return Math.abs(a.y - b.y) > 0.5 * h ? a.y - b.y : a.x0 - b.x0; };
    // doubtful table cells: the readings vote
    (r.again || []).forEach(function (g) {
      var c = g.c, dy = r.slope * ((c.x0 + c.x1) / 2 - r.W / 2), box = { x0: c.x0, x1: c.x1, y0: c.y0 - dy, y1: c.y1 - dy }, t0 = T.filter(function (w) { return inside((w.x0 + w.x1) / 2, mid(w), box); }), s0 = (S || []).filter(function (w) { return inside((w.x0 + w.x1) / 2, w.y, box); }).sort(by), ln = (r.ln = (r.ln || 1e5) + 50);
      var N = {}, add = function (ws, v) { if (!ws.length) return; var t = fig(say(ws)).replace(/^[.,\-\/()]+|[.,\-()]+$/g, ''), d = t.replace(/[^\d]/g, ''); if (!d || !/^(?:\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d+)?(?:\/-?|%)?$/.test(t)) return; t = t.replace(/\/-?$/, '/-'); N[t] = (N[t] || 0) + v; };
      var txt = [t0, g.a, g.n || [], s0].map(say), let_ = function (t) { return (t.match(/[A-Za-z\u0900-\u097f]/g) || []).length; }, numb = g.n && txt.filter(Boolean).filter(function (t) { return let_(fig(t)) < 2 && let_(t) < 4 || NUMB.test(t); }).length >= 2;
      if (numb) {
        var cf = function (ws) { return ws.length ? ws.reduce(function (n, w) { return n + (w.c || 0); }, 0) / ws.length / 100 : 0; }; add(t0, 0.5 + cf(t0)); add(g.a, 0.6 + cf(g.a)); add(g.n, 0.6 + cf(g.n)); add(s0, 0.95);
        var b = Object.keys(N).sort(function (x, y) { return N[y] - N[x] || y.length - x.length; })[0];
        if (b) { var all = [g.n, g.a, t0].filter(function (w) { return w.length; })[0] || [], x0 = all.length ? Math.min.apply(null, all.map(function (w) { return w.x0; })) : s0[0].x0, x1 = all.length ? Math.max.apply(null, all.map(function (w) { return w.x1; })) : s0[s0.length - 1].x1, y1 = all.length ? midOf(all.map(function (w) { return w.y1; })) : s0[0].y + 0.4 * h; T = T.filter(function (w) { return t0.indexOf(w) < 0; }); T.push({ t: b, c: 90, x0: x0, x1: x1, y0: y1 - 0.8 * h, y1: y1, ln: ln, sure: 1 }); if (S) S = S.filter(function (w) { return s0.indexOf(w) < 0; }); return; }
      }
      if (g.a.length && (!t0.length || q(g.a) > q(t0) + 0.15)) {
        // a word that only the first reading has stays
        var keep = t0.filter(function (w) { return w.c >= 55 && bare(w.t).length > 3 && !g.a.some(function (a) { return Math.abs(mid(a) - mid(w)) < 0.6 * h && Math.min(a.x1, w.x1) - Math.max(a.x0, w.x0) > 0.25 * (w.x1 - w.x0); }); });
        T = T.filter(function (w) { return t0.indexOf(w) < 0; }); keep.forEach(function (w) { var n = g.a.filter(function (a) { return Math.abs(mid(a) - mid(w)) < 0.45 * h; })[0]; w.ln = ++ln; if (n) { w.y0 = n.y0; w.y1 = n.y1; } T.push(w); }); ln++; g.a.forEach(function (w, i) { var near = i && Math.abs(mid(w) - mid(g.a[i - 1])) > 0.5 * h; if (near) ln++; w.ln = ln; w.b = t0.length ? t0.filter(function (z) { return z.b; }).length > t0.length / 2 : false; T.push(w); }); }
    });
    // word by word against the stored words
    if (S) {
      var used = [], rows = {}; T.forEach(function (w) { var k = Math.round(mid(w) / h); (rows[k] = rows[k] || []).push(w); });
      S.forEach(function (s, i) {
        var k = Math.round(s.y / h), c = [].concat(rows[k - 1] || [], rows[k] || [], rows[k + 1] || []).filter(function (w) { return Math.abs(mid(w) - s.y) < 0.62 * h && Math.min(w.x1, s.x1) - Math.max(w.x0, s.x0) > 0.35 * Math.min(w.x1 - w.x0, s.x1 - s.x0); });
        c.forEach(function (w) { (w.s = w.s || []).push(s); }); s.w = c;
      });
      T.forEach(function (w) {
        if (w.sure || !w.s) return; var s = w.s.sort(function (a, b) { return a.x0 - b.x0; }), t = s.map(function (x) { return x.t; }).join(' ');
        if (s.length === 1 && s[0].w.length > 1) { // two pieces here, one word there
          var g = s[0].w.slice().sort(function (a, b) { return a.x0 - b.x0; }); if (g[0] === w && bare(say(g)) === bare(t) && good(t, U) >= 1.2) { w.t = t; w.x1 = g[g.length - 1].x1; g.slice(1).forEach(function (z) { z.out = 1; }); } return;
        }
        if (bare(t) === bare(w.t) || s.some(function (x) { return x.w.length > 1; })) return;
        var a = good(w.t, U) + w.c / 70 + 0.3, b = s.reduce(function (n, x) { return n + good(x.t, U); }, 0) / s.length + 0.9; if (b > a + 0.25 && bare(t).length >= 0.6 * bare(w.t).length) w.t = t;
      });
      // stored words where nothing was read, on a line that was read
      var miss = S.filter(function (s) { return !s.w.length && (good(s.t, U) >= 2.4 || /^\(?\d{1,2}[.)]$|^\(?[a-z][.)]$|^\(?[ivx]{1,4}[.)]$/.test(s.t) || /^[\u2022\u25cf]$/.test(s.t)); });
      miss.forEach(function (s) {
        var l = T.filter(function (w) { return !w.out && Math.abs(mid(w) - s.y) < 0.45 * h; }); if (!l.length) return; if ((r.pics || []).some(function (b) { return inside((s.x0 + s.x1) / 2, s.y, b); })) return;
        if (l.some(function (w) { return Math.min(w.x1, s.x1) - Math.max(w.x0, s.x0) > 0.2 * (s.x1 - s.x0); })) return;
        var n = l.sort(function (a, b) { return Math.abs(a.x0 - s.x0) - Math.abs(b.x0 - s.x0); })[0]; T.push({ t: s.t, c: 75, x0: s.x0, x1: s.x1, y0: n.y0, y1: n.y1, b: n.b, ln: n.ln, add: 1 });
      });
    }
    T = T.filter(function (w) { return !w.out && !(w.c < 35 && good(w.t, U) < 1); });
    T.forEach(function (w) { if (!w.sure) w.t = mend(w.t, U); });
    signs(T, h);
    if (poor(T, r, U)) return false;
    // lines, the font and the sizes
    var L = {}; T.forEach(function (w) { (L[w.ln] = L[w.ln] || []).push(w); }); var ls = Object.keys(L).map(function (n) { return L[n].sort(function (a, b) { return a.x0 - b.x0; }); });
    var long = T.filter(function (w) { return w.c >= 70 && /^[A-Za-z]{4,}$/.test(w.t); }), best = null, res = [];
    Object.keys(LW).forEach(function (f) { var a = []; long.forEach(function (w) { var z = wide1(w.t, w.b && LB[f] || LW[f]); if (z) a.push((w.x1 - w.x0) / (z - 0.08)); }); if (a.length < 12) return; var m = midOf(a), e = midOf(a.map(function (x) { return Math.abs(x / m - 1); })); res.push({ f: f, e: e * (/^(arial|times)$/.test(f) ? 0.88 : /calibri|cambria|verdana|bookman/.test(f) ? 0.96 : 1), m: m }); });
    res.sort(function (a, b) { return a.e - b.e; }); best = res[0] || { f: 'times', m: 0 }; r.fonts = res.slice(0, 3);
    var F = { n: best.f, alt: '', b: false, i: false, w: {}, sym: false }, sz = [], body = 0;
    ls.forEach(function (l) { var a = l.filter(function (w) { return /^[A-Za-z]{3,}$/.test(w.t); }).map(function (w) { return (w.x1 - w.x0) / (wide1(w.t, w.b && LB[best.f] || LW[best.f]) - 0.08); }); l.z = a.length ? midOf(a) : 0; l.nz = a.reduce(function (n) { return n + 1; }, 0); if (l.z) for (var i = 0; i < l.length; i++) sz.push(l.z); });
    body = midOf(sz) || h * 1.15; var half = function (x) { return Math.max(6, Math.round(x / k * 2) / 2); };
    var runs = [];
    ls.forEach(function (l) {
      var z = l.nz >= 2 && Math.abs(l.z / body - 1) > 0.11 ? l.z : l.nz && Math.abs(l.z / body - 1) > 0.25 ? l.z : body, s = half(z), bs = l.filter(function (w) { return !/[gjpqyQ,;()\[\]{}\/@_]/.test(w.t) && /[A-Za-z0-9]/.test(w.t); }), y = midOf((bs.length ? bs : l).map(function (w) { return bs.length ? w.y1 : w.y1 - 0.2 * h; })) / k;
      l.forEach(function (w) { var x0 = w.x0 / k, x1 = w.x1 / k, cx = []; for (var i = 0; i < w.t.length; i++) cx.push(x0 + (x1 - x0) * i / w.t.length); runs.push({ x0: x0, x1: x1, y: y, s: s, f: F, c: '#000000', t: w.t, cx: cx, b: !!w.b, i: false, o: 2, pre: 1, post: 1, u: w.u || undefined }); });
    });
    P.H_ = r.H.map(function (a) { return { y: a.y / k, x0: a.x0 / k, x1: a.x1 / k, w: Math.min(1.5, a.w / k), c: '#000000' }; }); P.V_ = r.V.map(function (a) { return { x: a.x / k, y0: a.y0 / k, y1: a.y1 / k, w: Math.min(1.5, a.w / k), c: '#000000' }; });
    P.runs = runs; P.fills = []; P.art = []; P.links = []; P.pics = []; P.gone = []; P.dia = 0; P.ocr = 1; P.own_ = 1;
    P.add = (r.pics || []).map(function (b) { return { cv: b.cv, x0: b.x0 / k, x1: b.x1 / k, y0: b.y0 / k, y1: b.y1 / k }; });
    P.vis = runs.reduce(function (n, w) { return n + w.t.length; }, 0); P.inv = 0; return true;
  }
  // blank forms with boxes and dotted lines, and prints too faint to read: such a page is shown as it is, as a picture
  function poor(T, r, U) {
    var a = T.filter(function (w) { return bare(w.t).length > 2 && !/\d/.test(w.t); }), bad = a.filter(function (w) { return good(w.t, U) < 1; }).length / (a.length || 1), low = r.words.filter(function (w) { return w.c < 60; }).length / (r.words.length || 1), C = r.cells || [], n = C.length;
    var e = C.filter(function (c) { return !T.some(function (w) { var x = (w.x0 + w.x1) / 2, y = (w.y0 + w.y1) / 2; return x >= c.x0 && x <= c.x1 && y >= c.y0 && y <= c.y1; }); }).length; r.poor = [T.length, n, e, Math.round(bad * 100), Math.round(low * 100)];
    var dots = T.filter(function (w) { return /[.\u2026_]{5,}|([^\d.\u2026_*\-])\1{3,}/.test(w.t); }).length; r.poor.push(dots);   // lines to be filled in
    if (dots >= 4 && (n >= 20 && e >= 0.6 * n || dots >= 12)) return true;
    return bad >= 0.3 || low >= 0.45 || bad >= 0.2 && low >= 0.24 || n >= 30 && (e >= 0.6 * n && T.length < 4 * n || T.length < 1.5 * n && bad >= 0.2);
  }
  // how surely a page was read: the share of its words that are known, and their number
  function surely(r, U) { var a = r.words.filter(function (w) { return bare(w.t).length > 2; }), n = a.filter(function (w) { return w.c >= 72 && good(w.t, U) >= 1.5; }).length; return { n: a.length, sure: a.length ? n / a.length : 0 }; }
  // a sheet of paper with print on it; covers, photographs and screens stay pictures
  function paper(c) {
    var d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, n = 0, w = 0, k = 0; for (var i = 0; i < d.length; i += 4 * 97) { var a = Math.max(d[i], d[i + 1], d[i + 2]), b = Math.min(d[i], d[i + 1], d[i + 2]); n++; if (b > 175 && a - b < 48) w++; if (a - b > 90) k++; }
    return w / n > 0.74 && k / n < 0.06;
  }
  function reread(P) {
    return reread1(P).then(function (ok) { if (!ok) P.pics.forEach(function (f) { if (!f.o.v) f.o = { v: 1, alt: '' }; }); return ok; });   // drawing the page let its pictures go: they are drawn anew
  }
  function reread1(P) {
    var X = W.RLScanX; if (!X || !X.marks) return Promise.resolve(false);
    var k = Math.min(4, 2200 / P.W), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = Math.round(P.W * k); c.height = Math.round(P.H * k); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    return P.pg.render({ canvasContext: x, viewport: P.pg.getViewport({ scale: k, rotation: P.rot }), annotationMode: 0 }).promise.then(function () { if (!paper(c)) return null; return Promise.all([X.marks(c, null, P), dict()]); }).then(function (z) {
      if (!z) return false;
      var v = surely(z[0], z[1]); P.read = v; if (P.inv >= 40 ? v.n < 12 || v.sure < 0.5 : v.n < (v.sure >= 0.9 ? 15 : 45) || v.sure < 0.78) return false; return layRead(P, z[0], k, z[1]);
    }).catch(function (e) { P.readErr = String(e && e.stack || e); return false; });
  }

  // words drawn as shapes among typed ones: each row is put on a clean sheet by itself, read there, and set back where it stands
  function shapes(P) {
    var X = W.RLScanX, L = P.outl, typed = P.runs.filter(function (r) { return r.t.trim(); }); if (!X || !X.marks) return Promise.resolve(false);
    // a name plate or emblem stays one picture, with the words in it
    P.pics.forEach(function (f) { if (!f.o.v || !f.o.n) return; var I = L.filter(function (l) { var X = (l.x0 + l.x1) / 2, Y = (l.y0 + l.y1) / 2; return X > f.x0 && X < f.x1 && Y > f.y0 && Y < f.y1; }); if (I.reduce(function (n, l) { return n + l.n; }, 0) < 0.7 * f.o.n || I.some(function (l) { return l.y1 - l.y0 > 17; })) { f.o.stay = 1; L = L.filter(function (l) { return I.indexOf(l) < 0; }); } });
    if (!L.length) return Promise.resolve(false);
    if (P.vis < 40 && L.length >= 6) return reread1(P).then(function (ok) {
      if (!ok) { P.runs = []; P.H_ = []; P.V_ = []; P.fills = []; P.links = []; P.add = null; P.own_ = 1; P.pics = [{ o: { v: 1, alt: '' }, x0: 0, x1: P.W, y0: 0, y1: P.H, clip: [0, 0, P.W, P.H], mx: 1500 }]; }   // not read surely: the page as it is printed
      return ok; });
    var k = 4, ox = (P.ox || 0) + (P.dx || 0), c = document.createElement('canvas'), x = c.getContext('2d'), g = document.createElement('canvas'), y = g.getContext('2d'); c.width = Math.round(P.W * k); c.height = Math.round(P.H * k); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    return P.pg.render({ canvasContext: x, viewport: P.pg.getViewport({ scale: k, rotation: P.rot }), annotationMode: 0 }).promise.then(function () {
      // the ruling lines are known: a letter that touches one is read right without it
      var on = function (a, b) { var f = P.fills.filter(function (f) { return a > f.x0 && a < f.x1 && b > f.y0 && b < f.y1; }).pop(); return f && Math.min.apply(null, rgb(f.c)) > 150 ? f.c : '#fff'; };
      P.V_.forEach(function (v) { if (v.y1 - v.y0 < 9 || v.w > 3) return; var w = (v.w || 0.6) * k + 1; x.fillStyle = on(v.x + 1.5, (v.y0 + v.y1) / 2); x.fillRect((v.x - ox) * k - w / 2, v.y0 * k, w, (v.y1 - v.y0) * k); });
      var h = 40; L.forEach(function (l) { l.at = h; h += Math.ceil((l.y1 - l.y0 + 14) * k); }); g.width = Math.max(1200, Math.ceil(Math.max.apply(null, L.map(function (l) { return l.x1 - l.x0; })) * k) + 160); g.height = h + 40; y.fillStyle = '#fff'; y.fillRect(0, 0, g.width, g.height);
      L.forEach(function (l) { var w = (l.x1 - l.x0 + 2) * k, e = (l.y1 - l.y0 + 2) * k; y.drawImage(c, (l.x0 - ox - 1) * k, (l.y0 - 1) * k, w, e, 80, l.at, w, e); }); c.width = c.height = 1;
      return Promise.all([X.marks(g, null, P), dict()]); }).then(function (z) {
      var U = z[1], F = null, N = {}, n = 0, got = []; typed.forEach(function (r) { var q = r.f.n; (N[q] = N[q] || { f: r.f, n: 0 }).n += r.t.length; if (!F || N[q].n > F.n) F = N[q]; });
      var body = +major(typed, function (r) { return r1(r.s); }) || 11, f = F ? F.f : { n: 'Times New Roman', alt: '', b: false, i: false, w: {}, sym: false };
      L.forEach(function (l) {
        var bot = l.at + (l.y1 - l.y0 + 2) * k, w = z[0].words.filter(function (w) { var m = (w.y0 + w.y1) / 2; return m > l.at - 8 && m < bot + 8; }).sort(function (a, b) { return a.x0 - b.x0; }), put = function (v) { return (v - 80) / k + l.x0 - 1; };
        var wd = w.reduce(function (n, w) { return n + w.x1 - w.x0; }, 0), bad = w.reduce(function (n, w) { return n + (w.c < 45 && good(w.t, U) < 1.2 ? w.x1 - w.x0 : 0); }, 0), none = !typed.some(function (r) { return Math.abs(r.y - (l.y0 + l.y1) / 2 - 0.3 * r.s) < 0.6 * r.s && Math.min(r.x1, l.x1) - Math.max(r.x0, l.x0) > 0.35 * (l.x1 - l.x0); });
        if (none && (wd < 0.45 * (l.x1 - l.x0) * k || bad > 0.3 * wd)) { P.pics = P.pics.filter(function (f) { return !(f.o.v && Math.min(f.x1, l.x1) - Math.max(f.x0, l.x0) > 0.6 * (f.x1 - f.x0) && Math.min(f.y1, l.y1) - Math.max(f.y0, l.y0) > 0.5 * (f.y1 - f.y0)); }); P.pics.push({ o: { v: 1, alt: '', row: 1 }, x0: l.x0 - 1, x1: l.x1 + 1, y0: l.y0 - 1.5, y1: l.y1 + 1.5, clip: [0, 0, P.W, P.H] }); P.kept = (P.kept || 0) + 1; return; }
        w = w.filter(function (w) { var a = put(w.x0), b = put(w.x1); return !typed.some(function (r) { return Math.abs(r.y - (l.y0 + l.y1) / 2 - 0.3 * r.s) < 0.4 * r.s && Math.min(r.x1, b) - Math.max(r.x0, a) > 0.35 * (b - a); }); });
        if (!w.length) return; var flat = w.filter(function (w) { return !/[gjpqyQ,;()\[\]{}\/@_|]/.test(w.t) && /[A-Za-z0-9]/.test(w.t); }), by = flat.length ? (midOf(flat.map(function (w) { return w.y1; })) - l.at) / k + l.y0 - 1 : l.y1 - 0.2 * (l.y1 - l.y0);
        var hs = flat.filter(function (w) { return /[A-Z0-9bdfhkl]/.test(w.t); }).map(function (w) { return (w.y1 - w.y0) / k / 0.71; }), s = hs.length ? midOf(hs) : body; if (Math.abs(s / body - 1) < 0.17) s = body; else s = Math.max(6, Math.round(2 * s) / 2);
        // it may stand in one line with typed words
        typed.some(function (r) { if (Math.abs(r.y - by) < 0.3 * r.s) { by = r.y; return true; } return false; });
        w.forEach(function (w) { var t = mend(w.t, U), a = put(w.x0), b = put(w.x1), cx = []; if (/^[cosuvwxzi]{2,4}$/i.test(t) && t !== t.toUpperCase() && !(U.u[t.toLowerCase()] > 8) && (w.y1 - w.y0) / k > 0.64 * s) t = t.toUpperCase(); for (var i = 0; i < t.length; i++) cx.push(a + (b - a) * i / t.length); P.runs.push({ x0: a, x1: b, y: by, s: s, f: f, c: '#000000', t: t, cx: cx, b: !!(l.fs || w.b), i: false, o: 2, pre: 1, post: 1 }); n += t.length; }); got.push(l);
      });
      P.vis += n; P.pics = P.pics.filter(function (f) { if (!f.o.v || f.o.alt != null || !f.o.n || f.o.stay) return true; var q = 0; L.forEach(function (l) { var X = (l.x0 + l.x1) / 2, Y = (l.y0 + l.y1) / 2; if (X > f.x0 && X < f.x1 && Y > f.y0 && Y < f.y1) q += l.n; }); return q < 0.7 * f.o.n; }); P.shp = got.length; return n > 0;
    }).catch(function (e) { P.readErr = String(e && e.stack || e); return false; });
  }

  /* ---- the whole document ---- */
  function join(pages, D) { // what a page break cut in two is put together again
    var out = [];
    pages.forEach(function (bs) {
      var a = out[out.length - 1], b = bs[0];
      if (a && b) {
        if (a.k === 't' && b.k === 't' && a.g.nc === b.g.nc && a.g.xs.every(function (x, i) { return Math.abs(x - b.g.xs[i]) < 5; })) {
          var A = a.g, B = b.g, tx = function (r) { return r.map(function (c) { return c.text; }).join('|').replace(/\s+/g, ' '); }, rows = B.rows.slice(), k = 0;
          while (k < A.head && rows[k] && tx(rows[k]) === tx(A.rows[k])) k++; if (!k) while (k < 3 && k < rows.length - 1 && A.rows[k] && rows[k].filter(function (c) { return c.text; }).length > 1 && tx(rows[k]).length > 12 && tx(rows[k]) === tx(A.rows[k])) k++;
          // the heading stood under a title on the first page
          for (var s0 = 1; !k && s0 < 4 && A.rows[s0]; s0++) if (rows.length > 1 && rows[0].filter(function (c) { return c.text; }).length > 1 && tx(rows[0]).replace(/[^A-Za-z\u0900-\u097f]/g, '').length > 11 && tx(rows[0]) === tx(A.rows[s0])) { k = 1; while (k < 3 && k < rows.length - 1 && A.rows[s0 + k] && s0 + k < 5 && tx(rows[k]).length > 3 && tx(rows[k]) === tx(A.rows[s0 + k])) k++; }
          rows = rows.slice(k); var l = A.rows[A.rows.length - 1], f = rows[0];
          if (f && l && l.length === f.length && f.every(function (c) { return c.rs === 1; }) && l.every(function (c) { return c.rs === 1; }) && f.some(function (c, i) { return !c.text && l[i].text; }) && f.every(function (c, i) { return !c.text || (l[i].text && (/^[a-z(,;&]/.test(c.text) || !/[.;:!?]$/.test(l[i].text)) && !/^(\(?[ivx\d]+[.)])/.test(c.text)); }) && f.some(function (c) { return /^[a-z]/.test(c.text); })) {
            f.forEach(function (c, i) { if (c.text) { l[i].h += ' ' + c.h; l[i].text += ' ' + c.text; } }); rows = rows.slice(1);
          }
          var sh = A.rows.length; rows.forEach(function (r, i) { r.forEach(function (c) { c.r = sh + i; A.cells.push(c); }); A.rows.push(r); }); bs = bs.slice(1);
        } else if (a.k === 'p' && b.k === 'p' && !b.mark && !a.toc && !b.toc && a.a === '' && b.a === '' && Math.abs(a.s - b.s) < 0.5 && a.end.bold === b.ls[0].bold && a.end.segs.length === 1 && b.ls[0].segs.length === 1 && a.R - a.end.x1 < first(b.ls[0]) + 0.3 * a.s && (!/[.:;!?]$/.test(a.end.t) || /^[a-z]/.test(b.t)) && Math.abs(b.ls[b.ls.length > 1 ? 1 : 0].x0 - a.cx) < 1.5 * a.s) {
          var z = a.sp[a.sp.length - 1]; if (!/\s$/.test(z.t)) z.t += ' '; a.sp = a.sp.concat(b.sp); a.t += ' ' + b.t; a.ls = a.ls.concat(b.ls); a.end = b.end; bs = bs.slice(1);
        } else if (b.k === 'p') { b.pre = Math.max(b.pre, b.s > D.s * 1.12 ? 1.6 : 0.6); b.keep = 1; }
      }
      out = out.concat(bs);
    });
    return out;
  }
  function read(pdf, lib, onPage, opt) {
    opt = opt || {};
    var fonts = {}, pages = [], reads = 0, p = Promise.resolve();
    for (var n = 1; n <= pdf.numPages; n++) (function (n) { p = p.then(function () { return pdf.getPage(n); }).then(function (pg) { return collect(pg, lib, fonts).then(function (P) { P.pg = pg; pages.push(P); }); }); })(n);
    return p.then(function () {
      var inv = 0, vis = 0, thin = 0; pages.forEach(function (P) { inv += P.inv; vis += P.vis; if (P.vis < 40) thin++; });
      if (!opt.scan && (inv > vis * 0.3 || thin / pages.length >= 0.5)) { pages.forEach(function (P) { P.pg.cleanup(); }); return null; }   // a scan, or a scan with its words hidden behind it
      // scanned pages among the typed ones are read by the app's own reader
      var S = pages.filter(function (P) { var big = P.full || P.pics.some(function (f) { return (f.x1 - f.x0) * (f.y1 - f.y0) > 0.5 * P.W * P.H; }); return big && (P.inv >= 40 && P.inv > P.vis || P.vis + P.inv < 40); }), q0 = Promise.resolve();
      S.forEach(function (P, i) { q0 = q0.then(function () { if (onPage) onPage(i + 1, S.length, 'scan'); return reread(P); }).then(function (ok) { if (ok) reads++; }); });
      pages.filter(function (P) { return P.outl && S.indexOf(P) < 0; }).forEach(function (P) { q0 = q0.then(function () { if (onPage) onPage(pages.indexOf(P) + 1, pages.length, 'scan'); return shapes(P); }).then(function (ok) { if (ok) reads++; }); });
      return q0.then(function () {
      pages = halves(pages); dropRunning(pages);
      var q = Promise.resolve(); pages.forEach(function (P, i) { q = q.then(function () { if (onPage) onPage(i + 1, pages.length); return pictures(P, P.skip, !i && pages.length > 2); }).then(function (m) { P.imgs = m; P.pg.cleanup(); }); });
      return q.then(function () {
        var n0 = pages.length; pages = newspaper(pages); margins(pages);
        var all = [], D = { c: '#000000' }; pages.forEach(function (P) { all = all.concat(P.runs); });
        D.s = +major(all, function (r) { return r1(r.s); }) || 11; D.fam = major(all, function (r) { var f = family(r.f); return f === '-' ? null : f; }) || 'Arial,Helvetica,sans-serif'; D.c = major(all, function (r) { return pale(r.c) ? null : r.c; }) || '#000000';
        // pages turned on their side or of another size among the rest have edges of their own
        var wg = {}, wk = function (P) { return Math.round(P.W / 40); }; pages.forEach(function (P) { P.ls0 = lines(P.runs, []); var k = wk(P); wg[k] = (wg[k] || 0) + P.ls0.filter(function (l) { return l.t.length > 25; }).length; }); var wm = Object.keys(wg).sort(function (a, b) { return wg[b] - wg[a]; })[0], odd = {};
        // the left and right edges of the text, and the middle of the page
        var xl = [], xr = [], ls = []; pages.forEach(function (P) { var k = wk(P), far = !P.col && Math.abs(k - wm) > 0 && Math.abs(P.W - (pages.filter(function (q) { return wk(q) == wm; })[0] || P).W) > 25; P.ls0.forEach(function (l) { ls.push(l); if (l.t.length > 25) { if (far) { odd[k] = odd[k] || { l: [], r: [], P: [] }; if (odd[k].P.indexOf(P) < 0) odd[k].P.push(P); odd[k].l.push(l.x0); odd[k].r.push(l.x1); } else { xl.push(l.x0); xr.push(l.x1); } } }); });
        xl.sort(function (a, b) { return a - b; }); xr.sort(function (a, b) { return a - b; });
        var W0 = pages[0].W, mode = function (a, lo) { var m = {}, b = null; a.forEach(function (x) { var k = Math.round(x / 2) * 2; m[k] = (m[k] || 0) + 1; }); Object.keys(m).map(Number).sort(function (x, y) { return lo ? x - y : y - x; }).forEach(function (k) { if (m[k] >= Math.max(2, a.length * 0.06) && b == null) b = k; }); return b; };
        var ml = mode(xl, true), mr = mode(xr, false); D.L = ml != null ? ml : xl.length ? xl[Math.floor(xl.length * 0.1)] : W0 * 0.12; D.R = Math.max(mr != null ? mr : 0, xr.length ? xr[Math.floor(xr.length * 0.94)] : W0 * 0.88); if (D.R - D.L < W0 * 0.35) { D.L = W0 * 0.12; D.R = W0 * 0.88; }
        Object.keys(odd).forEach(function (k) { var o = odd[k], up = function (a, b) { return a - b; }; if (o.l.length < 4) return; o.l.sort(up); o.r.sort(up); var w = o.P[0].W, a = mode(o.l, true), b = mode(o.r, false); if (a == null) a = o.l[Math.floor(o.l.length * 0.1)]; b = Math.max(b || 0, o.r[Math.floor(o.r.length * 0.94)]); if (b - a < w * 0.35) return; pages.forEach(function (P) { if (wk(P) == k && !P.col) { P.col = [a, b]; P.own = 1; } }); });
        D.C = (D.L + D.R) / 2; D.M = pages.some(function (P) { return Math.abs(P.W - W0) > 2; }) ? 0 : W0 / 2;
        var exactL = xl.filter(function (x) { return Math.abs(x - D.L) < 3; }); if (exactL.length) D.L = Math.min.apply(null, exactL);
        var pr = []; pages.forEach(function (P) { for (var i = 1; i < P.ls0.length; i++) { var a = P.ls0[i - 1], b = P.ls0[i], d = (b.y - a.y) / a.s; if (Math.abs(a.s - b.s) < 0.5 && Math.abs(a.s - D.s) < 0.6 && a.x1 > D.R - 60 && !b.mark && !a.toc && d > 0.9 && d < 2.8) pr.push(d); } }); pr.sort(function (a, b) { return a - b; }); D.lp = pr.length > 2 ? Math.max(1.05, pr[Math.floor(pr.length / 2)]) : 1.25;
        var bl = pages.map(function (P) { var bs = beside(page(P, D), P); if (P.ocr) bs.forEach(function (b) { b.oc = 1; }); return bs; }), J = 0, N = 0;
        if (pages.length > 4) { var pc = {}; var atE = function (P, m) { return m.src && m.y0 != null && (m.y1 < 0.2 * P.H || m.y0 > 0.8 * P.H); }; bl.forEach(function (bs, i) { var z = {}; bs.forEach(function (b) { if (b.k === 'i') b.w.m.forEach(function (m) { if (atE(pages[i], m) && !z[m.src]) { z[m.src] = 1; pc[m.src] = (pc[m.src] || 0) + 1; } }); }); });
          bl.forEach(function (bs, i) { for (var j = bs.length - 1; j >= 0; j--) if (bs[j].k === 'i') { var b = bs[j], m2 = b.w.m.filter(function (m) { return !(atE(pages[i], m) && pc[m.src] >= Math.max(4, 0.35 * pages.length)); }); if (m2.length < b.w.m.length) { if (!m2.length) bs.splice(j, 1); else b.w.m = m2; } } }); }
        D.pix = {}; return hindi(pages, bl, D).then(function () {
        var see = function (bs) { bs.forEach(function (b) { if (b.k === 'p') { if (b.just) J++; if (b.rag) N++; } if (b.k === 'b') see(b.ps); }); }; bl.forEach(see); D.just = J > N;
        bl.forEach(function (bs) { bs.forEach(function (b) { if (b.k === 't') b.g.rows = rowsOf(b.g, D); }); });
        var blocks = join(bl, D), T = blocks.filter(function (b) { return b.k === 't' || b.k === 'c'; }).length, I = pages.reduce(function (a, P) { return a + P.imgs.length; }, 0);
        // headings, for the Jump to list
        var heads = blocks.filter(function (b) { return b.k === 'p' && !b.toc && !b.oc && b.t.length < 130 && b.ls.length < 4 && (b.s > D.s * 1.12 || b.a === 'center' && b.end.bold && /^(annex|append|form|chapter|part|section|schedule)/i.test(b.t)); });
        var main = heads.filter(function (b) { return /^((\d{1,2}|[IVXL]{1,5})[.)]?\s*[A-Z\u0900-\u097f]|(annex|append|form|chapter|part|section|schedule)[a-z]*\b)/i.test(b.t) && !/^\d+(?:[.)]|\s+)\d/.test(b.t) && !/^no\b/i.test(b.t); }), jump = '';
        if (main.length >= 3 && main.length <= 40) { main.forEach(function (b, i) { b.id = 'rlp' + (i + 1); }); jump = '<div data-rl-jump="c" hidden style="display:none">' + main.map(function (b) { return '<a href="#' + b.id + '">' + esc(b.t.length > 60 ? b.t.slice(0, 58).replace(/\s+\S*$/, '') + '\u2026' : b.t) + '</a>'; }).join(' ') + '</div>'; }
        var h = '<div data-rl-exact="1" data-rl-keepfmt="1" data-rl-pdf="1" style="font-family:' + D.fam.replace(/"/g, "'") + ' !important;line-height:1.5' + (inky(D.c) ? '' : ';color:' + D.c) + '">' + jump + html(blocks, D, D.L, D.R) + '</div>';
        // Hindi stored in the order it is drawn, with the short i sign before its letter, is put in reading order
        var tx = plain(blocks), all = (tx.match(/\u093f/g) || []).length, lead = (tx.match(/(^|[^\u0900-\u097f])\u093f/g) || []).length;
        if (lead && lead >= 0.15 * all) { var ord = function (t) { return t.replace(/\u093f([\u0915-\u0939\u0958-\u095f]\u093c?(?:\u094d[\u0915-\u0939\u0958-\u095f]\u093c?)*)/g, '$1\u093f'); }; h = ord(h); tx = ord(tx); }
        var quo = function (t) { return t.replace(/[\u2014\u2015]((?:(?![\u2014\u2015\u2016\u01c1]|<\/p>|<\/td>).){1,300}?)[\u2016\u01c1]/g, '\u201c$1\u201d'); }; if (/[\u2016\u01c1]/.test(tx)) { h = quo(h); tx = quo(tx); }
        if (D.pra) { h = h.replace(/>[^<]*[\u0942\u094c][^<]*</g, praFix); tx = praFix(tx); }
        if (D.coded) { var px = Object.keys(D.pix).length; if (px) h = h.replace(/[\ue000-\uefff]/g, function (c) { return D.pix[c] || c; }); tx = tx.replace(/[\ue000-\uefff]/g, function (c) { return D.pix[c] ? '' : c; }).replace(/[^\s\/()\[\]:;,"\u201c\u201d|=_]*[\u0900-\u097f][^\s\/()\[\]:;,"\u201c\u201d|=_]*/g, '').replace(/[ ]{2,}/g, ' '); }
        return { html: h, text: tx, slides: pages.filter(function (P) { return P.dia > 2; }).length, behind: pages.filter(function (P) { return P.full && P.runs.length > 12; }).length, pages: n0, scannedPages: thin, readPages: reads, tables: T, images: I, scanned: false, heads: heads.map(function (b) { return b.t; }), D: D };
        });
      });
      });
    });
  }
  // New PDFs, one after another, while the admin has the app open. Left alone: posts corrected by hand or already set
  // out, scans, and files that give fewer words than the post has now.
  var busy = 0;
  function words(t) { return (String(t || '').replace(/<[^>]+>/g, ' ').match(/[A-Za-z]{3,}|[\u0900-\u097F]{2,}/g) || []).length; }
  function fresh(h, list, extract) {
    if (busy || !h.pin || !h.endpoint) return; busy = 1;
    var KEY = 'rl_pdf_new', seen = {}; try { seen = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {}
    var mark = function (id) { seen[id] = 1; try { localStorage.setItem(KEY, JSON.stringify(seen)); } catch (e) {} };
    var post = function (b) { b.pin = h.pin; return fetch(h.endpoint, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(b) }).then(function (r) { return r.json(); }); };
    var get = function (q) { return fetch(h.endpoint + (h.endpoint.indexOf('?') < 0 ? '?' : '&') + q).then(function (r) { return r.json(); }); };
    list = list.filter(function (x) { return !seen[x.id]; }); if (!list.length) { busy = 0; return; }
    var one = function (x) {
      var id = x.id, q = encodeURIComponent(id);
      return get('ov=' + q).then(function (d) {
        var o = (d && d.override) || {}; if (words(o.html) || words(o.text)) return mark(id);
        return get('text=' + q).then(function (t) {
          if (!t || /data-rl-(exact|keepfmt|scan|design)/.test(t.html || '')) return t && mark(id);
          return post({ action: 'pdfFile', id: id }).then(function (f) {
            if (!f || !f.ok || !f.b64) return f && mark(id);
            return extract(f.b64).then(function (r) {
              if (!r || r.scanned || r.slides || r.behind || !/data-rl-pdf/.test(r.html)) return mark(id);
              var lat = /data-rl-asprinted/.test(r.html) ? function (x) { return String(x || '').replace(/[\u0900-\u097f]+/g, ' '); } : function (x) { return x; }, had = Math.max(words(lat(t.text)), words(lat(t.html))), got = words(r.html); if (had >= 25 && got < had * 0.85) return mark(id);
              return post({ action: 'putDoc', id: id, html: r.html, text: r.text }).then(function (s) { if (s && s.ok) { mark(id); try { h.saved(id, r); } catch (e) {} } });
            });
          });
        });
      }).catch(function () {});
    };
    post({ action: 'pdfxDone' }).then(function (r) {
      if (!r || !r.ok) return; var done = r.done || {}, p = Promise.resolve();
      list.forEach(function (x) { if (done[x.id]) mark(x.id); else p = p.then(function () { return one(x); }); }); return p;
    }).catch(function () {}).then(function () { busy = 0; });
  }
  W.RLPdfLay = { read: read, fresh: fresh, v: 1 };
})();
