/* Postal Rulings: takes the printed page lines (running footers and headers, page numbers, eOffice
   and scanner marks) out of a blog post on screen. The first part is the same code that stands in
   index.html, cozy.html, fireside.html and sapphire.html: change all five together. */
// Page furniture out of extracted posts: running footers/headers ("This is a digitally signed Gazette",
// "Authenticity may be verified through …", "Page 2 of 5"), page numbers, thin rule images, the large
// gaps left at every page break, and sentences cut in two by a page break are joined again.
(function (W) {
  var FOOT = /^(this is a digitally signed (gazette|document|copy)\.?|authenticity (of this (document|gazette) )?(may|can) be verified\b.*|digitally signed by\b.*|signature not verified\b.*|date\s*:\s*\d{4}[.\-\/]\d{2}[.\-\/]\d{2}[\s\d:+.\-]*|page\s*[-–]?\s*\d{1,3}(\s*(of|\/)\s*\d{1,3})?\s*[-–]?|downloaded from\b.*|printed (by|at) the\b.*government press.*)$/i;
  var NUM = /^[\-–(\[]?\s*\d{1,3}\s*[\-–)\]]?$/;
  var WEB = /(https?:\/\/|www\.|\.gov\.in\b|\.nic\.in\b)/i;
  // The same footers when they sit inside a paragraph (an earlier step joined the page's lines).
  var INL = [/this is a digitally signed (gazette|document|copy)\.?/gi,
    /authenticity (of this (document|gazette) )?(may|can) be verified (through|at|on|from)\s*(<a\b[^>]*>[^<]*<\/a>|https?:\/\/[^\s<]+)?/gi,
    /[Dd]igitally [Ss]igned [Bb]y\s+[A-Z][\w.]*(\s+[A-Z][\w.]*){0,3}/g,
    /date\s*:\s*\d{4}\.\d{2}\.\d{2}\s+\d{2}:\d{2}(:\d{2})?\s*[+\-]\d{2}:?\d{2}/gi];
  var SP = '(?:\\s|&nbsp;|<br\\s*\\/?>)*';
  function inlineClean(s) {
    var hit = false;
    INL.forEach(function (re) { s = s.replace(re, function () { hit = true; return '\u0001'; }); });
    if (!hit) return null;
    // The page number printed next to the footer goes with it.
    s = s.replace(new RegExp('\\u0001' + SP + '\\(?\\d{1,3}\\)?(?=\\s|&nbsp;|<|$)', 'g'), '\u0001');
    s = s.replace(new RegExp('(?:\\s|&nbsp;)*\\u0001(?:' + SP + '\\u0001)*(?:\\s|&nbsp;)*', 'g'), ' ');
    return s;
  }
  function key(t) { return String(t || '').toLowerCase().replace(/\d+/g, '#').replace(/[\s\u00a0\u200b]+/g, ' ').trim(); }
  function txt(el) { return String(el.textContent || '').replace(/[\u00a0\u200b]/g, ' ').replace(/\s+/g, ' ').trim(); }
  function topPt(el) {
    var st = el.getAttribute('style') || '', m = /margin-top\s*:\s*([\d.]+)(pt|px)/i.exec(st) || /margin\s*:\s*([\d.]+)(pt|px)/i.exec(st);
    return m ? (m[2] === 'px' ? +m[1] * 0.75 : +m[1]) : 0;
  }
  function setTop(el, pt) {
    var st = el.getAttribute('style') || '';
    if (/margin-top\s*:/i.test(st)) st = st.replace(/margin-top\s*:\s*[\d.]+(pt|px)/i, 'margin-top:' + pt + 'pt');
    else st = st.replace(/margin\s*:\s*[\d.]+(pt|px)/i, 'margin:' + pt + 'pt');
    el.setAttribute('style', st);
  }
  // ---- Printed page lines: eOffice stamps, "Page 6 of 11", "2 | P a g e", Gazette page headers, scanner
  // marks, "P.T.O.", and any title that is printed again at each page break. ----
  var STAMP = /^(generated from e-?\s?office by\b.*|(scanned|created) (by|with|using) .{0,20}scan(ner)?( app)?\.?|downloaded on\s*:?\s*\d.*|\(?p\.?\s?t\.?\s?o\.?\)?|\(?cont(d|inued)\b[\s.…]*(on (page|next page)\s*)?(\d{1,3}\s*)?[\/\-–\s.…]*\)?|(-{1,2}|[-–—]?\s?:{1,2}[-–—]?|[–—]|\/\/|\.\.|~)\s*\d{1,3}\s*(-{1,2}|[-–—]?:{1,2}\s?[-–—]?|[–—]|\/\/|\.\.|~))$/i;
  var GAZ = /^(\d{1,4}\s*)?([\[{(]?\s*(part|sec)\b.{0,60}[\]})]?\s*)?the gazetter? of india\s*[:;.\-–—]?\s*extraordinary\b.{0,70}$/i;
  var GAZH = /^(\d{1,4}\s*)?(\[?\s*भाग.{0,40})?भारत.{0,30}[:;]\W{0,3}असाधारण.{0,60}$/;
  var FILENO = /^file no\.?\s*(.+?)\s*\(computer no\.?\s*\d+\s*\)$/i;
  var ISSUE = /^([iI]\/)?\d{4,}\/20\d\d(\/\S.{0,60})?$/;
  var PGOF = /(^|[\s|\-–(])page\s*(no\.?)?\s*[-–:]?\s*(\d{1,4})\s*(of|\/)\s*(\d{1,4})\s*[-–|)]*$/i;
  var PGBAR = /(^|\s)(\d{1,4}\s*\|\s*p\s?a\s?g\s?e|p\s?a\s?g\s?e\s*\|\s*\d{1,4})(?=\s|$|[-–])/i;
  var PGEND = /\s[-–|]?\s*page\s*(no\.?)?\s*[-–:]?\s*(\d{1,4})$/i;
  var HEADNO = /(form|forms|gfr|appendix|annexure|annex|chapter|rule|rules|section|sec|schedule|part|table|figure|fig|para|item|step|no|question|case|illustration|example|unit|module|exercise|level|grade|volume|vol|tier|version|article|clause|statement|proforma|phase|stage|zone|group|class|type|sop|slab|option|year|dated?|rs|image|images|screen|screenshot|photo|picture|slide|sr|sl|serial|code|page|day|team|post)\s*[.:\-–—(]*\s*$/i;
  var LETTER = /^(government of india\b.*|bharat sarkar|भारत सरकार|ministry of\b.*|department of\b.*|o\/o\b.*|office of\b.*|office memorandum|memorandum|notification|circular|order|orders|corrigendum|addendum|new delhi\b.*|dak bhawan\b.*|sansad marg\b.*|subject|sub|to|sir|madam|copy to|dated?\b.*|yours faithfully.*|sd\/?-?.*|encl.*|annexure.*|appendix.*|schedule.*|form\b.*|chapter\b.*|part\b.*|section\b.*|table\b.*|figure\b.*|note.*|total.*|remarks|yes|no|nil)[.:,\-\s]*$/i;
  // Blanks of a form, list items and instructions: never a page title, however often they repeat.
  var KEEP = /(:|;|_{3,}|\.{4,}|…{2,})\s*$|_{4,}|\.{6,}|^[#*•∙▪◦➢⮚\u2022\uf0b7(]|^\[\s*(?!part\b|भाग)|^(place|signature|name|address|counter ?sign|designation|explanations?|important|press|click|select|view|enter|note|strike|government of india['’]?s? (decision|order|instruction)|s[lr]?\.?\s?no\b|code|amount|date|rs\b|total)/i;
  var GAZP = /^\[?\s*part\s+[ivx1l]+\s*[-–—]+\s*sec(tion)?\.?\s*\d.{0,20}\]$/i;
  // T: the text of each line of the post, in order. Gives back the lines that go.
  function scan(T) {
    var n = T.length, gone = {}, base = {}, cnt = {}, i, at = [], sum = 0, pg = {}, off = 0;
    for (i = 0; i < n; i++) { at[i] = sum; sum += T[i].length; }
    for (i = 0; i < n; i++) if (T[i] && T[i].length <= 160) { var k0 = key(T[i]); cnt[k0] = (cnt[k0] || 0) + 1; }
    var full = [];                                   // the lines with words or figures in them
    for (i = 0; i < n; i++) if (T[i]) full.push(i);
    for (i = 0; i < n; i++) {
      var t = T[i]; if (!t || t.length > 260) continue;
      if (/^generated from e-?\s?office by\b/i.test(t)) { gone[i] = 1; off++; continue; }
      if (t.length > 200) continue;
      if (FOOT.test(t) || (cnt[key(t)] >= 3 && WEB.test(t))) base[i] = 1;
      if (base[i] || STAMP.test(t) || (GAZP.test(t) && cnt[key(t)] >= 2)) gone[i] = 1;
      // the first page's own title line carries no page number and stays
      else if ((GAZ.test(t) || GAZH.test(t)) && /\d/.test(t) && (/part|sec\.|भाग/i.test(t) || /^\d|\d$/.test(t)) && !/no\.?\s*\d|सं/i.test(t)) gone[i] = 1;
    }
    // "File No. … (Computer No. …)" printed on top by eOffice; one stays where the number is given nowhere else.
    var files = {}, all = null;
    for (i = 0; i < n; i++) {
      var m = T[i] && T[i].length < 200 && FILENO.exec(T[i]); if (!m) continue;
      var f = m[1].toLowerCase().replace(/\s+/g, '');
      if (files[f] === undefined) { if (all === null) all = T.filter(function (x) { return !FILENO.test(x); }).join('\n').toLowerCase().replace(/[ \t]+/g, ''); files[f] = all.indexOf(f) >= 0 ? 1 : 0; }
      if (files[f]) gone[i] = 1; files[f]++;
    }
    // Page numbers with a running title: "INDIA POST – APT Page 17 of 33".
    var tail = {}, rest = {}, tot = {};
    for (i = 0; i < n; i++) {
      if (gone[i] || !T[i]) continue;
      var p = PGOF.exec(T[i]), b = p ? null : (T[i].length <= 200 ? PGBAR.exec(T[i]) || PGEND.exec(T[i]) : null); if (!p && !b) continue;
      if (p && (+p[3] > +p[5] || +p[5] > 2000)) continue;
      var r = key(T[i].replace(p ? PGOF : PGBAR.test(T[i]) ? PGBAR : PGEND, ' ')).replace(/^[\s|\-–]+|[\s|\-–]+$/g, '');
      tail[i] = r; rest[r] = (rest[r] || 0) + 1; if (p) tot[p[5]] = (tot[p[5]] || 0) + 1;
    }
    var cutp = {};
    Object.keys(tail).forEach(function (s) {
      var q = +s, of = PGOF.exec(T[q]), bar = PGBAR.test(T[q]);
      if (!tail[q]) { gone[q] = 1; pg[q] = 1; return; }
      if (T[q].length <= 200 && rest[tail[q]] >= (of ? 2 : 3)) { gone[q] = 1; pg[q] = 1; return; }
      if (of ? tot[of[5]] >= 2 : bar) cutp[q] = 1;   // the page number alone goes, the words before it stay
    });
    // "CGHS MoA: Ver 1.0/Year - 2025 12 of 41": the same words, counting up to the same last page
    var ofn = {}; for (i = 0; i < n; i++) { var y = !gone[i] && T[i].length <= 160 && /^(.{6,}?)\s(\d{1,4})\s*of\s*(\d{1,4})$/i.exec(T[i]); if (y && +y[2] <= +y[3]) (ofn[y[1] + '|' + y[3]] || (ofn[y[1] + '|' + y[3]] = [])).push([i, +y[2]]); }
    Object.keys(ofn).forEach(function (z) { var L = ofn[z]; if (L.length >= 3 && L.filter(function (x, q) { return q && x[1] <= L[q - 1][1]; }).length <= L.length * 0.2) L.forEach(function (x) { gone[x[0]] = 1; pg[x[0]] = 1; }); });
    // "7/26" on a line of its own, counting up to the same last page
    var sl = {}; for (i = 0; i < n; i++) { var h = !gone[i] && /^(\d{1,3})\s*\/\s*(\d{1,3})$/.exec(T[i]); if (h && +h[1] <= +h[2]) (sl[h[2]] || (sl[h[2]] = [])).push([i, +h[1]]); }
    Object.keys(sl).forEach(function (z) { var L = sl[z]; if (L.length >= 3 && L.length >= z * 0.5 && L.every(function (x, q) { return !q || x[1] > L[q - 1][1]; })) L.forEach(function (x) { gone[x[0]] = 1; pg[x[0]] = 1; }); });
    // Lone page numbers: 2, 3, 4 … a page's length apart, with a repeated line or a cut sentence beside them.
    var nums = [];
    full.forEach(function (x, j) { if (!gone[x] && /^\d{1,4}$/.test(T[x]) && !(+T[x] >= 1900 && +T[x] <= 2100)) nums.push({ i: x, j: j, v: +T[x] }); });
    var best = [];
    for (var a = 0; a < nums.length && a < 400; a++) {
      if (best.indexOf(nums[a]) >= 0) continue;
      var ch = [nums[a]], last = nums[a];
      for (var c = a + 1; c < nums.length; c++) { var d = nums[c].v - last.v, g = at[nums[c].i] - at[last.i]; if (g > 24000) break; if (d >= 1 && d <= 2 && g >= 250) { ch.push(nums[c]); last = nums[c]; } }
      if (ch.length > best.length) best = ch;
    }
    if (best.length >= 5) {
      var gaps = []; for (i = 1; i < best.length; i++) gaps.push(at[best[i].i] - at[best[i - 1].i]); gaps.sort(function (x, y) { return x - y; });
      var cutS = 0, rep = 0;
      best.forEach(function (e) {
        var u = T[full[e.j - 1]] || '', w = T[full[e.j + 1]] || ''; if (!/[A-Za-z\u0900-\u0d7f]{3}/.test(u + ' ' + w)) return;
        if (/[a-z,;\-]$/.test(u) && /^[a-z(]/.test(w)) cutS++;
        if (cnt[key(u)] >= 3 || cnt[key(w)] >= 3 || gone[full[e.j - 1]] || gone[full[e.j + 1]]) rep++;
      });
      // most of the bare numbers between its two ends belong to it: a table's figures do not
      var span = nums.filter(function (e) { return e.i >= best[0].i && e.i <= best[best.length - 1].i; }).length;
      if (best.length >= span * 0.6 && gaps[gaps.length >> 1] >= 900 && (cutS >= best.length * 0.2 || rep >= best.length * 0.5)) best.forEach(function (e) { gone[e.i] = 1; pg[e.i] = 1; });
    }
    // web links repeated inside a list or table are not page breaks: a page's length lies between those
    var links = [], lg = []; for (i = 0; i < n; i++) if (base[i] && !FOOT.test(T[i])) links.push(i);
    for (i = 1; i < links.length; i++) lg.push(at[links[i]] - at[links[i - 1]]); lg.sort(function (x, y) { return x - y; });
    var weak = {}; if (lg.length && lg[lg.length >> 1] < 600) links.forEach(function (x) { weak[x] = 1; });
    function brkAt(x) { return gone[x] && !weak[x]; }
    // A title printed again at each page break goes with the page number beside it.
    var pos = {}; full.forEach(function (x, j) { pos[x] = j; });
    function edge(t) {                                // [title without its page number, page number]
      var m = /^(\d{1,4})\s+(\D.*)$/.exec(t); if (m && t.length > 8) return [m[2], +m[1]];
      m = /^(.*\D)\s*?(\d{1,4})$/.exec(t); if (m && !HEADNO.test(m[1]) && /[\s|:\-–\]]$/.test(m[1])) return [m[1].trim(), +m[2]];
      return [t, null];
    }
    for (var round = 0; round < 6; round++) {
      var G = {}, brk = Object.keys(gone).length, more = 0; if (!brk) break;
      full.forEach(function (x, j) {
        var t = T[x]; if (gone[x] || t.length > 160 || KEEP.test(t) || LETTER.test(t) || HEADS.test(t) || t.replace(/[^A-Za-z\u0900-\u0d7f]/g, '').length < 4) return;
        var e = edge(t), k = e[0].toLowerCase().replace(/\s+/g, ' ');
        (G[k] || (G[k] = [])).push({ i: x, j: j, v: e[1] });
      });
      Object.keys(G).forEach(function (k) {
        var L = G[k], N = L.length, num = L.filter(function (e) { return e.v !== null; }).length >= N * 0.7;
        if (N < (num ? 3 : 4)) return;
        var let4 = k.replace(/[^a-z\u0900-\u0d7f]/g, '').length; if (let4 < 10 && !/\S\s+\S/.test(k) && N < 8) return;
        // it stands right beside the page number (or another page line), always on the same side
        var near = N >= 8 ? 2 : 1, sideA = 0, sideB = 0;
        var by = L.filter(function (e) { var A = 0, B = 0; for (var q = 1; q <= near; q++) { if (brkAt(full[e.j - q])) A = 1; if (brkAt(full[e.j + q])) B = 1; } sideA += A; sideB += B; return A || B; });
        if (by.length < 3 || by.length < N * 0.7 || Math.max(sideA, sideB) < by.length * 0.8) return;
        var up = true, z = null, gp = [];
        by.forEach(function (e, q) { if (e.v !== null) { if (z !== null && e.v <= z) up = false; z = e.v; } if (q) gp.push(at[e.i] - at[by[q - 1].i]); });
        if (!up) return; gp.sort(function (x, y) { return x - y; }); if (gp[gp.length >> 1] < 200) return;
        // how many of the pages between its first and last place carry it
        var pages = 0, prev = -9; for (var q = by[0].j; q <= by[by.length - 1].j; q++) if (gone[full[q]]) { if (q - prev > 4) pages++; prev = q; }
        var cover = by.length / Math.max(1, pages);
        if (cover < (N >= 8 ? 0.4 : 0.6)) return;
        // a numbered heading or a chapter's name printed again on its later pages: the first one is the heading itself
        var own = /^(\d+(\.\d+)*[.)]?\s+\D|chapter|part|annex|append)/i.test(k);
        by.forEach(function (e, q) { if (q === 0 && (own || (e.j < 12 && !gone[full[e.j - 1]]))) return; gone[e.i] = 1; more++; });
      });
      if (!more) break;
    }
    // eOffice's own number for the paper, under its stamp
    if (off) for (i = 0; i < n; i++) if (!gone[i] && T[i] && ISSUE.test(T[i])) for (var o = 1; o <= 2; o++) if (gone[full[pos[i] - o]] || gone[full[pos[i] + o]]) { gone[i] = 1; break; }
    // a bare number right beside a page line: only the number of that page, or one that counts up with the others
    var cand = [], pno = 0, was = -9;
    full.forEach(function (x, j) {
      if (gone[x]) { if (j - was > 4) pno++; was = j; }
      else if (/^\d{1,3}$/.test(T[x]) && (gone[full[j - 1]] || gone[full[j + 1]])) cand.push({ i: x, v: +T[x], p: gone[full[j - 1]] ? pno : pno + 1 });
    });
    cand.forEach(function (e, q) {
      var a = cand[q - 1], b = cand[q + 1], c = cand[q - 2], z = cand[q + 2], up = function (x, y) { return x && y && y.v - x.v >= 1 && y.v - x.v <= 2; };
      if ((e.v > 1 && Math.abs(e.v - e.p) <= 1) || (up(a, e) && up(e, b)) || (up(e, b) && up(b, z)) || (up(c, a) && up(a, e))) e.ok = 1;
    });
    cand.forEach(function (e) { if (e.ok) gone[e.i] = 1; });
    // what went at three page breaks or more goes from inside a table as well; an office reference also from the edge of a paragraph
    var ran = {}, refs = {};
    full.forEach(function (x) { if (!gone[x] || T[x].length < 10 || weak[x] || base[x]) return; var k = key(T[x]); ran[k] = (ran[k] || 0) + 1; if ((/\d{4,}\/20\d\d/.test(T[x]) && T[x].length <= 80) || (T[x].length >= 40 && /\bpage\s*\d/i.test(T[x]))) refs[T[x]] = (refs[T[x]] || 0) + 1; });
    Object.keys(ran).forEach(function (k) { if (ran[k] < 3 || k.indexOf('#') < 0 || KEEP.test(k)) delete ran[k]; });
    return { gone: gone, base: base, cut: cutp, pages: tot, ran: ran, refs: Object.keys(refs).filter(function (r) { return refs[r] >= 3; }) };
  }
  // The same marks when an earlier step ran them into a paragraph.
  function inlineCuts(t, S) {
    var R = [], m, re, pages = S.pages;
    [/generated from e-?\s?office by\b.{3,240}?\bon\s+\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{4}(\s+\d{1,2}:\d{2}(\s*[ap]\.?m\b\.?)?)?/gi,
      /file no\.?\s*\S.{2,90}?\(computer no\.?\s*\d+\s*\)/gi,
      /\bscanned (by|with) (camscanner|(oken|adobe|doc|tap|clear|genius) ?scan(ner)?)\b/gi].forEach(function (re, q) {
      if (q < 2 && !/generated from e-?\s?office/i.test(t)) return;
      while ((m = re.exec(t))) R.push([m.index, m.index + m[0].length]);
    });
    // the number before the header is the page's; one after it may be the next paragraph's ("14. (1) …")
    re = /(?:\b\d{1,4}\s+)?THE GAZETTE OF INDIA\s*:?\s*EXTRAORDINARY\s*\[\s*PART\s+[IVX]+\s*[-–—]+\s*SEC\.?\s*\d+\s*(?:\(\s*[ivx]+\s*\))?\s*\]/g;
    if (/THE GAZETTE OF INDIA/.test(t)) while ((m = re.exec(t))) R.push([m.index, m.index + m[0].length]);
    // the same header, misread or left open, at the head of a paragraph; after "SEC. 1" the page's number stands last
    if ((m = /^\s*(?:\d{1,4}\s+THE GAZETTER? OF INDIA\s*:?\s*EXTRAORDINARY\s*[\[{(]\s*PART\s+[IVX]+\s*[-–—]+(?!\s*SEC)|[\[{(]?\s*SEC\.?\s*\d+\s*[\]})]?\s*THE GAZETTER? OF INDIA\s*:?\s*EXTRAORDINARY\s*\d{1,4}(?![.)\d]))/i.exec(t)) && !R.length) R.push([m.index, m.index + m[0].length]);
    S.refs.forEach(function (r) {
      if (/\bpage\s*\d/i.test(r)) { for (var at = t.indexOf(r); at >= 0; at = t.indexOf(r, at + r.length)) R.push([at, at + r.length]); return; }
      var q = r.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&').replace(/\s+/g, '\\s+');
      if ((m = new RegExp('^\\s*' + q + '(?=\\s)').exec(t)) || (m = new RegExp('\\s' + q + '\\s*$').exec(t))) if (!R.some(function (x) { return x[0] < m.index + m[0].length && m.index < x[1]; })) R.push([m.index, m.index + m[0].length]);
    });
    re = /([^\s(]*)([\s(]*)\bpage\s*[-–:]?\s*(\d{1,4})\s*of\s*(\d{1,4})\b\)?/gi;
    if (/page/i.test(t)) while ((m = re.exec(t))) if (pages[m[4]] >= 2 && +m[3] <= +m[4] && !/^(at|on|in|see|from|per|to|and|the|of|vide|same|or|refer|this|each)$/i.test(m[1])) R.push([m.index + m[1].length + m[2].length, m.index + m[0].length]);
    return R.sort(function (a, b) { return a[0] - b[0]; });
  }
  // Takes the letters from … to out of an element, whatever tags they are in.
  function snip(el, R) {
    for (var r = R.length - 1; r >= 0; r--) {
      var w = el.ownerDocument.createTreeWalker(el, 4), nd, p = 0, L = [];
      while ((nd = w.nextNode())) { var a = Math.max(R[r][0], p), b = Math.min(R[r][1], p + nd.length); if (a < b) L.push([nd, a - p, b - p]); p += nd.length; }
      L.forEach(function (x) { x[0].nodeValue = x[0].nodeValue.slice(0, x[1]).replace(/\s+$/, ' ') + x[0].nodeValue.slice(x[2]); });
    }
  }
  function cutsOf(t, tailToo, S) {
    var R = inlineCuts(t, S), m;
    if (tailToo) { m = PGOF.exec(t.replace(/\s+$/, '')) || PGBAR.exec(t); if (m) { var s = m.index, e = m.index + m[0].length; if (!R.some(function (x) { return x[0] < e && s < x[1]; })) R.push([s, e]); R.sort(function (a, b) { return a[0] - b[0]; }); } }
    return R;
  }
  // Page lines kept in a table: a row, or a whole small table, that holds nothing else.
  function tableFeet(d, S) {
    var ch = false, pages = S.pages, C = {}, rows = [];
    [].forEach.call(d.querySelectorAll('tr'), function (tr) {
      if (tr.querySelector('table,img')) return; var t = txt(tr); if (!t || t.length > 200) return;
      if (PGOF.test(t) || FOOT.test(t) || (STAMP.test(t) && t.length > 8) || FILENO.test(t) || S.ran[key(t)]) { rows.push([tr, t]); var k = key(t); C[k] = (C[k] || 0) + 1; }
    });
    rows.forEach(function (x) {
      var tr = x[0], m = PGOF.exec(x[1]), tb = tr.closest('table'); if (!tb) return;
      if (m && m.index > 1 && C[key(x[1])] < 2) return;         // words beside the page number: only when they repeat
      var sec = tr.parentElement, me = [].indexOf.call(sec.children, tr);
      if ([].some.call(tr.children, function (c) { return c.rowSpan > 1 && sec.children.length > 1; })) return;
      if ([].some.call(sec.children, function (o, q) { return q < me && [].some.call(o.children, function (c) { return c.rowSpan > me - q; }); })) return;
      tr.remove(); ch = true;
      if (!txt(tb) && !tb.querySelector('img')) { var box = tb.parentElement; tb.remove(); while (box && box !== d && !txt(box) && !box.querySelector('img,table')) { var up = box.parentElement; box.remove(); box = up; } }
    });
    // a page line at the end of a cell that holds the rest of the page
    [].forEach.call(d.querySelectorAll('td p,td div,td li,th p,th div'), function (el) {
      if (!el.isConnected || el.querySelector('p,div,li,table,img')) return; var t = txt(el); if (!t || t.length > 200) return;
      var m = PGOF.exec(t); if (!(m ? (m.index < 2 || pages[m[5]] >= 2 || t.length < 90) : (FOOT.test(t) || S.ran[key(t)] || (STAMP.test(t) && t.length > 12)))) return;
      if (txt(el.closest('td,th')) === t && el.closest('table').rows.length > 1 && !m) return;
      el.remove(); ch = true;
    });
    return ch;
  }
  function joins(a, b) {
    if (/^\(?([a-z]|[ivx]+|\d+(\.\d+)*)[.)]/i.test(b) || !/[a-z0-9,\-]$/i.test(a) || a.length < 12) return false;
    if (/^[a-z]/.test(b) || /^\([a-z]{3,}/.test(b)) return true;
    return /^\d/.test(b) && /[a-z,]$/i.test(a) && !/^\d+(\.\d+)*\s*([A-Z]|$)/.test(b) && /[a-z]{3}/i.test(b);
  }
  function html(h) {
    if (!h || typeof DOMParser === 'undefined' || !/<\w/.test(h)) return h;
    var d;
    try { d = new DOMParser().parseFromString('<div id="rl-pc">' + h + '</div>', 'text/html').getElementById('rl-pc'); } catch (e) { return h; }
    if (!d) return h;
    var changed = false;
    // Thin full-width pictures are ruled lines, not content.
    [].slice.call(d.querySelectorAll('img')).forEach(function (im) {
      var w = +im.getAttribute('width') || 0, hh = +im.getAttribute('height') || 0;
      if (w && hh && w / hh > 14) { var p = im.parentElement; im.remove(); changed = true; if (p && p !== d && !txt(p) && !p.querySelector('img,table')) p.remove(); }
    });
    var leaves = [].slice.call(d.querySelectorAll('p,div,h1,h2,h3,h4,h5,h6,li')).filter(function (el) {
      return !el.closest('table') && !el.querySelector('p,div,h1,h2,h3,h4,h5,h6,li,table');
    });
    var S = scan(leaves.map(txt)), gone = [];
    Object.keys(S.gone).forEach(function (i) { gone[i] = 1; });
    // A page number sits next to a footer/header line, or the lone numbers run in order (2, 3, 4 …).
    var nums = [];
    leaves.forEach(function (el, i) { var t = txt(el); if (!gone[i] && NUM.test(t)) nums.push({ i: i, v: +t.replace(/\D/g, '') }); });
    // "(3)" counts only right beside a footer line; a plain "3" within three lines of one.
    var near = function (i, r) { for (var k = Math.max(0, i - r); k <= Math.min(leaves.length - 1, i + r); k++) if (S.base[k] && k !== i) return true; return false; };
    nums.forEach(function (n) { var t = txt(leaves[n.i]); if (near(n.i, /[()\[\]]/.test(t) ? 1 : 3)) gone[n.i] = 1; });
    leaves.forEach(function (el, i) {
      if (gone[i]) return;
      var R = cutsOf(el.textContent, S.cut[i], S);
      if (R.length) { snip(el, R); changed = true; if (!txt(el)) { gone[i] = 1; return; } }
      var r = inlineClean(el.innerHTML); if (r === null) return;
      el.innerHTML = r.replace(/^\s+|\s+$/g, ''); changed = true;
      var t = txt(el); if (!t || NUM.test(t)) gone[i] = 1;
    });
    var cut = [];
    leaves.forEach(function (el, i) { if (gone[i]) { cut.push(i); if (!FOOT.test(txt(el))) for (var q = i + 1; q < leaves.length; q++) if (!gone[q]) { leaves[q].setAttribute('data-rl-brk', '1'); break; } el.remove(); changed = true; } });
    if (tableFeet(d, S)) changed = true;
    // Where a page break was: empty lines go, a sentence cut in two is joined, and the gap closes.
    var brk = {}; cut.forEach(function (i) { brk[i] = 1; });
    var idx = leaves.map(function (el, i) { return i; }).filter(function (i) { return !gone[i]; });
    for (var k = 0; k < idx.length; k++) {
      var el = leaves[idx[k]];
      if (!el.isConnected) continue;
      var t = txt(el);
      if (!t && !el.querySelector('img,table,br')) {
        var pe = k > 0 ? leaves[idx[k - 1]] : null;
        if ((pe && !txt(pe) && !pe.querySelector('img,table')) || (idx[k] > 0 && brk[idx[k] - 1])) { el.remove(); changed = true; continue; }
      }
      if (topPt(el) > 24) { setTop(el, 10); changed = true; }
      var afterBreak = false; for (var j = idx[k] - 1; j >= 0 && (gone[j] || !leaves[j].isConnected); j--) if (gone[j]) { afterBreak = true; break; }
      if (afterBreak && k > 0 && el.tagName === 'P') {
        var prev = null; for (var q = k - 1; q >= 0; q--) { var c = leaves[idx[q]]; if (c.isConnected && txt(c)) { prev = c; break; } }
        if (prev && prev.tagName === 'P' && joins(txt(prev), t)) {
          prev.innerHTML = prev.innerHTML.replace(/\s+$/, '') + ' ' + el.innerHTML.replace(/^\s+/, '');
          el.remove(); changed = true;
        }
      }
    }
    if (!txt(d) && !d.querySelector('img,table')) return h;
    if (fixHeadings(d)) changed = true;
    if (tableCopies(d)) changed = true;
    if (phone(d)) changed = true;
    if (trimEnd(d)) changed = true;
    return changed ? d.innerHTML : h;
  }
  // Nothing after the last line of the post: trailing line breaks, empty lines and spacers go.
  function trimEnd(d) {
    var ch = false, n = d.lastChild;
    while (n) {
      var prev = n.previousSibling;
      var empty = n.nodeType === 3 ? !n.textContent.replace(/[\s\u00a0\u200b]/g, '') :
        n.nodeType === 1 && (n.tagName === 'BR' || (!txt(n) && !(n.querySelector && n.querySelector('img,table,iframe,video,svg')) && !/^(IMG|TABLE|IFRAME|VIDEO|SVG|HR)$/.test(n.tagName)));
      if (n.nodeType === 8) empty = true;
      if (!empty) {
        // the last block may itself end in <br>s or empty children
        if (n.nodeType === 1 && /^(P|DIV|SECTION|ARTICLE)$/.test(n.tagName) && n.lastChild && n.querySelector('p,div,br')) { if (trimEnd(n)) ch = true; }
        if (n.nodeType === 1 && /^(P|DIV)$/.test(n.tagName) && !n.querySelector('table,img')) {
          var st = n.getAttribute('style') || '';
          if (/margin-bottom\s*:\s*(\d{2,}|[3-9])/.test(st)) { n.setAttribute('style', st.replace(/margin-bottom\s*:[^;]*/i, 'margin-bottom:0')); ch = true; }
        }
        break;
      }
      n.parentNode.removeChild(n); ch = true; n = prev;
    }
    return ch;
  }
  // On a phone: justified text is hyphenated (narrow lines otherwise open wide gaps between words),
  // deep indents are reduced and empty lines are dropped.
  function phone(d) {
    var w = (W.innerWidth || (W.screen && W.screen.width) || 1024);
    if (w >= 640) return false;
    var ch = false;
    [].slice.call(d.querySelectorAll('p,div,li,h1,h2,h3,h4,h5,h6,blockquote')).forEach(function (el) {
      if (el.closest('table')) return;
      var st = el.getAttribute('style') || '', o = st;
      // Justified text stays justified; long words are hyphenated so the narrow lines don't open wide gaps.
      if (!el.getAttribute('data-rl-center') && /text-align\s*:\s*justify/i.test(st) && !/hyphens/i.test(st)) {
        st = st.replace(/;?\s*$/, '') + '; hyphens:auto; -webkit-hyphens:auto; overflow-wrap:break-word';
        if (!el.getAttribute('lang') && !/[\u0900-\u0d7f]/.test(el.textContent || '')) el.setAttribute('lang', 'en');
      }
      st = st.replace(/(margin-left|padding-left|text-indent)\s*:\s*([\d.]+)(pt|px)/gi, function (all, k, v, u) {
        var px = u.toLowerCase() === 'pt' ? +v * 4 / 3 : +v; return px > 18 ? k + ':' + (k.toLowerCase() === 'text-indent' ? 0 : 16) + 'px !important' : all;
      });
      st = st.replace(/!important\s*!important/gi, '!important');
      if (st !== o) { el.setAttribute('style', st); ch = true; }
      if (!el.querySelector('p,div,li,table,img,br,iframe') && !txt(el) && !/^(TD|TH)$/.test(el.tagName)) { el.remove(); ch = true; }
    });
    return ch;
  }
  // Headings set on a line of their own (SCHEDULE, DIRECTIONS, NOTIFICATION, Explanatory Note …) are
  // centred in the order; extraction often saves them justified or left.
  var HEADS = /^(schedule|directions?|notification|explanatory note|office memorandum|memorandum|order|orders|annexure(\s*[-–—]?\s*[ivx\d]+)?|appendix(\s*[-–—]?\s*[ivx\d]+)?|proforma|preamble|corrigendum|addendum|circular|minutes|statement of objects and reasons)\.?$/i;
  function isHeading(t) {
    if (!t || t.length > 45 || /\d/.test(t) || /[:,;]$/.test(t)) return false;
    if (HEADS.test(t)) return true;
    var letters = t.replace(/[^A-Za-z]/g, ''); if (letters.length < 4) return false;
    if (/^(to|from|subject|sub|ref|copy|dated?|encl|note|sir|madam|no)\b/i.test(t)) return false;
    return letters.replace(/[^A-Z]/g, '').length / letters.length >= 0.9;
  }
  function fixHeadings(d) {
    var ch = false;
    [].slice.call(d.querySelectorAll('p,div,h1,h2,h3,h4,h5,h6')).forEach(function (el) {
      if (el.closest('table,li') || el.querySelector('p,div,table,img')) return;
      if (el.hasAttribute('data-rl-ua') || el.closest('[data-rl-exact="1"],[data-rl-scan="1"]')) return;   // set out as in the source
      var t = txt(el); if (!isHeading(t)) return;
      var st = (el.getAttribute('style') || '').replace(/text-align(-last)?\s*:[^;]*;?/gi, '').replace(/margin-left\s*:[^;]*;?/gi, '').replace(/;\s*$/, '');
      el.setAttribute('style', (st ? st + '; ' : '') + 'text-align:center !important; text-align-last:center !important');
      el.setAttribute('data-rl-center', '1'); ch = true;
    });
    return ch;
  }
  // A table that extraction first flattened into short lines (and then saved again as a real table, often
  // at the end of the post): the short lines go and the table takes their place.
  function words(t) { return (String(t || '').toLowerCase().replace(/₹/g, ' ').match(/[a-z]{2,}|\d+(?:\.\d+)?/g) || []).map(function (w) { return w === 'si' ? 'sl' : w; }); }
  function tableCopies(d) {
    var tables = [].slice.call(d.querySelectorAll('table')).filter(function (t) { return !t.parentElement.closest('table'); });
    if (!tables.length) return false;
    var tw = tables.map(function (t) { var s = {}; [].forEach.call(t.querySelectorAll('td,th'), function (c) { words(c.textContent).forEach(function (w) { s[w] = 1; }); }); return s; });
    var blocks = [].slice.call(d.querySelectorAll('p,div,h1,h2,h3,h4,h5,h6,li,table')).filter(function (el) {
      return !(el.tagName !== 'TABLE' && el.closest('table')) && !(el.tagName === 'TABLE' && el.parentElement.closest('table')) &&
        (el.tagName === 'TABLE' || !el.querySelector('p,div,h1,h2,h3,h4,h5,h6,li,table'));
    });
    var ch = false, used = [];
    var i = 0;
    while (i < blocks.length) {
      var el = blocks[i], t = txt(el);
      if (el.tagName === 'TABLE' || !t || t.length > 160 || isHeading(t) || !el.isConnected) { i++; continue; }
      var j = i, run = [];
      while (j < blocks.length && blocks[j].tagName !== 'TABLE' && blocks[j].isConnected) {
        var tj = txt(blocks[j]); if (tj && (tj.length > 160 || isHeading(tj))) break;
        if (tj) run.push(blocks[j]); j++;
      }
      // For each table, the run's lines are taken while each line's words are in that table.
      var bestT = -1, bestC = 0, bestRun = null;
      tw.forEach(function (set, k) {
        if (used[k]) return;
        var part = [], rw = [];
        for (var q = 0; q < run.length; q++) {
          if (run[q].getAttribute('data-rl-brk')) break;
          var w = words(txt(run[q])); if (!w.length) { part.push(run[q]); continue; }
          var c = w.filter(function (x) { return set[x]; }).length / w.length;
          if (c < 0.6) break;
          part.push(run[q]); rw = rw.concat(w);
        }
        while (part.length && !words(txt(part[part.length - 1])).length) part.pop();
        var avg = part.length ? part.reduce(function (a, b) { return a + txt(b).length; }, 0) / part.length : 999;
        if (part.length < 4 || rw.length < 8 || avg >= 70) return;
        var hit = rw.filter(function (w) { return set[w]; }).length / rw.length;
        var nums = rw.filter(function (w) { return /^\d/.test(w); }), nh = nums.length ? nums.filter(function (w) { return set[w]; }).length / nums.length : 1;
        if (hit >= 0.85 && nh >= 0.7 && (hit * part.length) > bestC) { bestC = hit * part.length; bestT = k; bestRun = part; }
      });
      if (bestRun) run = bestRun;
      {
        if (bestT >= 0) {
          var tb = tables[bestT], box = tb.parentElement && tb.parentElement !== d && tb.parentElement.children.length === 1 ? tb.parentElement : tb;
          // The heading saved just above the moved table ("SCHEDULE" a second time) goes with it.
          var prev = box.previousElementSibling;
          var after = run[run.length - 1].nextElementSibling === box || (run[run.length - 1].nextElementSibling && !txt(run[run.length - 1].nextElementSibling) && run[run.length - 1].nextElementSibling.nextElementSibling === box);
          if (!after) {
            if (prev && isHeading(txt(prev)) && blocks.slice(Math.max(0, i - 2), i).some(function (b) { return txt(b).toLowerCase() === txt(prev).toLowerCase(); })) prev.remove();
            run[0].parentNode.insertBefore(box, run[0]);
          }
          run.forEach(function (b) { b.remove(); });
          used[bestT] = 1; ch = true;
        }
      }
      i = Math.max(j, i + 1);
    }
    return ch;
  }
  function text(raw) {
    if (!raw) return raw;
    var lines = String(raw).replace(/\r/g, '').split('\n');
    var S = scan(lines.map(function (l) { return l.replace(/[\u00a0\u200b]/g, ' ').replace(/\s+/g, ' ').trim(); })), gone = lines.map(function (l, i) { return !!S.gone[i]; });
    var near = function (i) { for (var k = Math.max(0, i - 4); k <= Math.min(lines.length - 1, i + 4); k++) if (S.base[k] && k !== i) return true; return false; };
    lines.forEach(function (l, i) { var t = l.trim(); if (!gone[i] && NUM.test(t) && (/[()\[\]]/.test(t) ? (S.base[i - 1] || S.base[i + 1] || S.base[i - 2] || S.base[i + 2]) : near(i))) gone[i] = 'n'; });
    lines.forEach(function (l, i) {
      if (gone[i]) return;
      var R = cutsOf(l, S.cut[i], S);
      for (var q = R.length - 1; q >= 0; q--) l = l.slice(0, R[q][0]).replace(/\s+$/, ' ') + l.slice(R[q][1]);
      if (R.length) { lines[i] = l.trim(); if (!lines[i]) { gone[i] = 1; return; } }
      var r = inlineClean(l); if (r === null) return;
      r = r.replace(/\s{2,}/g, ' ').trim(); lines[i] = r; if (!r || NUM.test(r)) gone[i] = 1;
    });
    if (!gone.some(Boolean) && lines.join('\n') === String(raw).replace(/\r/g, '')) return raw;
    var out = [], brk = false;
    lines.forEach(function (l, i) {
      if (gone[i]) { brk = true; return; }
      var t = l.trim();
      if (brk) {
        if (!t) return;                              // blank lines left by the page break
        var p = out.length - 1; while (p >= 0 && !out[p].trim()) p--;
        if (p >= 0 && joins(out[p].trim(), t)) { out.length = p + 1; out[p] = out[p].replace(/\s+$/, '') + ' ' + t; brk = false; return; }
        brk = false;
      }
      out.push(l);
    });
    return out.join('\n').replace(/\n{3,}/g, '\n\n');
  }
  // The page lines only, taken out of a post that is on screen (the blog).
  function feet(root) {
    var L = [].slice.call(root.querySelectorAll('p,div,h1,h2,h3,h4,h5,h6,li')).filter(function (el) { return !el.closest('table,[data-rl-formbar],[data-rl-jumpnav]') && !el.querySelector('p,div,h1,h2,h3,h4,h5,h6,li,table,img'); });
    var S = scan(L.map(txt)), n = 0;
    L.forEach(function (el, i) {
      if (S.gone[i]) { el.remove(); n++; return; }
      var R = cutsOf(el.textContent, S.cut[i], S); if (R.length) { snip(el, R); n++; if (!txt(el)) el.remove(); }
    });
    return tableFeet(root, S) || n > 0;
  }
  // Run last, on the finished post, after each reader's own layout steps.
  function mobile(h) {
    if (!h || typeof DOMParser === 'undefined' || (W.innerWidth || 1024) >= 640) return h;
    var d; try { d = new DOMParser().parseFromString('<div id="rl-pm">' + h + '</div>', 'text/html').getElementById('rl-pm'); } catch (e) { return h; }
    if (!d) return h;
    var a = phone(d), b = trimEnd(d);
    return a || b ? d.innerHTML : h;
  }
  W.RLPageClean = { html: html, text: text, mobile: mobile, feet: feet };
})(window);
/* On the blog: the page lines go from the post on screen; the saved post is not changed. The four
   app looks clean the text themselves before they show it. */
(function (W, D) {
  'use strict';
  if (W.RLFoot || !W.RLPageClean || !W.RLPageClean.feet) return;
  function run() {
    var n = 0;
    D.querySelectorAll('.post-body').forEach(function (b) {
      if (b.__rlft === b.textContent.length || b.closest('[contenteditable="true"]') || b.querySelector('[contenteditable="true"]')) return;
      var doc = b.querySelectorAll('[data-rl-sec="document"]');
      Array.prototype.forEach.call(doc.length ? doc : [b], function (r) { try { if (W.RLPageClean.feet(r)) n++; } catch (e) { if (W.console) console.warn('page lines', e); } });
      b.__rlft = b.textContent.length;
    });
    return n;
  }
  W.RLFoot = { run: run };
  if (D.readyState !== 'loading') run(); else D.addEventListener('DOMContentLoaded', run);
})(window, document);
