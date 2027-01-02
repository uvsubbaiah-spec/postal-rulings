/* Postal Rulings: reads the original file of a ruling word by word and compares it with the post, for the check
   (rl-check.js), which fetches this file only when it is needed. One file for all four looks. It runs on the
   administrator's own device: a PDF with real text is read exactly; a scanned page is read by the same reader the
   app uses for scans. Nothing is saved here. */
(function (W, D) {
  'use strict';
  if (W.RLSource) return;
  var PDF = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
  var one = function (s) { return String(s || '').replace(/[\u200b\u200c\u200d\u2060\ufeff\u00ad]/g, '').replace(/[\s\u00a0]+/g, ' ').trim(); };
  var bare = function (s) { return String(s || '').replace(/[\s\u00a0\u200b-\u200d\u2060\ufeff\u00ad]+/g, ''); };
  var own = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  var med = function (a) { a = a.slice().sort(function (x, y) { return x - y; }); return a.length ? a[a.length >> 1] : 0; };

  // ══════════ Reading the file ══════════
  function pdfjs() {
    if (W.pdfjsLib) return Promise.resolve(W.pdfjsLib);
    var base = (W.RLPdfX && W.RLPdfX.base) || PDF;
    return new Promise(function (ok, no) { var s = D.createElement('script'); s.src = base + 'pdf.min.js'; s.onload = function () { try { W.pdfjsLib.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.js'; ok(W.pdfjsLib); } catch (e) { no(e); } }; s.onerror = function () { no(new Error('Could not load the PDF reader.')); }; D.head.appendChild(s); });
  }
  function bytes(b64) { var b = atob(b64), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  // Is the page a picture with, at most, a hidden text behind it?
  function pictured(ol, vp) {
    var O = W.pdfjsLib.OPS, M = [1, 0, 0, 1, 0, 0], st = [], big = 0, hid = 0, seen = 0;
    var mul = function (a, b) { return [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]]; };
    for (var i = 0; i < ol.fnArray.length; i++) { var f = ol.fnArray[i], a = ol.argsArray[i];
      if (f === O.save) st.push(M.slice()); else if (f === O.restore) M = st.pop() || [1, 0, 0, 1, 0, 0]; else if (f === O.transform) M = mul(M, a);
      else if (f === O.setTextRenderingMode) { hid = a[0] === 3 ? 1 : 0; } else if (f === O.showText) { if (hid) big = Math.max(big, 0.56); else seen++; }
      else if (f === O.paintImageXObject || f === O.paintJpegXObject || f === O.paintImageMaskXObject || f === O.paintInlineImageXObject) big = Math.max(big, Math.abs(M[0] * M[3] - M[1] * M[2]) / (vp.width * vp.height)); }
    return big > 0.55;
  }
  // The words of a page with real text
  function typed(tc, vp) {
    var L = [], T = W.pdfjsLib.Util.transform;
    tc.items.forEach(function (it) { if (!it.str || !it.str.trim()) return; var m = T(vp.transform, it.transform); if (Math.abs(m[1]) > Math.abs(m[0])) return; var h = Math.hypot(m[2], m[3]) || 10, o = { x: m[4], y: m[5], w: it.width, h: h, s: it.str }, ln = null;
      for (var k = L.length - 1; k >= 0 && k > L.length - 60; k--) if (Math.abs(L[k].y - o.y) <= 0.45 * Math.min(h, L[k].h) + 1) { ln = L[k]; break; } if (!ln) L.push(ln = { y: o.y, h: h, I: [] }); ln.I.push(o); ln.h = Math.max(ln.h, h); });
    // raised small letters (the th of 28th) belong to the line they stand on
    L = L.filter(function (a) {
      a.I = a.I.filter(function (o) { if (o.s.trim().length > 4) return true; var b = L.filter(function (l) { return l !== a && l.y > a.y && l.y - a.y < 0.75 * l.h && o.h < 0.85 * l.h && l.I.some(function (q) { return q.h > 1.15 * o.h && Math.abs(q.x + q.w - o.x) < 0.4 * q.h; }); })[0]; if (!b) return true; b.I.push(o); return false; });
      return a.I.length;
    });
    var out = [];
    L.sort(function (a, b) { return a.y - b.y; }).forEach(function (ln) {
      ln.I.sort(function (a, b) { return a.x - b.x; }); var ws = [], cur = null, end = 0; ws.y = ln.y;
      ln.I.forEach(function (it) { var n = it.s.length, cw = it.w / Math.max(1, n); if (cur && it.x - end > 0.16 * it.h) cur = null;
        for (var i = 0; i < n; i++) { var c = it.s[i], x = it.x + cw * i; if (/[\s\u00a0]/.test(c)) { cur = null; continue; } if (!cur) ws.push(cur = { t: '', x0: x, x1: x, y0: it.y - it.h * 0.85, y1: it.y + it.h * 0.25, c: 100 }); cur.t += c; cur.x1 = x + cw; } end = it.x + it.w; });
      if (ws.length) out.push(ws);
    });
    return out;
  }
  // The words of a page as rows, by where they stand on the paper (a scan reader gives columns one after the other)
  function rowsOf(L) {
    var all = []; L.forEach(function (l) { l.forEach(function (w) { if (w.t) all.push(w); }); }); var H = med(all.map(function (w) { return w.y1 - w.y0; })) || 10, R = [];
    L.map(function (l) { return l.filter(function (w) { return w.t; }); }).filter(function (l) { return l.length; }).map(function (l) { return { l: l, y: med(l.map(function (w) { return (w.y0 + w.y1) / 2; })), x0: l[0].x0, x1: l[l.length - 1].x1 }; }).sort(function (a, b) { return a.y - b.y; }).forEach(function (o) {
      var r = null; for (var k = R.length - 1; k >= 0 && k > R.length - 6; k--) if (Math.abs(R[k].y - o.y) < H * 0.55 && !R[k].P.some(function (p) { return Math.min(p.x1, o.x1) - Math.max(p.x0, o.x0) > H; })) { r = R[k]; break; }
      if (!r) R.push(r = { y: o.y, P: [] }); r.P.push(o); });
    return R.sort(function (a, b) { return a.y - b.y; }).map(function (r) { var W1 = []; r.P.forEach(function (p) { W1 = W1.concat(p.l); }); W1.sort(function (a, b) { return a.x0 - b.x0; }); return W1; });
  }
  var small = function (cv, w) { var k = Math.min(1, w / cv.width), c = D.createElement('canvas'); c.width = Math.round(cv.width * k); c.height = Math.round(cv.height * k); var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(cv, 0, 0, c.width, c.height); return { u: c.toDataURL('image/jpeg', 0.72), k: k, w: c.width, h: c.height }; };
  function scanned(cv, say) {
    if (!W.RLScanX || !W.RLScanX.words) return Promise.reject(new Error('This page has no reader for scans.'));
    return W.RLScanX.words(cv, function (st, p) { return say(/recogni/i.test(st) ? Math.round((p || 0) * 100) + '%' : ''); }).then(function (r) {
      return { cv: r.cv, L: r.lines.map(function (l) { return l.map(function (w) { return { t: one(w.text), c: w.confidence, x0: w.bbox.x0, x1: w.bbox.x1, y0: w.bbox.y0, y1: w.bbox.y1 }; }).filter(function (w) { return w.t; }); }).filter(function (l) { return l.length; }) }; });
  }
  // a sharp copy of a scanned page, small in memory, for a second look at doubtful words
  function sharp(cv) { return new Promise(function (ok) { var w = cv.width, h = cv.height; try { cv.toBlob(function (b) { ok(b ? { b: b, w: w, h: h } : null); }, 'image/jpeg', 0.86); } catch (x) { ok(null); } }); }
  function canvas(w, h) { var c = D.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); return c; }
  // o: { id, image, b64 or url, say(text) → false stops, pages: at most so many }
  function read(o) {
    var say = o.say || function () {}, P = [];
    if (o.image) return (o.blob ? Promise.resolve(o.blob) : fetch(o.url).then(function (r) { if (!r.ok) throw new Error('The picture could not be fetched.'); return r.blob(); })).then(function (b) { return createImageBitmap(b); }).then(function (bm) {
      var k = Math.max(1, Math.min(2.4, 2200 / bm.width)), cv = canvas(bm.width * k, bm.height * k); cv.getContext('2d').drawImage(bm, 0, 0, cv.width, cv.height); return scanned(cv, function (p) { return say('Reading the original picture ' + p); }); }).then(function (r) { return sharp(r.cv).then(function (hi) { return { pages: [{ n: 1, dig: false, L: r.L, R: rowsOf(r.L), w: r.cv.width, h: r.cv.height, pic: small(r.cv, 1100), hi: hi }], total: 1, scan: 1 }; }); });
    var data = o.b64 ? bytes(o.b64) : o.bytes, scans = 0;
    return pdfjs().then(function (lib) { return lib.getDocument({ data: data, isEvalSupported: false }).promise; }).then(function (pdf) {
      var N = Math.min(pdf.numPages, o.pages || 400), go = Promise.resolve(), stopped = false;
      for (var n = 1; n <= N; n++) (function (n) {
        go = go.then(function () { if (stopped) return; if (say('Reading page ' + n + ' of ' + pdf.numPages + ' of the original file') === false) { stopped = true; throw new Error('stopped'); } return pdf.getPage(n); }).then(function (pg) {
          var vp = pg.getViewport({ scale: 1 });
          return Promise.all([pg.getOperatorList(), pg.getTextContent()]).then(function (z) {
            var tc = z[1], chars = tc.items.reduce(function (a, b) { return a + (b.str || '').trim().length; }, 0), dig = chars >= 40 && !pictured(z[0], vp), k = dig ? 1100 / vp.width : Math.max(1, Math.min(4, 2200 / vp.width)), v2 = pg.getViewport({ scale: k }), cv = canvas(v2.width, v2.height);
            return pg.render({ canvasContext: cv.getContext('2d'), viewport: v2, intent: 'print' }).promise.then(function () {
              if (dig) { var L = typed(tc, vp); L.forEach(function (l) { l.forEach(function (w) { w.x0 *= k; w.x1 *= k; w.y0 *= k; w.y1 *= k; }); }); P.push({ n: n, dig: true, L: L, R: L, w: cv.width, h: cv.height, pic: small(cv, 1100) }); return; }
              scans++; return scanned(cv, function (p) { return say('Reading page ' + n + ' of ' + pdf.numPages + ' of the original file, a scan: ' + p); }).then(function (r) { return sharp(r.cv).then(function (hi) { P.push({ n: n, dig: false, L: r.L, R: rowsOf(r.L), w: r.cv.width, h: r.cv.height, pic: small(r.cv, 1100), hi: hi }); }); });
            }).then(function () { pg.cleanup(); cv.width = cv.height = 1; });
          });
        });
      })(n);
      return go.then(function () { try { pdf.destroy(); } catch (e) {} return { pages: P, total: pdf.numPages, scan: scans }; }, function (e) { try { pdf.destroy(); } catch (e2) {} throw e; });
    });
  }

  // ══════════ Comparing the post with it ══════════
  var TOK = /\d+(?:[.,\/\-]\d+)*|[A-Za-z]+(?:['’][a-z]{1,2}(?![a-z]))?/g, NOISE = /\b(?:tel(?:e(?:phone|fax))?|fax|phone|mob(?:ile)?|e-?mail|website)\b|@|www\.|https?:|digitally signed|gazette of india/i;
  function toks(t) { var o = [], m; TOK.lastIndex = 0; while ((m = TOK.exec(t))) o.push({ k: m[0].toLowerCase().replace(/’/g, "'"), w: m[0], at: m.index }); return o; }
  // Which word of the post is which word of the file: long rows of words that occur once first, then what lies between them
  function pair(P, S) {
    var a = new Int32Array(P.length).fill(-1), b = new Int32Array(S.length).fill(-1), i, j;
    function grow(p, s) { for (i = 1; p - i >= 0 && s - i >= 0 && a[p - i] < 0 && b[s - i] < 0 && P[p - i].k === S[s - i].k; i++) { a[p - i] = s - i; b[s - i] = p - i; } for (i = 1; p + i < P.length && s + i < S.length && a[p + i] < 0 && b[s + i] < 0 && P[p + i].k === S[s + i].k; i++) { a[p + i] = s + i; b[s + i] = p + i; } }
    [6, 4, 3, 3, 2, 2].forEach(function (n) {
      var G = new Map(), g, x; for (i = 0; i + n <= P.length; i++) { for (g = '', j = 0; j < n && a[i + j] < 0; j++) g += P[i + j].k + ' '; if (j < n || g.length < 9) continue; x = G.get(g); if (x) x[0]++; else G.set(g, [1, i, 0, 0]); }
      for (i = 0; i + n <= S.length; i++) { for (g = '', j = 0; j < n && b[i + j] < 0; j++) g += S[i + j].k + ' '; if (j < n) continue; x = G.get(g); if (x) { x[2]++; x[3] = i; } }
      G.forEach(function (x) { if (x[0] !== 1 || x[2] !== 1 || a[x[1]] >= 0 || b[x[3]] >= 0) return; var p = x[1], s = x[3], q; for (q = 0; q < n; q++) if (a[p + q] >= 0 || b[s + q] >= 0) return; for (q = 0; q < n; q++) { a[p + q] = s + q; b[s + q] = p + q; } grow(p + n - 1, s + n - 1); grow(p, s); });
    });
    // between two found rows: the longest common order
    var p0 = -1; for (var p = 0; p < P.length; p++) { if (a[p] < 0) continue; if (p0 >= 0 && p - p0 > 1) { var s0 = a[p0], s1 = a[p], x = p - p0 - 1, y = s1 - s0 - 1; if (y > 0 && x < 260 && y < 260) { var free = true; for (j = s0 + 1; j < s1 && free; j++) if (b[j] >= 0) free = false; if (free) common(p0 + 1, x, s0 + 1, y); } } p0 = p; }
    function common(p1, x, s1, y) { var T = [], u, v; for (u = 0; u <= x; u++) T.push(new Uint16Array(y + 1)); for (u = x - 1; u >= 0; u--) for (v = y - 1; v >= 0; v--) T[u][v] = P[p1 + u].k === S[s1 + v].k ? T[u + 1][v + 1] + 1 : Math.max(T[u + 1][v], T[u][v + 1]); u = v = 0; while (u < x && v < y) { if (P[p1 + u].k === S[s1 + v].k) { a[p1 + u] = s1 + v; b[s1 + v] = p1 + u; u++; v++; } else if (T[u + 1][v] >= T[u][v + 1]) u++; else v++; } }
    return { a: a, b: b };
  }
  function image(u) { return new Promise(function (ok) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { ok(null); }; i.src = u; }); }

  // ---------- numbers still apart: numbers, lines and rows of the page must all run in the same order ----------
  var NL = '[^\\p{L}\\p{N}_]', MK3 = /^[\s*]*\(?\s?(\d{1,2}|[ivxIVX]{1,5}|[a-zA-Z])\s?[.)]{1,2}\s*$/, ST3 = new RegExp('^' + NL + '{0,3}(\\d{1,2}|[ivxIVXlL1]{1,5}|[a-zA-Z])\\s?[.,:;)\\]}|]', 'u'), SP3 = new RegExp('^' + NL + '{0,3}(\\d{1,2}|[ivxIVXl]{1,5})\\s+(?=[A-Z(])', 'u');
  var HD3 = new RegExp('GAZETTE|^' + NL + '*(?:PART|SEC\\.)|DD-MM|^\\(.{3,40}\\)$|^Page\\b|Under Secretary|^Dated\\b|OFFICE MEMORANDUM|\\u0930\\u093e\\u091c\\u092a\\u0924\\u094d\\u0930|^New Delhi|^Delhi' + NL + '*$|^To' + NL + '*$|^Copy to|^Subject|^Yours', 'iu');
  var ROM3 = ['', 'i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii', 'xiii', 'xiv', 'xv', 'xvi', 'xvii', 'xviii', 'xix', 'xx'];
  function al3(s) { return String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''); }
  function kinds(m) {
    var r = {}, q = m.trim(), n = q.replace(/[lI|]/g, '1').replace(/[oO]/g, '0').replace(/S/g, '5'), t = q.toLowerCase().replace(/[l1j]/g, 'i').replace(/y/g, 'v'); if (/^\d{1,2}$/.test(n)) r.n = +n;
    var k = ROM3.indexOf(t); if (k > 0) r.r = k; if (/^[a-zA-HJKMNP-RT-Z]$/.test(q)) r.a = q.toLowerCase().charCodeAt(0) - 96; return r;
  }
  // the likeness of two beginnings, 0 to 1: longest common piece, then left and right of it
  var RW = new Int16Array(40);
  function alike(a, b) {
    var k = Math.min(a.length, b.length, 34); if (k < 5) return 0; a = a.slice(0, k); b = b.slice(0, k); if (a === b) return 1;
    var X = [], Y = [], i, j; for (i = 0; i < k; i++) { X.push(a.charCodeAt(i)); Y.push(b.charCodeAt(i)); }
    var m = 0, st = [0, k, 0, k]; while (st.length) { var d = st.pop(), c = st.pop(), e = st.pop(), s0 = st.pop(), bi = 0, bj = 0, bs = 0; if (s0 >= e || c >= d) continue; RW.fill(0);
      for (i = s0; i < e; i++) { var dg = 0; for (j = c; j < d; j++) { var up = RW[j]; if (X[i] === Y[j]) { var s = dg + 1; RW[j] = s; if (s > bs) { bs = s; bi = i - s + 1; bj = j - s + 1; } } else RW[j] = 0; dg = up; } }
      if (!bs) continue; m += bs; st.push(s0, bi, c, bj, bi + bs, e, bj + bs, d); }
    return m / k;
  }
  // the value of each number of a run; a misread one (16. between 5. and 7.) gets the one that its neighbours ask for
  function values(run, T) {
    var K3 = run.map(function (x) { return kinds(MK3.exec(T[x])[1]); }), V = [], G = [], g = 0, prev = null;
    for (var q = 0; q < run.length; q++) {
      var o = K3[q], nx = K3[q + 1] || {}, pick = null; if (prev && o[prev[0]] === prev[1] + 1) pick = [prev[0], prev[1] + 1];
      else { ['n', 'r', 'a'].forEach(function (t) { if (!pick && o[t] !== undefined && nx[t] === o[t] + 1) pick = [t, o[t]]; }); if (!pick && prev && nx[prev[0]] === prev[1] + 2) pick = [prev[0], prev[1] + 1]; else if (pick && prev) g++;
        if (!pick) { var t = o.n !== undefined && !/[a-zA-Z]/.test(T[run[q]]) ? 'n' : o.r !== undefined ? 'r' : o.a !== undefined ? 'a' : 'n'; pick = [t, o[t] || 0]; if (prev) g++; } }
      V.push(pick); G.push(g); prev = pick;
    } return [V, G];
  }
  function written(m, v, up) {
    var c = m.replace(/\s+/g, ''), w = v[0] === 'n' ? String(v[1]) : v[0] === 'r' ? ROM3[v[1]] : v[1] > 0 && v[1] < 27 ? String.fromCharCode(96 + v[1]) : ''; if (!w) return c;
    if (v[0] === 'a' && /[A-H]/.test(c) && !up) up = true; if (v[0] !== 'n' && up) w = w.toUpperCase(); return (c[0] === '(' ? '(' : '') + w + /[.)]+$/.exec(c)[0];
  }
  // T: the lines of the post in order; RT: the rows of the file as text. Gives [{j, e, o: {line of the number: [line it belongs to, the number]}, open}]
  function third(T, RT) {
    var A = T.map(al3), mk = T.map(function (x) { return MK3.test(x); }), st = T.map(function (x) { return ST3.test(x); }), fix = [], used = {}, IX = {}, memo = {}, j = 0, grams = function (s, n) { var o = {}; for (var k = 0; k < Math.min(n, Math.max(1, s.length - 3)); k++) o[s.slice(k, k + 4)] = 1; return Object.keys(o); };
    var RR = RT.map(function (t, k) { t = t.replace(/\s*\|\s*/g, ' ').trim(); var m = ST3.exec(t) || SP3.exec(t); return { k: k, K: m ? kinds(m[1]) : {}, a: al3(m ? t.slice(m[0].length) : t) }; }); RR.forEach(function (r, n) { grams(r.a, 26).forEach(function (g) { (IX['_' + g] = IX['_' + g] || []).push(n); }); });
    function near(c) { if (memo[c]) return memo[c]; var H = {}, need = Math.min(3, Math.max(1, Math.floor(A[c].length / 5))); grams(A[c], 24).forEach(function (g) { (IX['_' + g] || []).forEach(function (n) { H[n] = (H[n] || 0) + 1; }); });
      return memo[c] = Object.keys(H).filter(function (n) { return H[n] >= need; }).map(function (n) { var x = alike(A[c], RR[n].a), y = x; if (x < 1) for (var k = 1; k < 4; k++) y = Math.max(y, alike(A[c], RR[n].a.slice(k))); return [+n, x, y]; }); }
    var isrow = function (c) { return near(c).some(function (x) { return x[2] >= 0.8; }); };
    while (j < T.length) {
      if (!mk[j]) { j++; continue; } var e = j; while (e + 1 < T.length && mk[e + 1]) e++;
      var run = [], x, q, c; for (x = j; x <= e; x++) run.push(x); var VG = values(run, T), V = VG[0], G = VG[1], got = {}, many = run.length > 1, lo = many ? j - 14 : j - 1, hi = Math.min(T.length, e + 4 + 3 * run.length + (many ? 8 : 0)), cand = [], isC = {};
      for (c = Math.max(0, lo); c < hi; c++) if (!mk[c] && !st[c] && !used[c] && !HD3.test(T[c]) && !(A[c].length < 12 && /^\p{Ll}/u.test(T[c]))) { cand.push(c); isC[c] = 1; }
      var an = []; for (c = Math.max(0, j - 10); c < Math.min(T.length, e + 24); c++) if (!mk[c] && A[c].length >= 14) { var b = near(c).filter(function (z) { return z[2] >= 0.9; }); if (b.length === 1) an.push(b[0][0]); } an.sort(function (a, b) { return a - b; }); var mid = an.length >= 2 ? an[an.length >> 1] : null;
      var best = {}; run.forEach(function (x, q) { cand.forEach(function (c) { near(c).forEach(function (z) { if (z[1] >= 0.78 && RR[z[0]].K[V[q][0]] === V[q][1] && (mid === null || Math.abs(z[0] - mid) <= 50 + 3 * run.length)) { var s = z[1] - 0.004 * Math.abs(c - e), k = q + '_' + c; if (!best[k] || best[k][2] < s) best[k] = [q, c, s, z[0]]; } }); }); });
      var Q = Object.keys(best).map(function (k) { return best[k]; }).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }), D2 = [], cnt = function (a, b, row) { return cand.filter(function (y) { return a < y && y < b && (!row || isrow(y)); }).length; };
      Q.forEach(function (p, n) { var xs = many && p[1] > e ? cnt(e, p[1], true) - p[0] : 0, m = [p[2] + 1 - 0.55 * Math.min(2, Math.max(0, xs)), -1]; for (var w = 0; w < n; w++) { var o = Q[w]; if (o[0] < p[0] && o[3] < p[3] && (o[1] < p[1] || G[o[0]] !== G[p[0]] && o[1] !== p[1]) && cnt(o[1], p[1]) >= (G[o[0]] === G[p[0]] ? p[0] - o[0] - 1 : 0) && D2[w][0] + p[2] + 1 > m[0]) m = [D2[w][0] + p[2] + 1, w]; } D2.push(m); });
      if (D2.length) { var n = 0; D2.forEach(function (d, i) { if (d[0] > D2[n][0]) n = i; }); while (n >= 0) { got[Q[n][0]] = Q[n][1]; n = D2[n][1]; } }
      // what stands between two settled ones belongs to the numbers between them, when the page has the lines there too
      if (many && Object.keys(got).length) {
        var ks = Object.keys(got).map(Number).sort(function (a, b) { return a - b; }), rk = function (c) { var z = near(c).filter(function (t) { return t[2] >= 0.8; }).sort(function (a, b) { return b[2] - a[2] || b[0] - a[0]; })[0]; return z ? z[0] : null; }, stray = function (c) { return near(c).some(function (t) { return t[2] >= 0.86 && t[2] > t[1] + 0.03; }); };
        [null].concat(ks).forEach(function (l, i) {
          var r = i < ks.length ? ks[i] : null, op = []; for (var q = l === null ? 0 : l + 1; q < (r === null ? run.length : r); q++) op.push(q); if (!op.length) return; var a0 = l === null ? e : Math.max(got[l], got[l] > j ? e : -1), m = [];
          if (r !== null) m = cand.filter(function (c) { return a0 < c && c < got[r]; }); else { for (var c = a0 + 1; c < Math.min(T.length, a0 + 1 + op.length + 3); c++) { if (mk[c] || st[c]) break; if (isC[c]) m.push(c); } if (m.length !== op.length && !(op.length === 1 && m.length)) return; m = m.slice(0, op.length); }
          var m2 = m.filter(function (c) { if (!isrow(c)) return false; if (stray(c)) return true; var a1 = l !== null ? rk(got[l]) : null, b1 = r !== null ? rk(got[r]) : null, x = rk(c); if (l !== null && r !== null) return a1 !== null && b1 !== null && x !== null && a1 < x && x < b1; if (r !== null) return b1 !== null && x !== null && b1 - x > 0 && b1 - x <= 4 && /^\p{Lu}/u.test(T[c]); return false; });
          if (m2.length === op.length) op.forEach(function (q, i) { got[q] = m2[i]; });
        });
      }
      // between lines numbered k and k' stand exactly the lines of the numbers missing between them
      var op = run.map(function (x, q) { return q; }).filter(function (q) { return got[q] === undefined && V[q][1] > 0; });
      if (op.length) {
        var as = []; for (c = Math.max(0, j - 12); c < Math.min(T.length, e + 16 + 3 * run.length); c++) { if (mk[c]) continue; var y = Object.keys(got).filter(function (q) { return got[q] === c; })[0]; if (y !== undefined) { var o1 = {}; o1[V[y][0]] = V[y][1]; as.push([c, o1]); continue; } var ms = ST3.exec(T[c]); if (ms && A[c].length > 4) as.push([c, kinds(ms[1])]); }
        for (q = 0; q + 1 < as.length; q++) ['n', 'r', 'a'].some(function (t) {
          var n1 = as[q][1][t], n2 = as[q + 1][1][t]; if (n1 === undefined || !n2 || n2 - n1 <= 1 || n2 - n1 > 6) return false; var need = op.filter(function (z) { return got[z] === undefined && V[z][0] === t && n1 < V[z][1] && V[z][1] < n2; }).sort(function (a, b) { return V[a][1] - V[b][1]; }); if (need.length !== n2 - n1 - 1 || need.some(function (z, i) { return V[z][1] !== n1 + 1 + i; })) return false;
          var ln = []; for (var c = as[q][0] + 1; c < as[q + 1][0]; c++) if (!mk[c]) ln.push(c); if (ln.length !== need.length || !ln.every(function (c) { return (isC[c] || !st[c] && !used[c]) && isrow(c) && !HD3.test(T[c]) && A[c].length >= 5; })) return false; need.forEach(function (z, i) { got[z] = ln[i]; }); return true; });
      }
      var gk = Object.keys(got).map(Number).sort(function (a, b) { return a - b; });
      if (gk.length) {
        var up = run.filter(function (x) { return /[IVX]/.test(T[x]); }).length * 2 > run.length, o = {}, ex = many && got[gk[0]] > e ? cnt(e, got[gk[0]], true) - gk[0] : 0; gk.forEach(function (q) { used[got[q]] = 1; o[run[q]] = [got[q], written(T[run[q]], V[q], up)]; });
        if (!(ex > 0 && V[gk[0]][0] === 'r' && V[gk[0]][1] < 4)) fix.push({ j: j, e: e, o: o, open: run.length - gk.length });
      }
      j = e + 1;
    }
    return fix;
  }
  // Doubtful places of scanned pages are cut out with the line around them, enlarged, and read once more, all together
  function look2(src, E, say) {
    var K = W.RLCheck.kit, todo = E.filter(function (e) { var pg = e.B.length && src.pages[e.B[0].pg]; return pg && !pg.dig && pg.hi && !(e.sure && e.c !== 'num'); }).slice(0, 90), go = Promise.resolve(); if (!todo.length || !W.RLScanX || !W.RLScanX.words) return go;
    var packs = []; todo.forEach(function (e) { var p = packs[packs.length - 1]; if (!p || p.length >= 22) packs.push(p = []); p.push(e); });
    packs.forEach(function (Q, n) {
      go = go.then(function () {
        if (say) say('Looking twice at doubtful words' + (packs.length > 1 ? ' (' + (n + 1) + ' of ' + packs.length + ')' : '')); var bm = {}, ids = []; Q.forEach(function (e) { var g = e.B[0].pg; if (ids.indexOf(g) < 0) ids.push(g); });
        return Promise.all(ids.map(function (g) { return createImageBitmap(src.pages[g].hi.b).then(function (b) { bm[g] = b; }); })).then(function () {
          var y = 40, cut = Q.map(function (e) {
            var pg = src.pages[e.B[0].pg], W1 = e.B.map(function (q) { return q.wd; }), ln = e.B[0].ln, H = Math.max(8, med(W1.map(function (w) { return w.y1 - w.y0; }))), a = Math.min.apply(null, W1.map(function (w) { return w.x0; })), b = Math.max.apply(null, W1.map(function (w) { return w.x1; })), y0 = Math.min.apply(null, W1.map(function (w) { return w.y0; })), y1 = Math.max.apply(null, W1.map(function (w) { return w.y1; }));
            var near = ln.filter(function (w) { return w.x1 > a - H * 12 && w.x0 < b + H * 12; }), x0 = Math.max(0, Math.min(a, near.length ? near[0].x0 : a) - H * 0.4), x1 = Math.min(pg.w, Math.max(b, near.length ? near[near.length - 1].x1 : b) + H * 0.4), k = Math.max(1, Math.min(2.2, 52 / H)), t = { g: e.B[0].pg, x: x0, y: Math.max(0, y0 - H * 0.35), w: x1 - x0, h: y1 - y0 + H * 0.7, k: k, Y: y, a: a, b: b }; y += Math.round(t.h * k) + 46; return t; });
          var cv = canvas(Math.max.apply(null, cut.map(function (t) { return t.w * t.k; })) + 120, y + 20), cx = cv.getContext('2d'); cx.imageSmoothingQuality = 'high'; cut.forEach(function (t) { cx.drawImage(bm[t.g], t.x, t.y, t.w, t.h, 60, t.Y, t.w * t.k, t.h * t.k); });
          return W.RLScanX.words(cv, function () {}).then(function (r) {
            var z = r.cv.width / cv.width, all = []; r.lines.forEach(function (l) { l.forEach(function (w) { all.push({ t: one(w.text), c: w.confidence, x: (w.bbox.x0 + w.bbox.x1) / 2 / z, x0: w.bbox.x0 / z, x1: w.bbox.x1 / z, y: (w.bbox.y0 + w.bbox.y1) / 2 / z }); }); });
            cut.forEach(function (t, i) {
              var e = Q[i], lo = 60 + (t.a - t.x) * t.k, hi = 60 + (t.b - t.x) * t.k, V = all.filter(function (w) { return w.y > t.Y && w.y < t.Y + t.h * t.k && Math.min(w.x1, hi) - Math.max(w.x0, lo) > 0.4 * Math.min(w.x1 - w.x0, hi - lo); }).sort(function (p, q) { return p.x0 - q.x0; });
              if (!V.length) return; var s2 = V.map(function (w) { return w.t; }).join(' '), c2 = Math.min.apply(null, V.map(function (w) { return w.c; })), f = function (x) { return /\d/.test(x) ? x.replace(/[^\dA-Za-z\/.,-]+/g, '').replace(/^[.,\/-]+|[.,\/-]+$/g, '').toLowerCase() : K.low(x); };
              if (f(s2) === f(e.to)) e.two = c2; else if (e.w && f(s2) === f(e.w) && c2 > 55) e.not = 1; });
          });
        }).then(function () { ids.forEach(function (g) { if (bm[g] && bm[g].close) bm[g].close(); }); });
      }).catch(function () {});
    });
    return go;
  }
  // The post and the file side by side, line by line of the post; between them what only the file has
  function sides(L, P, S, a, b, src, seenL, E) {
    var K = W.RLCheck.kit, by = {}, rows = [], took = new Uint8Array(S.length), Ed = new Map(), Eb = new Map(); P.forEach(function (t, i) { (by[t.l.ix] = by[t.l.ix] || []).push(i); });
    E.forEach(function (e) { e.B.forEach(function (q) { Eb.set(q, e); }); (e.A || []).forEach(function (q) { Ed.set(q, e); }); });
    var idx = new Map(); S.forEach(function (t, j) { idx.set(t, j); });
    L.forEach(function (l) {
      var I = by[l.ix]; if (!l.t) return; var M = (I || []).filter(function (i) { return a[i] >= 0; }).map(function (i) { return a[i]; }), lo = -1, hi = -1;
      if (M.length) { var m = M.slice().sort(function (x, y) { return x - y; }), c = m[m.length >> 1], n = Math.max(12, I.length * 1.6); m = m.filter(function (j) { return Math.abs(j - c) <= n; }); lo = m[0]; hi = m[m.length - 1]; while (lo > 0 && b[lo - 1] === -2 && !took[lo - 1]) lo--; while (hi + 1 < S.length && b[hi + 1] === -2 && !took[hi + 1]) hi++; }
      var R = []; if (lo >= 0) for (var j = lo; j <= hi; j++) if (!took[j]) { var o = b[j] >= 0 ? P[b[j]].l : null; if (o && o !== l && Math.abs(o.ix - l.ix) < 30) continue; R.push(j); took[j] = 1; }
      var T = [], at = 0; (I || []).forEach(function (i) { var t = P[i], e = Ed.get(t); if (a[i] >= 0) return; if (t.at > at) T.push([l.t.slice(at, t.at)]); T.push([l.t.slice(t.at, t.at + t.w.length), e || 1]); at = t.at + t.w.length; }); if (at < l.t.length) T.push([l.t.slice(at)]);
      rows.push({ l: T, r: text(R), p: R.length ? S[R[0]].pg + 1 : 0, lo: lo, hi: hi, n: (I || []).length });
    });
    function text(R) {
      var out = [], last = null; R.forEach(function (j) { var t = S[j], w = t.wd, e = b[j] >= 0 ? null : Eb.get(t) || 1, sp = last && last !== w ? ' ' : '', s = w === last ? '' : w.t; if (w === last) { if (e && !out[out.length - 1][1]) out[out.length - 1][1] = e; return; } last = w; if (e) { if (sp) out.push([sp]); out.push([s, e]); } else if (out.length && !out[out.length - 1][1]) out[out.length - 1][0] += sp + s; else out.push([sp + s]); }); return out; }
    // lines of the file that no line of the post took
    var extra = []; src.pages.forEach(function (pg, pi) { pg.L.forEach(function (ln) { var J = []; ln.forEach(function (w) { (w.S || []).forEach(function (q) { J.push(q); }); }); var f = J.filter(function (j) { return !took[j] && b[j] < 0; }); if (!f.length || f.length < J.length * 0.6) return; var t = ln.map(function (w) { return w.t; }).join(' '), y = (ln[0].y0 + ln[0].y1) / 2 / pg.h; if ((y < 0.06 || y > 0.94) && t.length < 60 || seenL[K.low(t).replace(/\d+/g, '#')] > 1 || NOISE.test(t) || K.marks.test(one(t)) || med(ln.map(function (w) { return w.c; })) < 60 || K.low(t).length < 4) return; extra.push({ at: J[0], p: pi + 1, t: t }); }); });
    extra.forEach(function (x) { var k = -1; rows.forEach(function (r, i) { if (r.hi >= 0 && r.hi < x.at && (k < 0 || r.hi >= rows[k].hi)) k = i; }); var z = rows[k + 1]; if (z && z.only && z.end === x.at - 1) { z.r[0][0] += ' ' + x.t; z.end = x.at + toks(x.t).length - 1; return; } while (rows[k + 1] && rows[k + 1].only) k++; rows.splice(k + 1, 0, { l: [], r: [[x.t, 1]], p: x.p, lo: -1, hi: -1, only: 1, end: x.at + toks(x.t).length - 1 }); });
    return rows;
  }
  function compare(rec, src, say) {
    var C = W.RLCheck, K = C.kit, F0 = C.check(rec, { keep: 1 }), L = F0.L, ctx = F0.ctx, P = [], S = [], rows = [], sameKind = /data-rl-scan/.test(rec.html || '');
    L.forEach(function (l) { if (l.t) toks(l.t).forEach(function (t) { t.l = l; t.i = P.length; P.push(t); }); });
    src.pages.forEach(function (pg, pi) { pg.L.forEach(function (ln, li) { ln.forEach(function (w) { w.t = w.t.replace(/[\ufb00-\ufb04]/g, function (c) { return ['ff', 'fi', 'fl', 'ffi', 'ffl'][c.charCodeAt(0) - 0xfb00]; }); toks(w.t).forEach(function (t) { t.wd = w; t.pg = pi; t.ln = ln; S.push(t); w.S = w.S || []; w.S.push(S.length - 1); }); }); }); pg.R.forEach(function (r) { var r2 = r.filter(function (w, i) { return !/^[|¦_~\\]+$/.test(w.t) && !(i < 2 && w.c < 60 && /^[-—–.,'‘’`]$/.test(w.t)) && !(i === 1 && /^[-—–.,'‘’`_]+$/.test(w.t)); }); if (r2.length) rows.push({ W: r2, pg: pi }); }); });
    var M = pair(P, S), a = M.a, b = M.b, a0 = a.slice(), b0 = b.slice(), good = {}, wrong = {}, hit = 0, lat = 0, i, j; for (i = 0; i < P.length; i++) { if (a[i] >= 0) hit++; }
    var same = P.length ? hit / P.length : 0, info = { k: 'spell', c: 'read', low: true, n: 0, at: Date.now(), pages: src.total, scan: src.scan, same: same, ok: [] };
    var what = src.total + (src.total > 1 ? ' pages' : ' page') + (src.scan ? src.scan === src.total ? ', a scan' : ', ' + src.scan + ' of them scanned' : '');
    if (P.length < 12 || S.length < 12 || same < 0.35) { info.t = 'The original file was read (' + what + '), but too little of it can be compared with the post.'; info.weak = 1; F0.push(info); return Promise.resolve(F0); }
    var kn = function (t) { return /^\d/.test(t.k) || t.k.length < 3 || K.known(t.k); }, minc = function (A) { return Math.min.apply(null, A.map(function (t) { return t.wd.c; })); }, dig = function (A) { return src.pages[A[0].pg].dig; };
    var E = [], ok = {}, hand = rec.via === 'ov';
    // words that stand so in the file are right, however odd they look
    for (i = 0; i < P.length; i++) if (a[i] >= 0 && P[i].k.length > 2 && !/^\d/.test(P[i].k) && !kn(P[i]) && (dig([S[a[i]]]) || (!sameKind && S[a[i]].wd.c > 60))) ok[P[i].k] = 1;
    F0.forEach(function (f) { if (f.c === 'word' && f.sure && f.w) delete ok[f.w.toLowerCase()]; });
    var pt = function (A) { var l = A[0].l, z = A[A.length - 1]; return [A[0].at, z.at + z.w.length, l.t.slice(A[0].at, z.at + z.w.length)]; };
    var st = function (A) { var o = '', w = null; A.forEach(function (t, q) { if (t.wd === w) return; w = t.wd; var last = A[A.length - 1], s = q ? 0 : t.at, e = t.wd === last.wd ? last.at + last.w.length : w.t.length; o += (o ? ' ' : '') + w.t.slice(s, e); }); return o; };
    var sup = function (A, l, r) { var k = A.map(function (t) { return t.k; }), n = 0; [l && l.k].concat(k, [r && r.k]).forEach(function (x, q, Z) { if (q && x && Z[q - 1]) n += K.side(Z[q - 1], x); }); return n; };
    var add = function (A, B, l, r) {   // the post has A where the file has B
      var p = A.length ? pt(A) : null, s = B.length ? st(B) : '', d = B.length ? dig(B) : false, c = B.length ? minc(B) : 100, num = /\d/.test((p ? p[2] : '') + s), sure = false, t = 'Not as in the original file', cl = 'src', ln = A.length ? A[0].l : l.l;
      if (p && s) {
        var x = p[2], from = p[0]; while (from > 0 && /[\[|\\{~]/.test(ln.t[from - 1]) && !/[\[({|]/.test(B[0].wd.t[B[0].at - 1] || '')) { from--; x = ln.t[from] + x; } p = [from, p[1], x];
        var pl = K.low(x), sl = K.low(s); if (pl === sl) { if (num || A.length === B.length || !A.some(function (q) { return !kn(q); }) || B.some(function (q) { return !kn(q); })) return; t = 'Letters set apart that belong together'; sure = c > 60 || d; }
        else {
          var pk = !A.some(function (q) { return !kn(q); }) && !/[\[\]|\\{}~]/.test(x) && !(A.length > B.length && A.some(function (q) { return q.k.length < 3 && !/^\d/.test(q.k); }) && B.every(function (q) { return kn(q) && q.k.length > 3; })), sk = !B.some(function (q) { return !kn(q); }), far = K.apart(pl, sl, 40) / Math.max(pl.length, sl.length);
          if (num) { if (pl.replace(/\D/g, '') === sl.replace(/\D/g, '') && !/[a-z]/.test(pl + sl)) return; cl = 'num'; t = 'A number differs from the original file'; if (far > 0.75 && !d) return; if (!d && c < 78) return; var fixl = x.replace(/[oO]/g, '0').replace(/[lI|]/g, '1').replace(/S/g, '5').replace(/B/g, '8'); sure = /^[\d.,\/\-]+$/.test(s) && !/^[\d.,\/\-]+$/.test(x) && ((d && far < 0.7) || (c > 80 && K.low(fixl) === sl)); }
          else if (!pk && sk) { if (far > 0.8 && !d) return; sure = (d ? far < 0.7 : c > 68 && far < 0.62) && sl.length > 2; }
          else if (!pk) { if (!d && c < 86 || far > 0.6) return; }
          else if (sk) { var g1 = sup(B, l, r), g0 = sup(A, l, r); if (sl.length < 3 && !d) return; if (!d && (c < 88 || g1 < g0) || far > 0.7 && !d) return; sure = d && g1 > 3 && !g0 && far < 0.5; }
          else return;
        }
        if (r && sl === pl + r.k || l && sl === l.k + pl) return;   // "neces sary": the rest of the word stands beside it
        if (sure && cl === 'num' && /^[A-Za-z]/.test(x) && /[A-Za-z][.\-\/]?$/.test(ln.t.slice(0, p[0]))) sure = false;   // "S.O.254"
        if (sure && cl === 'src' && pl !== sl) {   // no real word may go, and none may come in, without a look
          var ap = K.apart(pl, sl, 40), f0 = K.low(B[0].k), f9 = K.low(B[B.length - 1].k);
          if (A.some(function (q) { return q.k.length > 1 && !/\d/.test(q.k) && K.known(q.k) && sl.indexOf(q.k) < 0 && !B.some(function (z) { return K.apart(z.k, q.k, 3) < 2; }); }) && A.length > 1) sure = false;
          else if (pl.length - sl.length > 1 && (pl.indexOf(sl) === 0 || pl.slice(-sl.length) === sl)) sure = false;
          else if (B.length > 1 && (K.apart(pl, sl.slice(f0.length), 40) <= ap - f0.length || K.apart(pl, sl.slice(0, -f9.length), 40) <= ap - f9.length)) sure = false;
          else if (sl.length > pl.length * 1.3 + 3) sure = false;
        }
      } else if (s) { if (l.l !== r.l || B.some(function (q) { return !kn(q); }) || c < 82 || B.every(function (q) { return q.k.length < 2; }) || K.marks.test(s)) return; cl = 'more'; t = 'Words of the original file are missing here'; var lS = S[a[l.i]], rS = S[a[r.i]], Hh = B[0].wd.y1 - B[0].wd.y0, ch = [lS].concat(B, [rS]); if (B.some(function (q) { return q.ln !== lS.ln && q.ln !== rS.ln; }) || ch.some(function (q, z) { return z && q.ln === ch[z - 1].ln && q.wd.x0 - ch[z - 1].wd.x1 > Hh * 2.5; })) return; p = [l.at + l.w.length, l.at + l.w.length, '']; }
      else return;
      // a typed file says it exactly: between two words that both have, its word is right, unless the post was set by hand
      if (!sure && d && !hand && l && r && l.l === r.l && !B.some(function (q) { return !kn(q); }) && (cl === 'num' ? /\d/.test(s) : cl === 'more' ? B.length < 9 && B.some(function (q) { return q.k.length > 2; }) : A.length <= B.length + 1 && K.apart(K.low(p[2]), K.low(s), 40) / Math.max(1, K.low(p[2]).length, K.low(s).length) < 0.6)) sure = true;
      E.push({ c: cl, w: p[2], to: s, t: t, l: ln, at: p[0], len: p[1] - p[0], sure: sure && same > 0.6, A: A, B: B, L: l, R: r });
    };
    var pv = -1; for (i = 0; i < P.length; i++) {
      if (a[i] < 0) continue; if (pv >= 0) { var x = i - pv - 1, y = a[i] - a[pv] - 1; if (y >= 0 && x + y > 0 && x < 9 && y < 13) {
        var A = P.slice(pv + 1, i), B = S.slice(a[pv] + 1, a[i]); if (!A.some(function (q) { return q.l !== A[0].l; }) && !B.some(function (q) { return b[S.indexOf(q, a[pv])] >= 0; }) && (!A.length || A[0].l === P[pv].l || A[A.length - 1].l === P[i].l)) {
          if (A.length > 1 && A.length === B.length && A.every(function (q, z) { return K.apart(q.k, B[z].k, 9) <= Math.max(q.k.length, B[z].k.length) * 0.5; })) A.forEach(function (q, z) { add([q], [B[z]], z ? A[z - 1] : P[pv], A[z + 1] || P[i]); }); else add(A, B, P[pv], P[i]); for (j = a[pv] + 1; j < a[i]; j++) b[j] = -2; } } }
      pv = i; }
    return look2(src, E, say).then(function () {
    // read twice alike: the file has it so. Read the second time as the post has it: the post is right
    E = E.filter(function (e) { return !e.not; }); E.forEach(function (e) {
      if (e.two === undefined) return; var c = Math.min(minc(e.B), e.two), k = !e.B.some(function (q) { return !kn(q); }); e.seen = 2;
      if (!e.sure && !hand && same > 0.6 && e.L && e.R && e.L.l === e.R.l && (e.c === 'num' ? c > 70 && /\d/.test(e.to) : k && c > 74 && K.low(e.to).length > 1)) e.sure = true; });
    // whole lines of the file that the post does not have
    var big = {}, lost = [], seenL = {}; for (i = 0; i + 1 < P.length; i++) big[P[i].k + ' ' + P[i + 1].k] = 1;
    src.pages.forEach(function (pg) { pg.L.forEach(function (ln) { var k = K.low(ln.map(function (w) { return w.t; }).join(' ')).replace(/\d+/g, '#'); seenL[k] = (seenL[k] || 0) + 1; }); });
    var before = null; src.pages.forEach(function (pg, pi) { pg.L.forEach(function (ln) {
      var I = []; ln.forEach(function (w) { I = I.concat(w.S || []); }); if (!I.length) return; var t = ln.map(function (w) { return w.t; }).join(' '), un = I.filter(function (q) { return b[q] === -1; }).length, y = (ln[0].y0 + ln[0].y1) / 2 / pg.h, lastM = null; I.forEach(function (q) { if (b[q] >= 0) lastM = P[b[q]]; });
      var gr = 0, n2 = 0; for (var q = 0; q + 1 < I.length; q++) { n2++; if (big[S[I[q]].k + ' ' + S[I[q + 1]].k]) gr++; }
      if (I.length > 4 && un > I.length * 0.8 && gr < n2 * 0.3 && y > 0.05 && y < 0.94 && seenL[K.low(t).replace(/\d+/g, '#')] < 2 && !NOISE.test(t) && !K.marks.test(one(t)) && I.filter(function (q) { return kn(S[q]); }).length > I.length * 0.8 && med(ln.map(function (w) { return w.c; })) > 80 && before) { var z = lost[lost.length - 1]; if (z && z.pi === pi && z.last === before && ln[0].y0 - z.y1 < (ln[0].y1 - ln[0].y0) * 1.4) { z.t += ' ' + t; z.y1 = ln[0].y1; z.ls.push(ln); } else lost.push({ t: t, pi: pi, last: before, y1: ln[0].y1, ls: [ln] }); }
      if (lastM) before = lastM; }); });
    var taken = {};
    // Passages whose lines came out in another order than on the paper: set up again row by row from the page
    function passages() {
      var rowOf = [], TL = {}, out = []; rows.forEach(function (r, ri) { r.W.forEach(function (w) { (w.S || []).forEach(function (q) { rowOf[q] = ri; }); }); }); P.forEach(function (t, q) { (TL[t.l.ix] = TL[t.l.ix] || []).push(q); });
      var lone = L.filter(function (l) { return !l.tb && K.lone(l); }), used = {}, MR = {};
      var clean = function (t) { return t.replace(/^[|'‘’`.]+(?=.)/, '').replace(/^([(\[]?)[lI|](?=[.)\],;:]|$)/, '$11').replace(/[;,:]$/, '.'); }, headOf = function (r) { return r.W.length > 1 ? K.lone({ t: clean(r.W[0].t) }) : null; };
      rows.forEach(function (r, ri) { var m = headOf(r); if (m) (MR[m.t + m.v] = MR[m.t + m.v] || []).push(ri); });
      var nope = function (n) { why.push(n); return null; }, why = [], nextOf = function (l) { for (var q = l.ix + 1; q < L.length; q++) if (L[q].t) return L[q]; return null; };
      lone.forEach(function (l) {
        if (used[l.ix] || taken[l.ix]) return; var n = nextOf(l); if (!n || n.tb) return; var r = K.lone(l);
        // the number stands right before its own line on the paper: only the two lines have to be joined
        if (!K.lone(n)) { var q0 = (TL[n.ix] || []).filter(function (q) { return a0[q] >= 0; })[0], ro = q0 !== undefined && rows[rowOf[a0[q0]]], m = ro && headOf(ro), w0 = q0 !== undefined && S[a0[q0]].wd, wi = ro ? ro.W.indexOf(w0) : -1; if (m && m.t === r.t && m.v === r.v && wi < 3) { good[l.ix] = 1; return; }
          if (m && ro.W[0].c > 55 && wi < 3 && m.t === r.t && Math.abs(m.v - r.v) < 4 && !/^\d+$/.test(ro.W[0].t) && L.some(function (h) { if (h === l || Math.abs(h.ix - l.ix) > 15) return false; var y = K.lone(h); return !!y && y.t === m.t && y.v === m.v; })) { wrong[l.ix] = 1; return; }   // the page has another number there
          // the reader saw something else, or nothing, where the number stands; the order of the lines tells the rest
          // the row above begins with this very number: the line below is only the second half of that paragraph
          var rx = ro ? rows.indexOf(ro) : -1, above = !!ro && (!m || m.t !== r.t) && [1, 2].some(function (d) { var o = rows[rx - d], h = o && o.pg === ro.pg && headOf(o); return !!h && h.t === r.t && h.v === r.v && (d < 2 || !headOf(rows[rx - 1])); }); if (above) wrong[l.ix] = 1;
          var before = null; for (var y = l.ix - 1; y >= 0 && !before; y--) before = (TL[y] || []).filter(function (q) { return a0[q] >= 0; }).pop(); if (!above && ro && (wi === 0 || (m && wi < 3) || (wi === 1 && K.low(ro.W[0].t).length < 4 && !/^(?:the|to|in|on|as|if|it|and|for|all|any|no|sr|dr|smt|shri|of|or|by)$/i.test(ro.W[0].t))) && (before === null || before === undefined || rowOf[a0[before]] < rowOf[a0[q0]])) { good[l.ix] = 1; return; } }
        var sp = span(l.ix, n.ix); if (!sp) return; for (var q = sp.a; q <= sp.b; q++) { if (used[q] || taken[q]) return; } var z = paras(sp); if (z) { for (q = sp.a; q <= sp.b; q++) used[q] = 1; z.first = l; out.push(z); }
      });
      return out;
      function cluster(v, mid, far) { v.sort(function (x, y) { return x - y; }); var c = v.reduce(function (o, x, i) { return Math.abs(x - mid) < Math.abs(v[o] - mid) ? i : o; }, 0), i = c, j = c; while (i > 0 && v[i] - v[i - 1] <= far) i--; while (j + 1 < v.length && v[j + 1] - v[j] <= far) j++; return [v[i], v[j]]; }
      function span(a1, b1) {
        // a few lines around the numbers give the first rows; then rows and lines widen until they hold the same words
        var near = [], A = a1, B = b1; for (var q = a1; q < Math.min(L.length, a1 + 40) && near.length < 12; q++) (TL[q] || []).forEach(function (t) { if (a0[t] >= 0 && P[t].k.length > 2) near.push(rowOf[a0[t]]); }); if (near.length < 3) return nope(2);
        near.sort(function (x, y) { return x - y; }); var mid = near[near.length >> 1], R0 = null, up = 0; while (B < L.length - 1 && (!L[B].t || K.lone(L[B]))) B++;
        for (var it = 0; it < 14; it++) {
          var v = []; for (q = A; q <= B; q++) (TL[q] || []).forEach(function (t) { if (a0[t] >= 0) v.push(rowOf[a0[t]]); }); if (!v.length && !it && B < Math.min(L.length - 1, A + 40)) { B++; it--; continue; } if (!v.length) return nope(3); var R = cluster(v, mid, 7), w = [];
          for (q = A; q <= B; q++) { var lm = L[q].t && (K.lone(L[q]) || K.front(L[q])), be = null; if (lm) (MR[lm.t + lm.v] || []).forEach(function (x) { var d = x < R[0] ? R[0] - x : x > R[1] ? x - R[1] : 0; if (d < 40 && (!be || d < be[0])) be = [d, x]; }); if (be && be[0]) v.push(be[1]); } R = cluster(v, mid, 14);
          for (var z = R[0]; z <= R[1]; z++) rows[z].W.forEach(function (x) { (x.S || []).forEach(function (s) { if (b0[s] >= 0) w.push(P[b0[s]].l.ix); }); }); if (!w.length) return nope(4); var C1 = cluster(w, a1, 10), A2 = Math.min(A, C1[0]), B2 = Math.max(B, C1[1]);
          if (R0 && R[0] === R0[0] && R[1] === R0[1] && A2 === A && B2 === B) { var fa = K.front(L[A]); if (fa && up < 12 && A > 0 && L[A - 1].t && !L[A - 1].tb && !(MR[fa.t + fa.v] || []).some(function (x) { return x >= R[0] && x <= R[1]; })) { A--; up++; it--; continue; } break; } R0 = R; A = A2; B = B2; if (B - A > 150 || R[1] - R[0] > 150) return nope(5);
        }
        while (A > 0 && L[A - 1].t && K.lone(L[A - 1])) A--; while (B + 1 < L.length && L[B + 1].t && K.lone(L[B + 1])) B++;
        for (q = A; q <= B; q++) if (L[q].tb || L[q].img) return nope(6); return it < 14 ? { a: A, b: B, r: R0[0], s: R0[1] } : null;
      }
      function paras(sp) {
        var geo = {}, mine = {}, total = 0, words = 0, y, added = [], doubt = 0, tabl = 0, N = [], items = [];
        for (y = sp.a; y <= sp.b; y++) if (!K.lone(L[y])) ((K.front(L[y]) || {}).rest || L[y].t).split(/\s+/).forEach(function (w) { var k = K.low(w); if (!k) return; total++; (mine[k] = mine[k] || []).push(w); });
        var marksIn = {}; for (y = sp.a; y <= sp.b; y++) { var lm = K.lone(L[y]) || K.front(L[y]); if (lm) marksIn[lm.t + lm.v] = 1; }
        var info1 = function (pi) { if (geo[pi]) return geo[pi]; var R = rows.filter(function (r) { return r.pg === pi && r.W.length > 2; }), H = med(R.map(function (r) { return med(r.W.map(function (w) { return w.y1 - w.y0; })); })) || 10, x0 = R.map(function (r) { return r.W[0].x0; }).sort(function (p, q) { return p - q; }), x1 = R.map(function (r) { return r.W[r.W.length - 1].x1; }).sort(function (p, q) { return p - q; }), sp1 = []; for (var i = 1; i < R.length; i++) sp1.push(R[i].W[0].y1 - R[i - 1].W[0].y1); sp1 = sp1.filter(function (d) { return d > H * 0.8 && d < H * 5; }).sort(function (p, q) { return p - q; });
          var W0 = src.pages[pi].w, cross = 0, both = 0; R.forEach(function (r) { var l = r.W.some(function (w) { return w.x1 < W0 * 0.47; }), g = r.W.some(function (w) { return w.x0 > W0 * 0.53; }); if (l && g) { both++; if (r.W.some(function (w) { return w.x0 < W0 * 0.51 && w.x1 > W0 * 0.49; })) cross++; } });
          return (geo[pi] = { H: H, l: x0[Math.floor(x0.length * 0.06)] || 0, r: x1[Math.floor(x1.length * 0.92)] || W0, s: sp1[Math.floor(sp1.length * 0.3)] || H * 1.5, two: both > 14 && cross < both * 0.12 }); };
        var joined = function (v, w) { var i, j; i = v.S && v.S.length ? b0[v.S[v.S.length - 1]] : -1; j = w.S && w.S.length ? b0[w.S[0]] : -1; return i >= 0 && j === i + 1 && P[i].l === P[j].l; };
        var starts = function (q) { var i = b0[q]; return i >= 0 && TL[P[i].l.ix][0] === i; }, ends = function (q) { var i = b0[q]; return i >= 0 && TL[P[i].l.ix][TL[P[i].l.ix].length - 1] === i; };
        var lastX = 0, cur = null, prev = null, lastM = null, fine = function (w) { var T = toks(w); return T.length > 0 && !T.some(function (t) { return !kn(t); }) && !/[\[\]|\\{}~]/.test(w); };
        while (sp.b > sp.a && (!L[sp.b].t || (K.lone(L[sp.b]) && !rowMark(L[sp.b])))) sp.b--; while (sp.a < sp.b && !L[sp.a].t) sp.a++;
        function rowMark(l) { var m = K.lone(l); return (MR[m.t + m.v] || []).some(function (x) { return x >= sp.r && x <= sp.s; }); }
        var ML = []; for (y = sp.a; y <= sp.b; y++) { var mm = K.lone(L[y]) || K.front(L[y]); if (mm) { mm.raw = K.lone(L[y]) ? L[y].t : mm.m; ML.push(mm); } }
        var col = med(rows.slice(sp.r, sp.s + 1).filter(headOf).map(function (r) { return r.W[0].x0; }));
        for (var ri = sp.r; ri <= sp.s; ri++) {
          var r = rows[ri], g = info1(r.pg), Pg = src.pages[r.pg], W1 = r.W.filter(function (w) { return !(w.c < 25 && !K.low(w.t)) && !/^[|_~=«»\\¦]+$/.test(w.t) && !(w.c < 50 && /^[\/!.,:;'‘’`-]+$/.test(w.t)); }); if (!W1.length) continue; if (g.two) return nope(7);
          var tx = W1.map(function (w) { return w.t; }).join(' '), yy = (W1[0].y0 + W1[0].y1) / 2 / Pg.h; if (K.marks.test(one(tx)) || ((yy < 0.08 || yy > 0.93) && /^[-–—\s]*\d{1,3}[-–—\s]*$/.test(tx)) || !/[A-Za-z0-9\u0900-\u097f]/.test(tx)) continue;
          var mt = clean(W1[0].t), mk = null, m = K.lone({ t: mt }); if (m && W1.length > 1 && W1[1].x0 - W1[0].x1 > g.H * 0.25) { if (/\W$/.test(mt) || /^\(/.test(mt) || (marksIn[m.t + m.v] && W1[1].x0 - W1[0].x1 > g.H * 0.8)) mk = m; }
          if (mk && !(marksIn[mk.t + mk.v] || (lastM && lastM.t === mk.t && mk.v === lastM.v + 1))) { if (mk.t === 'a' && mt.length < 3 && !/^\(/.test(mt)) mk = null; }
          // something unreadable where the next number has to stand
          if (!mk && col && W1.length > 1 && Math.abs(W1[0].x0 - col) < g.H * 1.5 && K.low(W1[0].t).length < 4 && !(W1[0].S || []).some(function (q) { return b0[q] >= 0; }) && W1[1].x0 - W1[0].x1 > g.H * 0.8) { var nx = ML.filter(function (x) { return lastM ? x.t === lastM.t && x.v === lastM.v + 1 : x === ML[0]; })[0]; if (nx) { mk = nx; mt = nx.raw; } }
          var junk = false; if (!mk && lastX && W1[0].x0 < lastX - g.H * 0.8) { var J = W1.filter(function (w) { return w.x1 < lastX + g.H * 0.2; }); if (J.length < W1.length && J.length < 4 && !J.some(function (w) { return (w.S || []).some(function (q) { return b0[q] >= 0; }) || K.low(w.t).length > 3; }) && Math.abs(W1[J.length].x0 - lastX) < g.H * 1.2) { W1 = W1.slice(J.length); junk = true; } }
          for (var i = mk ? 2 : 1, wide = 0; i < W1.length; i++) if (W1[i].x0 - W1[i - 1].x1 > g.H * 3.2) wide++; if (wide) tabl++; N.push(ri);
          var bx = mk ? W1[1].x0 : W1[0].x0, ex = W1[W1.length - 1].x1, width = g.r - g.l, mid = Math.abs((W1[0].x0 - g.l) - (g.r - ex)) < g.H * 1.6 && W1[0].x0 - g.l > width * 0.12 && !mk && !(cur && !cur.al && Math.abs(bx - cur.bx) < g.H * 1.2), far = W1[0].x0 - g.l > width * 0.5;
          var pb = prev && W1[0].S && prev.w.S && starts(W1[0].S[0]) && ends(prev.w.S[prev.w.S.length - 1]);
          var fresh = !cur || mk || junk || cur.al !== (far ? 'right' : mid ? 'center' : '') || (prev && prev.pg === r.pg && W1[0].y1 - prev.y > g.s * 1.75) || (prev && !joined(prev.w, W1[mk ? 1 : 0]) && prev.ex + g.H * 1.6 + W1[0].x1 - W1[0].x0 < g.r) || (prev && !cur.al && bx - cur.bx > g.H * 1.8 && cur.n > 1);
          if (fresh) items.push(cur = { m: mk ? mt.replace(/^(\w+)$/, '$1.') : '', W: [], al: far ? 'right' : mid ? 'center' : '', bx: bx, n: 0 }); if (mk) { lastM = mk; lastX = bx; } cur.n++; cur.bx = cur.n > 1 ? Math.min(cur.bx, bx) : bx;
          (mk ? W1.slice(1) : W1).forEach(function (w, i) { cur.W.push(w); w.end = 0; w.dig = Pg.dig; w.pb = !i && !fresh && pb; }); cur.W[cur.W.length - 1].end = 1; prev = { y: W1[0].y1, ex: ex, pg: r.pg, w: W1[W1.length - 1] };
        }
        // numbers the reader did not see at all: put in where exactly as many lines wait for one
        var filled = 0, mOf = function (x) { return x && x.m ? K.lone({ t: x.m }) : null; }, style = function (v, like) { var r = ML.filter(function (x) { return x.v === v && x.t === like.t; })[0]; return r ? r.raw.replace(/^(\w+)$/, '$1.') : like.t === 'n' ? like.m.replace(/\d+/, v) : ''; };
        var fill = function (i, j, v0, need, like) {   // items i..j-1 get the numbers v0, v0+1 …
          var A = items.slice(i, j).filter(function (x) { return !x.al; }); if (need < 1 || A.length !== j - i) return false; var B = A;
          if (B.length < need) { B = []; A.forEach(function (x) { var o = null; x.W.forEach(function (w) { if (!o || w.pb) B.push(o = { m: '', W: [], al: '', bx: x.bx, n: 1 }); o.W.push(w); }); }); }
          if (B.length !== need) return false; var M2 = B.map(function (x, q) { return style(v0 + q, like); }); if (M2.some(function (m) { return !m; })) return false; filled = 1; B.forEach(function (x, q) { x.m = M2[q]; }); items.splice.apply(items, [i, j - i].concat(B)); return true; };
        for (var pass = 0; pass < 3; pass++) {
          var ix = []; items.forEach(function (x, i) { var m = mOf(x); if (m) { m.m = x.m; ix.push([i, m]); } }); var changed = false;
          if (!ix.length) { var c1 = ML.filter(function (x, q) { return x.t === ML[0].t && x.v === ML[0].v + q; }); if (c1.length === ML.length && ML.length > 2 && K.lone({ t: ML[0].raw })) fill(0, items.length, ML[0].v, ML.length, { t: ML[0].t, v: ML[0].v, m: ML[0].raw }); break; }
          for (var q1 = 0; q1 + 1 < ix.length && !changed; q1++) { var a1 = ix[q1], a2 = ix[q1 + 1]; if (a1[1].t === a2[1].t && a2[1].v - a1[1].v > 1 && a2[0] - a1[0] > 1) changed = fill(a1[0] + 1, a2[0], a1[1].v + 1, a2[1].v - a1[1].v - 1, a1[1]); else if (a1[1].t === a2[1].t && a2[1].v - a1[1].v > 1 && a2[0] - a1[0] === 1 && items[a1[0]].W.some(function (w) { return w.pb; })) { var x0 = items[a1[0]], c0 = x0.W.findIndex(function (w) { return w.pb; }), y0 = { m: '', W: x0.W.slice(c0), al: '', bx: x0.bx, n: 1 }; items.splice(a1[0] + 1, 0, y0); x0.W = x0.W.slice(0, c0); changed = fill(a1[0] + 1, a1[0] + 2, a1[1].v + 1, a2[1].v - a1[1].v - 1, a1[1]); if (!changed) { x0.W = x0.W.concat(y0.W); items.splice(a1[0] + 1, 1); } } }
          var hv = {}; items.forEach(function (x) { var m = mOf(x); if (m) hv[m.t + m.v] = 1; });
          if (!changed) { var z1 = ix[ix.length - 1], nd = 0; while (ML.some(function (x) { return x.t === z1[1].t && x.v === z1[1].v + nd + 1 && !hv[x.t + x.v]; })) nd++; if (nd && items.length - z1[0] - 1 > 0) changed = fill(z1[0] + 1, items.length, z1[1].v + 1, nd, z1[1]); }
          if (!changed) { var z0 = ix[0], nb = 0; while (z0[1].v - nb - 1 > 0 && ML.some(function (x) { return x.t === z0[1].t && x.v === z0[1].v - nb - 1 && !hv[x.t + x.v]; })) nb++; if (nb && z0[0] >= 1) { if (z0[1].v - nb === 2 && z0[0] === nb + 1 && !items[0].al) nb++; changed = fill(Math.max(0, z0[0] - nb), z0[0], z0[1].v - nb, nb, z0[1]); } }
          if (!changed) break;
        }
        if (tabl > Math.max(1, N.length * 0.12)) return nope(8);
        var bag = function () { return Object.keys(mine).filter(function (k) { return mine[k].length; }); }, take = function (k) { return mine[k] && mine[k].length ? mine[k].shift() : null; };
        // words both have come first, so that a doubtful word does not take the place of a clear one
        items.forEach(function (it) { it.o = it.W.map(function (w, q) { var k = K.low(w.t); if (!k) return nope(9); words++; if (w.end && /-$/.test(w.t) && it.W[q + 1]) { var j = take(k + K.low(it.W[q + 1].t)); if (j) { it.W[q + 1].gone = 1; return j; } } return w.gone ? '' : take(k); }); });
        // several words on the paper that are one word in the post ("Estt.I/ Estt.II/")
        bag().forEach(function (k) { if (k.length < 5) return; items.some(function (it) { for (var q = 0; q < it.o.length; q++) { if (it.o[q] !== null) continue; for (var t = '', j = q; j < Math.min(it.o.length, q + 6) && it.o[j] === null; j++) { t += K.low(it.W[j].t); if (j > q && Math.abs(t.length - k.length) < 4 && K.apart(t, k) <= Math.max(1, Math.floor(k.length * 0.25))) { it.o[q] = take(k); for (var g = q + 1; g <= j; g++) it.o[g] = ''; return true; } } } return false; }); });
        items.forEach(function (it) { it.o = it.o.map(function (o, q) { if (o !== null) return o; var w = it.W[q], k = K.low(w.t); if (w.gone) return ''; if (!k) return /^[’‘'`´.,:;_~|-]+$/.test(w.t) || w.c < 50 ? '' : w.t;
          var ok1 = fine(w.t) && (w.c > 60 || w.dig), n2 = k.length > 1 && bag().filter(function (x) { return K.apart(x, k) <= Math.max(1, Math.floor(Math.max(x.length, k.length) * 0.34)); })[0];
          if (n2) { var o2 = take(n2); if (fine(o2) && !ok1) return o2; if (/\d/.test(k + n2)) doubt += 3; return w.t; } if (!w.dig && (w.c < 80 || !ok1)) { if (w.c > 60 && k.length > 3) doubt++; return ''; } added.push(w.t); if (!ok1) doubt++; return w.t; }); });
        var lostW = []; bag().forEach(function (k) { mine[k].forEach(function (w) { if (k.length > 2 || /\d/.test(k)) lostW.push(w); }); });
        var I = items.map(function (it) { var s = it.o.filter(Boolean).reduce(function (o, w) { var e = o.slice(-1), h = /^[^A-Za-z0-9"“(\[]+/.exec(w); if (h && /[\/,;:&-]/.test(e) && h[0][0] === e) w = w.slice(1); return o + (o && w ? ' ' : '') + w; }, '').replace(/\s+([,.;:)])/g, '$1'); return { m: it.m, s: K.plain(s), al: it.al, bx: it.bx }; }).filter(function (x) { return x.s || x.m; });
        I.forEach(function (x) { if (x.m && !x.st) { var c0 = x.m.replace(/[^0-9a-z(]/gi, '').replace(/[()]/g, '\\$&'), re = new RegExp('^\\(?' + c0.replace(/^\\\(/, '') + '[.)\\],;:]+\\s*'); x.s = x.s.replace(re, ''); } });
        // one word read in two ways is no lost word
        lostW = lostW.filter(function (w) { var k = K.low(w), i, j, t; for (i = 0; i < added.length; i++) { for (t = '', j = i; j < added.length && j < i + 4; j++) { t += K.low(added[j]); if (t === k || (j === i && K.apart(t, k) <= Math.max(t.length, k.length) * 0.55)) { added.splice(i, j - i + 1); return false; } } } return true; });
        var have = {}; I.forEach(function (x) { var m = x.m && K.lone({ t: x.m }); if (m) have[m.t + m.v] = (have[m.t + m.v] || 0) + 1; });
        var stray = 0; for (y = sp.a; y < sp.b; y++) { var l0 = K.lone(L[y]); if (!l0 || /\W/.test(L[y].t.trim()) || !ML.slice(stray + 1).length || have[l0.t + l0.v] || ML.some(function (x) { return x.t === l0.t && Math.abs(x.v - l0.v) === 1; })) break; stray++; I.splice(stray - 1, 0, { m: '', s: L[y].t, al: '', bx: 0, st: 1 }); } if (stray) ML = ML.slice(stray);
        var inML = {}; ML.forEach(function (m) { inML[m.t + m.v] = 1; }); var alien = I.some(function (x) { var m = x.m && !x.st && K.lone({ t: x.m }); return m && !inML[m.t + m.v] && !inML[m.t + (m.v - 1)] && !inML[m.t + (m.v + 1)]; }), odd1 = filled && I[stray] && !I[stray].m && !I[stray].al && K.lone(L[sp.a + stray]);
        if (alien || ML.some(function (m) { return !have[m.t + m.v] || have[m.t + m.v]-- < 1; }) || I.some(function (x) { return x.st ? false : !x.s || K.lone({ t: x.s }) || /^(?:[(\[]?\d{1,2}[)\]]?\s*){2,}$/.test(x.s); })) return nope(10);
        if (!words || !I.length || lostW.length > Math.max(3, total * 0.1) || added.length > Math.max(4, words * 0.12) || total < 4) return nope(11);
        var R = ''; for (y = sp.a; y <= sp.b; y++) R += bare(L[y].t); var min = Math.min.apply(null, I.map(function (x) { return x.bx; })); I.forEach(function (x) { delete x.bx; delete x.st; });
        return { a: sp.a, b: sp.b, fix: { f: 'relist', w: L[sp.a].w0, R: R, I: I, src: 1 }, sure: !odd1 && !I.some(function (x) { var m = x.m && K.lone({ t: x.m }); return m && m.t !== 'a' && x.s.split(' ').some(function (w) { var q = /^\(?\w+[.)]$/.test(w) && K.lone({ t: w }); return q && q.t === m.t && q.v === m.v + 1; }); }) && lostW.length <= total * 0.01 && added.length <= Math.max(2, words * 0.04) && doubt <= Math.max(1, words * 0.03) && !tabl, lost: lostW, added: added, doubt: doubt, n: N.length, box: [rows[sp.r].pg, [].concat.apply([], rows.slice(sp.r, sp.s + 1).filter(function (r) { return r.pg === rows[sp.r].pg; }).map(function (r) { return r.W; }))] };
      }
    }
    // the check once more, now knowing which odd words stand so in the file
    // What is still apart: each number is moved to the line that it stands before on the page; no word is touched
    function pins(done) {
      var rowOf = [], first = {}, busy = {}, out = [], MR = {}, TX = {}; P.forEach(function (t, q) { if (first[t.l.ix] === undefined) first[t.l.ix] = q; });
      done.forEach(function (z) { for (var q = z.a; q <= z.b; q++) busy[q] = 1; }); F0.forEach(function (f) { if (/^num12?$/.test(f.c) && !f.may) f.at.forEach(function (i) { if (wrong[i] || !(good[i] || f.sure)) return; busy[i] = 1; for (var y = i + 1; y < L.length; y++) if (L[y].t) { busy[y] = 1; break; } }); if (f.c === 'nums' && f.sure && f.fix) for (var q = f.at[0]; q <= f.at[1]; q++) busy[q] = 1; });
      rows.forEach(function (r, ri) {
        if (r.W.length < 2) return; var t = r.W[0].t.replace(/^[|'‘’`.]+(?=.)/, '').replace(/^([(\[]?)[lI|](?=[.)\],;:]|$)/, '$11').replace(/[;,:]$/, '.'), m = K.lone({ t: t }), H = r.W[1].y1 - r.W[1].y0; if (!m || !/\W/.test(t)) return;
        for (var q = 2; q < r.W.length; q++) if (r.W[q].x0 - r.W[q - 1].x1 > H * 3) return;
        var tx = '', t3 = r.W.slice(1, 6).map(function (w) { return K.low(w.t); }); for (q = 0; q < t3.length && (tx.length < 12 || q < 3); q++) tx += t3[q]; if (tx.length > 9) (TX[m.t + m.v] = TX[m.t + m.v] || []).push({ ri: ri, tx: tx, w: r.W, pg: r.pg });
        var N = []; r.W.slice(1, 5).forEach(function (w) { N = N.concat(w.S || []); }); for (q = 0; q < Math.min(2, N.length - 1); q++) { var x = b0[N[q]], y = b0[N[q + 1]]; if (x >= 0 && y === x + 1 && P[x].k.length + P[y].k.length > 4) break; } if (q >= Math.min(2, N.length - 1)) return;
        x -= q; var f1 = x >= 0 ? first[P[x].l.ix] : -1; if (x > f1 && x - f1 < 4) x = f1; if (x < 0 || (q && P[x].l !== P[x + q].l)) return; (MR[m.t + m.v] = MR[m.t + m.v] || []).push({ ri: ri, p: x, w: r.W, pg: r.pg });
      });
      var sub = function (h, r) { var f = K.front(h); return f.v === 1 && f.t !== r.t && /^[(\[]?\w{1,3}\)/.test(h.t); };   // "2." before "a) …"
      var opens = function (t, at) { var a = t.slice(0, at).trim(), b = t.slice(at).trim(); return /[.;:)\]?!…]$|[-–—]$|\b(and|or)$/.test(a) || /^["“‘'(]?[A-Z\u0900-\u097f]/.test(b) && !/\b(the|of|in|to|for|by|an?|and|or|with|from|on|at|this|that|its|such|under|is|are|be|as|per|no|shri|smt|dr|mr)$|,$/i.test(a); };
      var pin = []; L.forEach(function (l) {
        if (l.tb || busy[l.ix] || !/^[(\[]?\w{1,5}[.)\]]+$/.test((l.t || '').trim())) return; var r = K.lone(l); if (!r) return; var C1 = (MR[r.t + r.v] || []).filter(function (c) { var h = P[c.p].l; return !h.tb && !c.u && !busy[h.ix] && Math.abs(h.ix - l.ix) < 16 && !K.lone(h) && !K.lone({ t: h.t.slice(0, P[c.p].at).trim() }) && !/^\W*$/.test(P[c.p].k) && (first[h.ix] === c.p ? !K.front(h) || sub(h, r) : opens(h.t, P[c.p].at)); }).sort(function (x, y) { return Math.abs(P[x.p].l.ix - l.ix) - Math.abs(P[y.p].l.ix - l.ix); });
        // the same words stand more than once in the file: by the words themselves
        if (!C1.length) { var C2 = []; (TX[r.t + r.v] || []).forEach(function (c) { for (var q = Math.max(0, l.ix - 15); q < Math.min(L.length, l.ix + 16); q++) { var h = L[q]; if (!h.t || h.tb || busy[q] || K.lone(h)) continue; for (var z = first[q]; z !== undefined && z < P.length && P[z].l === h; z++) { if (c.tx.indexOf(P[z].k) !== 0) continue; for (var g = z, a1 = ''; g < P.length && P[g].l === h && a1.length < c.tx.length; g++) a1 += P[g].k; if (a1.slice(0, c.tx.length) === c.tx && z === first[q] && !K.front(h) && !K.lone({ t: h.t.slice(0, P[z].at).trim() })) { C2.push({ p: z, w: c.w, pg: c.pg, d: Math.abs(q - l.ix) }); break; } } } });
          C2.sort(function (x, y) { return x.d - y.d; }); if (C2.length && !C2.some(function (x) { return x.p !== C2[0].p && x.d === C2[0].d; })) C1 = [C2[0]]; }
        if (!C1.length || (C1[1] && Math.abs(P[C1[1].p].l.ix - l.ix) === Math.abs(P[C1[0].p].l.ix - l.ix))) return; C1[0].u = 1; pin.push({ l: l, c: C1[0], h: P[C1[0].p].l, a: Math.min(l.ix, P[C1[0].p].l.ix), b: Math.max(l.ix, P[C1[0].p].l.ix) }); });
      pin.sort(function (x, y) { return x.a - y.a; }); var G2 = []; pin.forEach(function (x) { var g = G2[G2.length - 1]; if (g && x.a <= g.b) { g.b = Math.max(g.b, x.b); g.p.push(x); } else G2.push({ a: x.a, b: x.b, p: [x] }); });
      G2.forEach(function (g) {
        var I = [], R = '', left = 0, box = [], bad = false, on = {}; g.p.forEach(function (x) { on[x.l.ix] = 1; if (!box.length || box.pg === x.c.pg) { box.pg = x.c.pg; box = Object.assign(box.concat(x.c.w), { pg: x.c.pg }); } });
        for (var q = g.a; q <= g.b; q++) { var l = L[q]; if (l.tb || l.img || busy[q]) { bad = true; break; } if (!l.t) continue; R += l.t.replace(/\s+/g, ''); if (on[q]) continue; if (K.lone(l)) left++;
          var cut = g.p.filter(function (x) { return x.h === l; }).map(function (x) { return [first[l.ix] === x.c.p ? 0 : P[x.c.p].at, x.l.t.trim()]; }).sort(function (x, y) { return x[0] - y[0]; }); if (!cut.length || cut[0][0] > 0) cut.unshift([0, '']);
          cut.forEach(function (c, i) { var e = i + 1 < cut.length ? cut[i + 1][0] : l.t.length, t = l.t.slice(c[0], e).trim(); if (t) I.push({ m: c[1].replace(/^(\w+)$/, '$1.'), s: t, al: '' }); }); }
        if (bad || !I.length || I.length > 60) return; out.push({ a: g.a, b: g.b, first: L[g.a], box: [box.pg, box], sure: !left, lost: [], added: [], fix: { f: 'relist', w: L[g.a].w0, R: R, I: I } });
      });
      return out;
    }
    // And what those two leave: the whole run of numbers against the lines and the rows, in order
    function thirds(done) {
      var busy = {}, out = [], rOf = {}, tOf = {}, X = L.filter(function (l) { return l.t && !l.tb; }), rx = rows.map(function (r) { return r.W.map(function (w) { return w.t; }).join(' '); }); rows.forEach(function (r, ri) { r.W.forEach(function (w) { (w.S || []).forEach(function (q) { rOf[q] = ri; }); }); }); P.forEach(function (t, q) { (tOf[t.l.ix] = tOf[t.l.ix] || []).push(q); }); done.forEach(function (z) { for (var q = z.a; q <= z.b; q++) busy[q] = 1; });
      var G3 = third(X.map(function (l) { return l.t; }), rx).map(function (f) { var ks = Object.keys(f.o).map(Number), a = Math.min.apply(null, ks.concat(ks.map(function (k) { return f.o[k][0]; }))), b = Math.max.apply(null, ks.concat(ks.map(function (k) { return f.o[k][0]; }))); return { a: a, b: b, o: f.o }; }).sort(function (x, y) { return x.a - y.a; }), M3 = [];
      G3.forEach(function (g) { var p = M3[M3.length - 1]; if (p && g.a <= p.b) { p.b = Math.max(p.b, g.b); Object.keys(g.o).forEach(function (k) { p.o[k] = g.o[k]; }); } else M3.push(g); });
      M3.forEach(function (g) {
        var I = [], R = '', bad = false, to = {}, sure = true, ga = X[g.a].ix, gb = X[g.b].ix, q; for (q = ga; q <= gb; q++) if (busy[q] || L[q].tb || L[q].img) bad = true; if (bad || g.b - g.a > 70) return;
        Object.keys(g.o).forEach(function (k) { var z = g.o[k], d0 = (X[k].t.match(/\d+/) || [''])[0], d1 = (z[1].match(/\d+/) || [''])[0]; to[z[0]] = z[1]; if (d0 && d1 && d0 !== d1) sure = false; });
        for (q = g.a; q <= g.b; q++) { R += X[q].t.replace(/\s+/g, ''); if (!g.o[q]) I.push({ m: to[q] || '', s: X[q].t, al: '' }); }
        // the number just before the run belongs to its first line: "(iv)", then "(v)", "(vi)" and three lines
        var pre = X[g.a - 1], pm = I.length > 1 && !I[0].m && I[1].m && pre && K.lone(pre) && pre.t.trim(), vo = function (m) { m = m.replace(/[^\w]/g, '').toLowerCase(); var r = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12 }; return /^\d+$/.test(m) ? { n: +m } : { r: r[m], a: m.length === 1 ? m.charCodeAt(0) : 0 }; };
        if (pm && !busy[pre.ix] && (pm[0] === '(') === (I[1].m[0] === '(') && !K.lone({ t: I[0].s })) { var v1 = vo(pm), v2 = vo(I[1].m); if (v1.n && v2.n === v1.n + 1 || v1.r && v2.r === v1.r + 1 || v1.a && v2.a === v1.a + 1) { I[0].m = pm; R = pre.t.replace(/\s+/g, '') + R; ga = pre.ix; } }
        var bx = null; for (q = g.a; q <= g.b && !bx; q++) if (to[q]) (tOf[X[q].ix] || []).some(function (t) { var ro = a0[t] >= 0 && rows[rOf[a0[t]]]; if (ro) bx = [ro.pg, ro.W]; return !!ro; });
        out.push({ a: ga, b: gb, first: X[g.a], box: bx || [0, null], sure: sure, lost: [], added: [], fix: { f: 'relist', w: L[ga].w0, R: R, I: I } });
      });
      return out;
    }
    var PS = passages(); PS = PS.concat(thirds(PS)); PS = PS.concat(pins(PS)); var drop = function (F, no) { var o = F.filter(function (f) { return !no(f); }); ['L', 'ctx', 'all', 'words', 'lines', 'tables'].forEach(function (k) { o[k] = F[k]; }); return o; };
    info.ok = Object.keys(ok).slice(0, 400); var F = C.check(rec, { ok: info.ok }), G = {}, pics = [];
    PS.forEach(function (z) {
      F = drop(F, function (f) { return (f.c === 'nums' || f.c === 'nums2') && f.at[0] <= z.b && f.at[1] >= z.a; }); for (var q = z.a; q <= z.b; q++) taken[q] = 1;
      F.forEach(function (f) { if (/^num12?$/.test(f.c)) { f.fix.A = f.fix.A.filter(function (x, i) { return !(f.at[i] >= z.a && f.at[i] <= z.b); }); f.at = f.at.filter(function (i) { return !(i >= z.a && i <= z.b); }); f.n = f.fix.A.length; } }); F = drop(F, function (f) { return /^num12?$/.test(f.c) && !f.n; });
      var c = ctx(z.first, 0, 0), f = { k: 'align', c: 'nums', src: 1, t: 'Numbers and lines are out of order; set up again as in the original file', x: [K.cut(L.slice(z.a, z.b + 1).map(function (l) { return l.t; }).join(' / '), 110), ' ¶ ', z.fix.I.slice(0, 3).map(function (x) { return ((x.m ? x.m + ' ' : '') + x.s).slice(0, 40); }).join(' / ') + ' …'], g: [c], n: z.fix.I.length, fix: z.fix, sure: z.sure, lost: z.lost, added: z.added, at: [z.a, z.b] }; F.push(f); if (z.box[1]) pics.push([f, z.box[0], z.box[1], 1]);
    });
    // a lone number that stands before its line on the paper too: joined for certain
    var more = []; F.forEach(function (f) {
      if (!/^num12?$/.test(f.c)) return; var y = [], n = []; f.at.forEach(function (i, q) { (wrong[i] ? n : y).push(q); }); if (!n.length) { if (f.at.every(function (i) { return good[i]; })) f.sure = true; return; } var part = function (q) { return { at: q.map(function (i) { return f.at[i]; }), A: q.map(function (i) { return f.fix.A[i]; }) }; }, no = part(n);
      if (y.length) { var g2 = {}, k; for (k in f) g2[k] = f[k]; g2.fix = { f: 'relists', A: no.A }; g2.at = no.at; g2.n = no.at.length; g2.sure = false; g2.x = [no.A[0].I[0].m, ' ¶ ', K.cut(no.A[0].I[0].s, 70)]; more.push(g2); var yes = part(y); f.fix = { f: 'relists', A: yes.A }; f.at = yes.at; f.n = yes.at.length; f.x = [yes.A[0].I[0].m, ' ¶ ', K.cut(yes.A[0].I[0].s, 70)]; f.sure = f.sure || f.at.every(function (i) { return good[i]; }); } else f.sure = false; }); more.forEach(function (f) { F.push(f); }); K.twins(F);
    E.forEach(function (e) {
      if (taken[e.l.ix]) return; var w = F.filter(function (f) { return f.c === 'word' && f.w && (f.w === e.w || (f.fix && f.fix.from === e.w)); })[0];
      if (w) { if (w.to === e.to) { if (e.sure) w.sure = true; e.f = w; return; } if (e.c === 'src') F.splice(F.indexOf(w), 1); }
      var k = e.c + '|' + e.w + '|' + e.to, f = e.w && e.c !== 'num' && G[k], c = ctx(e.l, e.at, e.len || 0); if (!e.w) c = [c[0], '', c[2], c[3]];
      if (!e.w) { var fr = ctx(e.l, e.at - 1, 1); c = [fr[0].slice(1) + fr[1], '', fr[2], fr[3]]; }
      if (f) { if (f.fix.A.length < 60) { f.fix.A.push({ g: c, to: e.to }); if (f.g.length < 12) f.g.push(c); f.n++; f.sure = f.sure && e.sure; e.f = f; } return; }
      f = e.f = G[k] = { k: 'spell', c: e.c, src: 1, w: e.w, to: e.to, t: e.t, x: K.around(e.l.t, e.at, e.len), sure: e.sure, fix: { f: 'puts', A: [{ g: c, to: e.to }] }, g: [c], n: 1 }; F.push(f); pics.push([f, e.B[0].pg, e.B.map(function (q) { return q.wd; })]);
    });
    lost.slice(0, 12).forEach(function (z) { var c = ctx(z.last.l, 0, 0), f = { k: 'spell', c: 'gone', src: 1, t: 'Lines of the original file that the post does not have', x: [K.cut(z.t, 220), '', ''], to: '', fix: { f: 'addp', g: c, s: z.t }, g: [c], n: 1 }; F.push(f); var B = []; z.ls.forEach(function (l) { B = B.concat(l); }); pics.push([f, z.pi, B]); });
    info.t = 'The original file was read word by word (' + what + '): ' + (Math.round(same * 1000) / 10) + '% of the post’s words stand so in it.'; F.push(info);
    // for what a person has to decide, the place is cut out of the original page
    var im = {}, go = Promise.resolve(); pics.filter(function (p) { return !p[0].sure; }).slice(0, 25).forEach(function (p) {
      go = go.then(function () { var pg = src.pages[p[1]]; if (!pg.pic) return null; return im[p[1]] || (im[p[1]] = image(pg.pic.u)); }).then(function (img) {
        if (!img || !p[2].length) return; var pg = src.pages[p[1]], k = pg.pic.k, B = p[2], H = med(B.map(function (w) { return w.y1 - w.y0; })) * k, x0 = Math.min.apply(null, B.map(function (w) { return w.x0; })) * k, x1 = Math.max.apply(null, B.map(function (w) { return w.x1; })) * k, y0 = Math.min.apply(null, B.map(function (w) { return w.y0; })) * k, y1 = Math.max.apply(null, B.map(function (w) { return w.y1; })) * k, one2 = !p[3] && y1 - y0 < H * 1.8;
        var X = Math.max(0, x0 - (one2 ? 150 : 12)), Y = Math.max(0, y0 - H * 0.6), w = Math.min(pg.pic.w, x1 + (one2 ? 150 : 12)) - X, h = Math.min(pg.pic.h, y1 + H * 0.6, y0 + 520) - Y, c = D.createElement('canvas'), z = Math.min(1, 620 / w); c.width = Math.round(w * z); c.height = Math.round(h * z); var cx = c.getContext('2d'); cx.drawImage(img, X, Y, w, h, 0, 0, c.width, c.height);
        if (one2) { cx.fillStyle = 'rgba(255,214,64,.38)'; cx.fillRect((x0 - X - 2) * z, (y0 - Y - 2) * z, (x1 - x0 + 4) * z, (y1 - y0 + 4) * z); } p[0].pic = c.toDataURL('image/jpeg', 0.7); });
    });
    return go.then(function () { F.two = sides(L, P, S, a, b, src, seenL, E).map(function (r) { var f = function (x) { return x[1] && x[1] !== 1 ? [x[0], x[1].f ? C.key(x[1].f) : 1, x[1].f ? x[1].to : ''] : x; }; return { l: r.l.map(f), r: r.r.map(f), p: r.p, only: r.only }; }); return F; });
    });
  }
  W.RLSource = { read: read, compare: compare, stop: function () { if (W.RLScanX && W.RLScanX.done) W.RLScanX.done(); }, _rows: rowsOf, _toks: toks, _pair: pair };
})(window, document);
