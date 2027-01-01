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
  // ---- The same page marks where the reader misread them, or where they stand only once or twice. ----
  // eOffice's reference on top of each page ("17-12/2025-GDS I/201812/2025"); a letter's own "No. …" line is not one.
  var EOF = /^(.{0,100}?[\s)\/\-])?[\[(]?(?:[iIl|]\s?\/\s?\d{4,}|1\/\d{5,})\s?\/\s?20\d\d[\])]?$/;
  var EOFNOT = /^\W{0,3}(f\s*\.?\s*)?(no|nos|number|file|letter|ref|sub|subject|copy)\b|\b(vide|dated?|dt|letter|order|circular|memo|memorandum|no|the|and|with)\b/i;
  var PG = "(?:P\\s?[aA]\\s?[gBEGqs69]\\s?[ecE]|page|[Pp]g|PE(?=\\W{0,2}\\d))", PN = "[\\dIlLOSsZ?][\\dIlLOSsZi?&]{0,3}", OF = "(?:[o0aO]\\s?[fltJrI1i]'?|\\/|\\|)", PM = "'?:?\\s*[\\dIlLsSZOh][\\dIlLsSZOh']{0,3}";
  var PGLINE = new RegExp('^[\\W_]{0,3}' + PG + '\\W{0,3}(?:[Nn]o\\.?)?\\W{0,3}' + PN + '(?:\\s*' + OF + '(?:\\s*' + PM + ')?)?(?:\\W{0,3}\\S{0,4}){0,2}$');
  var PGTAIL = new RegExp('(?:\\s|^|(?=P))(?:\\S\\/)?' + PG + '\\W{0,3}' + PN + '\\s*' + OF + '\\s*' + PM + '\\W{0,3}\\S{0,4}(?:\\s\\S{1,3})?\\s*$');
  var PGOM = /^page\s*\d{1,3}\s*of\s*(om|letter|order|circular)\b.{0,60}$/i;
  var PGSP = /^\W{0,3}(\d{1,4}\s*\|?\s*P\s?a\s?g\s?e|P a g e\s*\|?\s*\d{1,4}(\s*\|\s*\d{1,4})?|\d{1,3}\s+of\s+\d{1,3})\W{0,3}$/;
  var SCANL = /^\W{0,4}(scanned|generated|created|edited)\s+(with|by|using|from)\s+.{0,3}ca\s?m\s?s\s?ca\s?n.{0,26}$/i, SCANT = /\s*\bscanned\s+(with|by)\s+ca\s?m\s?s\s?ca\s?n.{0,9}\s*$/i;
  var CONT = /^[\W_]{0,14}(\d{1,3}[\s.]{1,5})?(co?n?t['’]?d\b['’]?(\W{0,8}\b[a-z]{1,2}\b)?\W{0,10}((on\s*)?(pg|page|p)\W{0,3})?\S{0,5}\W{0,8}\S{0,5}|continued|(cont(d|inued)\W{0,3})?from (the )?pre(vious)?[-\s]{0,2}page)\W{0,4}$/i;
  var DOTNO = /^\s*[.…·][\s.…·]*[.…·]\s*\d{1,3}\s*\/\s*[-–.]*$|^\s*…\s*\d{1,3}\s*\/\s*[-–.]*$/;
  var CONTT = /(?:[\s.…\/\-–:;,(\[]+)C[o0]ntd?\b\W*(?:(?:on\s*)?(?:pg|page|p)\W{0,3})?\d{0,3}\W{0,6}[lJ]?[\s\-–.]*$/;
  var SIGN1 = /^\W{0,3}(signature\s*(not\s*)?(verified|valid|invalid)|validity\s*unknown|digitally\s*signed(\s*by)?\b(?!.*\b(bill|batch|file|draft|sanction|success)).{0,50}|date\s*:?\s*20\d\d.{1,12}\d\d:\d\d(:\d\d)?.{0,14}|[\d:.\s\-]{0,12}\d\d:\d\d:\d\d\s*([+4]\s?['’]?0?5.{0,2}30['’]?|IST))$/i;
  var SIGN2 = /^([A-Z.]{1,16}\s){1,3}([Dd]igitally\s+[Ss]igned(\s+[Bb]y)?|\d\d:\d\d:\d\d\s*([+4]\s?['’]?0?5.{0,2}30['’]?|IST))$/;
  var SIGN = { test: function (t) { return SIGN1.test(t) || SIGN2.test(t); } };
  var SIGNT = /\s*A?Digitally\s+signed\s+by\s*$/;
  var DTIME = /\d{1,2}\/\d{1,2}\/\d{2,4},?\s+\d{1,2}:\d\d(?:\s*[AP]M)?/;
  var MARKW = /\s*(?:\d{1,3}\s*)?:_:\s*www\.\S+\s*:_:(?:\s*\d{1,3}\b)?\s*/g;
  var LISTNO = /^[\[(]?\s*([a-z]|[ivxlc]+|\d+(\.\d+)*)\s*[.)\]]/i;
  var FNWORD = /\b(of|the|and|to|in|for|by|with|a|an|or|on|at|from|under|vide|dated|that|which|who|is|are|be|as|shall|may|been|has|have|had|was|were|this|these|said|their|its|any|all|per|not|such|other|than|into|upon|between|within|whether|if|no\.?|rs\.?|rule|para|section)$/i;
  var COLS = /\bq\.?\s?no\b|\b(rates?|treatment|procedure|remarks|sub ?head|object head|minor head|detailed head|description|amount|accredited|non-? ?nabh|nabl|rupees?|designation|accepted|sl\.?|sr\.?)\b/i;
  function eoffLine(t) { if (t.length > 125 || !EOF.test(t)) return false; var m = /(?:[iIl|]\s?\/\s?\d{4,}|1\/\d{5,})\s?\/\s?20\d\d[\])]?$/.exec(t), b = t.slice(0, m.index); return !/\($/.test(b) && !EOFNOT.test(b); }
  // a line that is nothing but a page mark, wherever it stands
  var DOTX = /^[\W_]*\.{3,}\s*\d{1,2}\s*(?:[\/l1]\s*)?[-~\/][\W_]*$/, DASHX = /^[.\s<>,\-]*-\s*\d{1,3}\s*-+[\s.,>\-]*$/, CNO = /^\(?computer no\.?\s*\d{4,}\)?$/i;
  var EREF = /^\d{4,}\/20\d\d\/\S+$|not for sale|mobile ?number|@|^ver(sion)?\W*\d|^\[a\s?s\s+amended|connected matters/i;
  // the running head of a gazette's later pages, however it was read
  function gazHead(t) {
    if (t.length > 95 || /published|[a-z]{4}/i.test(t.replace(/\b(THE|GAZETTE|EXTRAORDINARY|INDIA|PART|SEC)\b/g, '').replace(/[A-Z]+/g, '')) || /PUBLISHED/.test(t) || (/EXTRAORDINARY\s*[\u0900-\u097f]/.test(t))) return false;
    return /(^|\W)G?A?ZET\w{0,3}\s+O[FP]\s+INDIA\W{0,4}EXTRA[A-Z\s]{4,14}/.test(t) || /^\W*\d{0,4}\s*भारत का राजपत्र\s*:\s*असाधारण\W*\d{0,4}$/.test(t);
  }
  var SIGNM = /^(.{0,60}?\bA?digitally\s+signed\s+by\W*\s)((?:Dr\.?\s+|Shri\s+|Smt\.?\s+)?[A-Z][A-Za-z.]*(?:\s+(?!Date\b)[A-Z][A-Za-z.]*){1,4})(\s*Date\W*\s*\d.{0,14}?\d\d?:\d.{0,12}?(?=\s[A-Za-z(]|$)|\s*Date\W*\s*\d[\d.\-\/]*|\s*$)/i;
  function markLine(t) {
    if (!t || t.length > 125) return false;
    if (DOTX.test(t) || DASHX.test(t) || CNO.test(t)) return true;
    if (eoffLine(t) || PGOM.test(t) || PGSP.test(t) || SCANL.test(t) || DOTNO.test(t) || /^\[(header|footer)[,:][^\]]*\]$/i.test(t)) return true;
    if (t.length <= 34 && PGLINE.test(t) && /\d|\b[Il]\b/.test(t) && !/\d\s*[-–]\s*\d|\b(the|form|this|and|to|at|om)\b|\bNos?\.?\s*$/i.test(t)) return true;
    if (/^\W*page\W.{0,14}\d\s*of\s*\d{1,3}\W*$/i.test(t)) return true;
    return t.length <= 46 && CONT.test(t);
  }
  // T: the text of each line of the post, in order. Gives back the lines that go.
  function scan(T, M) {
    var n = T.length, gone = {}, base = {}, cnt = {}, i, at = [], sum = 0, pg = {}, off = 0;
    for (i = 0; i < n; i++) { at[i] = sum; sum += T[i].length; }
    if (M) T = T.map(function (x, q) { return M.keep[q] ? '' : x; });   // a rule's number in its own badge is never a page number
    var far = M ? M.pos : at;                        // how far into the post each line stands, tables counted
    for (i = 0; i < n; i++) if (T[i] && T[i].length <= 160) { var k0 = key(T[i]); cnt[k0] = (cnt[k0] || 0) + 1; }
    var full = [];                                   // the lines with words or figures in them
    for (i = 0; i < n; i++) if (T[i]) full.push(i);
    var sig = {}, sg0 = {};
    for (i = 0; i < n; i++) { var sm = T[i] && T[i].length <= 200 && SIGNM.exec(T[i]); if (sm) { var sk0 = sm[2].toLowerCase().replace(/[^a-z]+/g, ''); if (sk0.length >= 6) sg0[sk0] = i; } }
    Object.keys(sg0).forEach(function (s) { if (!T.some(function (x) { return x && !/digitally\s+signed|generated from e-?\s?office/i.test(x) && x.toLowerCase().replace(/[^a-z]+/g, '').indexOf(s) >= 0; })) sig[sg0[s]] = 1; });
    for (i = 0; i < n; i++) {
      if (sig[i]) continue;
      var t = T[i]; if (!t || t.length > 260) continue;
      if (/^generated from e-?\s?office by\b/i.test(t)) { gone[i] = 1; off++; continue; }
      if (t.length > 200) continue;
      if (FOOT.test(t) || (cnt[key(t)] >= 3 && WEB.test(t))) base[i] = 1;
      if (base[i] || STAMP.test(t) || markLine(t) || SIGN.test(t) || (GAZP.test(t) && cnt[key(t)] >= 2)) gone[i] = 1;
      else if (/^\d{1,4}\s*index$/i.test(t) && cnt[key(t)] >= 5) gone[i] = 1;
      else if (i > 7 && gazHead(t)) { gone[i] = 1; for (var gq = i - 1; gq <= i + 1; gq += 2) if (T[gq] && /^\W{0,2}P\w{1,2}[RT]\w?\s*[IVX1l]+\W{1,5}\s*SEC\W{0,3}\s*\d.{0,8}$|^\W{0,2}भाग\s*\S{1,3}\s*[-–—]\s*खण्\s*ड\s*\d.{0,10}$/.test(T[gq])) gone[gq] = 1; }
      else if (/^P[A-Za-z]{1,4}\s*[IVXHl.]+\W*-\s*cont\.?$/.test(t)) gone[i] = 1;
      else if (/^https?:\/\/\S+\s+\d{1,2}\/\d{1,2}$/.test(t)) { gone[i] = 1; for (var hq = i - 2; hq <= i + 2; hq++) { var hd = T[hq] && /^\d{1,2}\/\d{1,2}\/20\d\d\s+(.{12,})$/.exec(T[hq]); if (hd && T.some(function (x, y) { return y !== hq && x.indexOf(hd[1].slice(0, 40)) >= 0; })) gone[hq] = 1; } }
      // "No. 12-01/2022-SEA-II I/3234009/2024" stamped above the letter's own number
      else if (/\s[I1l|]\/\d{3,8}\/20[12]\d$/.test(t) && t.length <= 90) { var pd = t.replace(/\s[I1l|]\/\d+\/\d+$/, '').replace(/\D/g, ''); if (pd.length >= 6 && T.some(function (x, y) { return y !== i && y > i - 12 && y < i + 12 && x.replace(/\D/g, '').indexOf(pd) >= 0; })) gone[i] = 1; }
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
    // beside a digital signature: its reason and place, and the signer's name when the letter gives it again below
    var flat = null, eo = {}, eon = {}, dts = [], dtt = '';
    for (i = 0; i < n; i++) {
      if (!T[i]) continue;
      if (gone[i] && eoffLine(T[i])) { eo[T[i]] = 1; eon[/\d{4,}\s?\/\s?20\d\d/.exec(T[i])[0]] = 1; }
      var dm = DTIME.exec(T[i]); if (dm) dts.push(T[i].slice(dm.index + dm[0].length, dm.index + dm[0].length + 90).trim());
      var sg = gone[i] ? SIGN.test(T[i]) : SIGNT.test(T[i]); if (!sg) continue;
      for (var s1 = 1, i1 = i + 1; i1 < n && s1 <= 3; i1++) {
        var y1 = T[i1]; if (!y1) continue; s1++; if (gone[i1]) continue;
        if (/^(reason|location)\s*:.{0,40}$/i.test(y1) || /^by\s+[A-Z][A-Z .]{2,30}$/.test(y1)) { gone[i1] = 1; continue; }
        if (/digitally\s+signed(\s+by)?\W*$/i.test(T[i]) && /^[A-Za-z][A-Za-z .]{3,34}$/.test(y1) && !LETTER.test(y1) && !/\b(director|secretary|officer|general|master|section|division|manager)\b/i.test(y1)) {
          if (flat === null) flat = T.map(function (x) { return x.toLowerCase().replace(/[^a-z]+/g, ''); });
          var nm = flat[i1]; if (nm.length >= 5 && flat.some(function (x, q) { return q > i1 && q < i1 + 12 && x.indexOf(nm) >= 0; })) gone[i1] = 1;
        }
        break;
      }
    }
    // the date, title and address a web browser prints on each page
    if (dts.length) {
      dtt = dts.reduce(function (a, b) { var q = 0; while (q < a.length && a[q] === b[q]) q++; return a.slice(0, q); });
      if (/\w$/.test(dtt) && dts.some(function (d) { return /\w/.test(d[dtt.length] || ''); })) dtt = dtt.replace(/\S*$/, '');
      dtt = dtt.trim();
      for (i = 0; i < n; i++) if (T[i] && !gone[i] && T[i].length <= 180) {
        var d0 = DTIME.exec(T[i]); if (d0 && d0.index === 0 && (T[i].length === d0[0].length || (dts.length > 1 && dtt.length > 3 && T[i].slice(d0[0].length).trim() === dtt) || dts.length === 1 && T[i].length < 60)) gone[i] = 1;
        if (/^(PDF\.js viewer|about:blank(\s+\d+\/\d+)?|https?:\/\/\S+\s+\d{1,3}\/\d{1,3})$/i.test(T[i])) gone[i] = 1;
      }
    }
    for (i = 0; i < n; i++) if (T[i] && !gone[i] && /^20\d\d\/\d{1,2}\/\d{1,2}\s+\d{1,2}:\d\d$/.test(T[i])) gone[i] = 1;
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
    var ofn = {}; for (i = 0; i < n; i++) { var y = !gone[i] && T[i].length <= 160 && /^(.{6,}?)\s(\d{1,4})\s*of\s*(\d{1,4})$/i.exec(T[i]), y2 = !y && !gone[i] && T[i].length <= 90 && (/^(\d{1,3})\s*of\s*(\d{1,3})\s*(\D.{3,})$/i.exec(T[i])), y3 = !y && !y2 && !gone[i] && T[i].length <= 90 && /^(.{6,}?)\s(\d{1,3})\/(\d{2,3})$/.exec(T[i]); if (y2) y = [0, y2[3], y2[1], y2[2]]; if (y3) y = [0, 'x', y3[2], y3[3]]; if (y && +y[2] <= +y[3]) (ofn[y[1] + '|' + y[3]] || (ofn[y[1] + '|' + y[3]] = [])).push([i, +y[2]]); }
    Object.keys(ofn).forEach(function (z) { var L = ofn[z]; if (L.length >= 3 && L.filter(function (x, q) { return q && x[1] <= L[q - 1][1]; }).length <= L.length * 0.2) L.forEach(function (x) { gone[x[0]] = 1; pg[x[0]] = 1; }); });
    // "7/26" on a line of its own, counting up to the same last page
    var sl = {}; for (i = 0; i < n; i++) { var h = !gone[i] && /^(\d{1,3})\s*\/\s*(\d{1,3})$/.exec(T[i]); if (h && +h[1] <= +h[2]) (sl[h[2]] || (sl[h[2]] = [])).push([i, +h[1]]); }
    Object.keys(sl).forEach(function (z) { var L = sl[z]; if (+z >= 20 && L.length >= 6 && L.length >= z * 0.08 && L.filter(function (x, q) { return q && x[1] <= L[q - 1][1]; }).length <= L.length * 0.15) L.forEach(function (x) { gone[x[0]] = 1; pg[x[0]] = 1; }); });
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
      var v0 = /^([A-Z]{4,}) (\d{1,3}) ([A-Z][A-Z.\s\-–'’]{6,}.{0,6})$/.exec(t); if (v0 && !HEADNO.test(v0[1])) return [v0[1] + ' ' + v0[3], +v0[2]];
      var m = /^(\d{1,4})\s+(\D.*)$/.exec(t); if (m && t.length > 8) return [m[2], +m[1]];
      m = /^(.*\D)\s*?(\d{1,4})$/.exec(t); if (m && !HEADNO.test(m[1]) && /[\s|:\-–\]]$/.test(m[1])) return [m[1].trim(), +m[2]];
      return [t, null];
    }
    // A title that keeps standing in the middle of sentences, pages apart, is the page's own heading.
    (function () {
      var G = {};
      full.forEach(function (x, j) {
        var t = T[x]; if (gone[x] || t.length > 130 || t.length < 6 || /^[a-z]/.test(t) || LISTNO.test(t) || LETTER.test(t) || HEADS.test(t) || /:$/.test(t)) return;
        if (KEEP.test(t) && !/^\((updated|corrected|amended|as amended)\b/i.test(t)) return;
        if (t.replace(/[^A-Za-z\u0900-\u0d7f]/g, '').length < 2) return;
        var e = edge(t), k = e[0].toLowerCase().replace(/\s+/g, ' '); (G[k] || (G[k] = [])).push({ i: x, j: j, v: e[1], t: e[0] });
      });
      Object.keys(G).forEach(function (k) {
        var L = G[k], N = L.length; if (N < 4) return;
        var w = L[0].t.match(/[A-Za-z]{4,}/g) || [], cap = w.filter(function (x) { return /^[A-Z]/.test(x); }).length;
        if (!(/\d{3,}|@|\/\d/.test(L[0].t) || (w.length >= 2 && cap >= w.length * 0.6) || L.filter(function (e) { return e.v !== null; }).length >= N * 0.7)) return;
        var g = [], c = 0;
        L.forEach(function (e, q) {
          if (q) g.push(at[e.i] - at[L[q - 1].i]);
          var a = e.j - 1, b = e.j + 1; while (a >= 0 && (gone[full[a]] || /^\W*\d{1,4}\W*$/.test(T[full[a]]))) a--; while (b < full.length && (gone[full[b]] || /^\W*\d{1,4}\W*$/.test(T[full[b]]))) b++;
          var u = T[full[a]] || '', z = T[full[b]] || ''; if (u.length > 30 && /[a-z,;\-]$/.test(u) && /^(?!([ivx]+|[a-z])[.)])[a-z]/.test(z)) c++;
        });
        g.sort(function (x, y) { return x - y; }); var md = g[g.length >> 1];
        if (md < 900 || md > 12000 || c < 2 || c < N * 0.2 || N < (at[L[N - 1].i] - at[L[0].i]) / 30000) return;
        L.forEach(function (e, q) { if (q === 0 && e.j < 12 && !EREF.test(T[e.i])) return; gone[e.i] = 1; pg[e.i] = 1; });
      });
    })();
    // The same title a page's length apart all through the post: the page's own heading, whatever stands beside it.
    (function () {
      var G = {}, M = Object.keys(gone).length;
      full.forEach(function (x, j) {
        var t = T[x]; if (gone[x] || t.length > 130 || t.length < 5 || /:$/.test(t) || /^\W*(\d{1,3}\s*)?amended vide\b|^प्ररूप/i.test(t)) return;
        if (LISTNO.test(t) && !/^\W*\d{1,4}\s*:+\s/.test(t) || (/^[a-z]/.test(t) && t.indexOf('@') < 0)) return;
        if (KEEP.test(t) && !/^\[?\(?(updated|corrected|amended|a\s?s\s+amended|26 geo|ch\. ?\d|rule \d+$)/i.test(t)) return;
        var m = /^::?\s*(\d{1,4})\s*::?\s*(\D.*)$/.exec(t), e = m ? [m[2], +m[1]] : edge(t), k = e[0].toLowerCase().replace(/\s+/g, ' ');
        if (k.replace(/[^a-z0-9\u0900-\u0d7f]/g, '').length < 4) return;
        (G[k] || (G[k] = [])).push({ i: x, j: j, v: e[1], t: e[0] });
      });
      var hit = {};
      Object.keys(G).forEach(function (k) {
        var L = G[k], N = L.length, t = L[0].t; if (N < 6 || COLS.test(t)) return;
        var g = L.slice(1).map(function (e, q) { return at[e.i] - at[L[q].i]; }), s = g.slice().sort(function (x, y) { return x - y; }), md = s[s.length >> 1]; var lett = LETTER.test(t) && !/manual|handbook|sb order|principles and policies|volume/i.test(t);
        if ((md < 900 || md > 8000) && N < 30) return;
        var w = t.match(/[A-Za-z\u0900-\u097f]{3,}/g) || [], cap = w.filter(function (x) { return !/^[a-z]/.test(x); }).length; if (!(w.length || /\d{3,}/.test(t)) || (cap < w.length * 0.5 && !/\d{3,}\/\d/.test(t))) return;
        var V = L.filter(function (e) { return e.v !== null; }), inc = 0; V.forEach(function (e, q) { if (q && e.v - V[q - 1].v >= 1 && e.v - V[q - 1].v <= 4) inc++; });
        var FIX = /^a\.?d\.? ?\d{4}|^\[a\s?s\s+amended|^ver(sion)?\W*\d|\b(bench|court|tribunal)$|^clauses$|^sections$/i.test(t);
        var tight = g.filter(function (x) { return x >= md * 0.5 && x <= md * 1.6; }).length / g.length, reg = N * md / Math.max(1, at[L[N - 1].i] - at[L[0].i]);
        var A = md >= 900 && md <= 8000 && V.length >= N * 0.7 && inc >= (V.length - 1) * 0.7;
        var B = md >= 900 && md <= 8000 && N >= 12 && tight >= 0.6 && reg >= 0.75 && reg <= 1.4 && (FIX || w.length >= 3 || /\d{3,}|@|\d\/\d/.test(t)) && !lett && !HEADS.test(t);
        // a book's title on some seventy pages, however uneven their length
        if (!A && !B && N >= 30 && w.length >= 3 && cap >= w.length * 0.75 && !lett && !/^(stat|see|rule)/i.test(t) && sum / N <= 8000) B = true;
        if (!A && !B) return;
        var own = /^(\d+(\.\d+)*[.)]?\s+\D|chapter|part|annex|append|rule \d)/i.test(k);
        L.forEach(function (e, q) { if (q === 0 && (own || e.j < 12) && !EREF.test(T[e.i])) return; gone[e.i] = 1; pg[e.i] = 1; hit[e.i] = 1; });
      });
      if (full.some(function (x) { return hit[x] && /swamy/i.test(T[x]); })) full.forEach(function (x) { if (!gone[x] && /^\[ ?RULE \d+[A-Z-]*$|^RULE \d+[A-Z-]* \] [^a-z]+ \d{1,3}$/.test(T[x])) { gone[x] = 1; pg[x] = 1; } });
      for (var turn = 0; turn < 3; turn++) {
        var P = {}, more = 0; full.forEach(function (x, j) { if (!gone[x] && T[x].length >= 5 && T[x].length <= 110 && !KEEP.test(T[x]) && !COLS.test(T[x])) { var k = edge(T[x])[0].toLowerCase().replace(/\s+/g, ' '); (P[k] || (P[k] = [])).push({ i: x, a: hit[full[j - 1]], b: hit[full[j + 1]], j: j }); } });
        Object.keys(P).forEach(function (k) { var L = P[k], a = L.filter(function (e) { return e.a; }), b = L.filter(function (e) { return e.b; }), by = a.length > b.length ? a : b; if (by.length >= 6 && by.length >= L.length * 0.75) by.forEach(function (e) { gone[e.i] = 1; pg[e.i] = 1; hit[e.i] = 1; more++; }); });
        if (!more) break;
      }
    })();
    function titles(at, far) { for (var round = 0; round < 6; round++) {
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
        if (far && num) return; if (!up) return; gp.sort(function (x, y) { return x - y; }); if (gp[gp.length >> 1] < 200) return;
        // how many of the pages between its first and last place carry it
        var pages = 0, prev = -9; for (var q = by[0].j; q <= by[by.length - 1].j; q++) if (gone[full[q]]) { if (q - prev > 4) pages++; prev = q; }
        var cover = by.length / Math.max(1, pages);
        if (cover < (N >= 8 ? 0.4 : 0.6)) return;
        // a numbered heading or a chapter's name printed again on its later pages: the first one is the heading itself
        var own = /^(\d+(\.\d+)*[.)]?\s+\D|chapter|part|annex|append)/i.test(k);
        by.forEach(function (e, q) { if (q === 0 && (own || (e.j < 12 && !gone[full[e.j - 1]]))) return; gone[e.i] = 1; more++; });
      });
      if (!more) break;
    } }
    titles(at);
    if (M) titles(far, 1);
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
    // A page number alone between two paragraphs, in posts too short for the counting rule above.
    function lone() {
      var U = /^(days?|months?|years?|per\s?cent|percent|lakhs?|crores?|hours?|weeks?|kms?|rupees|paise|times|minutes|hrs?|mins?|or|and|to|of|st|nd|rd|th|x|sq|kg|gms?|persons?|officials?|posts?)\b/i;
      var TAKES = /\b(within|than|rule|rules|para|paras|section|clause|no|nos|rs|upto|least|exceeding|exceed|chapter|annexure|item|sl|level|grade|table|page|article|form|part|maximum|minimum|every|next|last|first|aged?)\.?$/i;
      var own = {}, W3 = function (t) { return (t.match(/[A-Za-z\u0900-\u097f]{2,}/g) || []).length; }, C = [], five = 0, tot5 = 0;
      full.forEach(function (x) { var m = /^(\d{1,2})\s*[.)]\s*\S|^(\d{1,2})\.$/.exec(T[x]); if (m) own[m[1] || m[2]] = 1; });
      full.forEach(function (x, j) {
        var m = !gone[x] && /^[-–—*•]?\s*(\d{1,3})\s*[-–—*]?$/.exec(T[x]); if (!m) return;
        var a = j - 1, b = j + 1; while (a >= 0 && gone[full[a]]) a--; while (b < full.length && gone[full[b]]) b++;
        var u = T[full[a]] || '', z = T[full[b]] || '', v = +m[1]; if (W3(u) < 3 || W3(z) < 3) return;
        tot5++; if (v % 5 === 0 && v <= 60) five++;
        C.push({ i: x, v: v, p: at[x], est: at[x] / 2500 + 1, nb: a !== j - 1 || b !== j + 1,
          cut: u.length > 30 && /[a-z,;\-]$/.test(u) && !TAKES.test(u) && /^[a-z(]/.test(z) && !LISTNO.test(z) && !U.test(z) });
      });
      var bill = tot5 >= 40 && five >= tot5 * 0.65;          // a Bill's margin counts its lines 5, 10, 15 …
      C.forEach(function (e, q) {
        if (bill && e.v % 5 === 0) { gone[e.i] = 1; return; }
        if (e.cut && e.v >= 1 && e.v >= e.est * 0.4 && e.v <= e.est * 2.2 + 1) { gone[e.i] = 1; return; }
        e.fit = e.v >= 2 && e.v >= e.est * 0.4 && e.v <= e.est * 1.9 + 0.6 && e.p > 900 && (own[e.v] || !(own[e.v + 1] || own[e.v - 1]));
      });
      var F = C.filter(function (e) { return e.fit && !gone[e.i]; });
      F.forEach(function (e) {
        var kin = C.some(function (o) { return o !== e && (gone[o.i] || o.fit) && Math.abs(o.v - e.v) === 1 && (o.v > e.v) === (o.p > e.p) && Math.abs(o.p - e.p) >= 900 && Math.abs(o.p - e.p) <= 7000; });
        if (kin || e.nb || (e.v === 2 && own[2] && C.length <= 2)) gone[e.i] = 1;
      });
    }
    function runs() {
      var NUMO = /^[-–—]?\s*(\d{1,3})\s*[-–—.]?$/, LABEL = /^(\(?([a-z]|\d{1,2}|[ivx]{1,5})[.)]|\(?\d{1,2}\.\d|q\.?\s?\d|[•●▪➢*]|note\b|\(\s*[a-z\d]{1,4}\s*\))/i, JUNK = function (t) { return !/[A-Za-z\u0900-\u097f]{3}/.test(t); };
      var live = full.filter(function (x) { return !gone[x]; }), rk = {}, fk = {}, N = [], P = []; live.forEach(function (x, j) { rk[x] = j; if (/^\d{1,3}$/.test(T[x])) P.push(far[x]); }); full.forEach(function (x, j) { fk[x] = j; });
      // a table stands between two lines when more letters lie there than the lines have
      function table(a, b) { return M && a !== undefined && b !== undefined && far[b] - far[a] - T[a].length > 60; }
      full.forEach(function (x) {
        var m = NUMO.exec(T[x]); if (!m || /^\d+\.$/.test(T[x]) || +m[1] < 1) return;
        if (gone[x]) { N.push({ i: x, v: +m[1], p: far[x], e: 1, a: 1, g: 1 }); return; }
        var j = rk[x], u = j > 0 ? T[live[j - 1]] : '', z = j < live.length - 1 ? T[live[j + 1]] : '', al = M ? M.al[x] : '', same = al && j > 0 && j < live.length - 1 && M.al[live[j - 1]] === al && M.al[live[j + 1]] === al;
        var nu = /^[\W\d]*\d[\W\d]*$/.test(u) && u.length < 14, nz = /^[\W\d]*\d[\W\d]*$/.test(z) && z.length < 14 && !/^\d{1,2}[.)]$/.test(z), a = al && !same ? 1 : 0;
        var tB = table(full[fk[x] - 1], x), tA = table(x, full[fk[x] + 1]), tb = (tB && tA) || (a && (tB || tA)) ? 1 : 0; if (tb) a = 1;
        if (!a && (nu || nz)) return;
        if (/\b(no|nos|sn|page|sl|sr|rs|para|rule|item|annexure|form|total|particulars|name|description|details)\.?\s*:?$/i.test(u) && u.length < 40) return;
        N.push({ i: x, v: +m[1], p: far[x], a: a, tb: tb, mk: gone[full[fk[x] - 1]] || gone[full[fk[x] + 1]] ? 1 : 0, u: u, z: z, e: a || !z || (/^[a-z]/.test(z) && !/[.;:]\s*$/.test(u)) || (/^[a-z]{3}/.test(z)) || /^(form|annexure|appendix|chapter|schedule|part)\s*[-–:]?\s*(no\.?\s*)?[-–:]?\s*(\d|[IVX]+\b|[A-H]\b)/i.test(z) || LABEL.test(z) || LABEL.test(u) && u.length < 7 || JUNK(z) ? 1 : 0 });
      });
      if (N.length < 1 || N.length > 1500) return;
      var used = {}, HH = {};
      for (var turn = 0; turn < 6; turn++) {
        var R = N.filter(function (e) { return !used[e.i]; }), S1 = [], bestI = -1;
        R.forEach(function (e, q) {
          S1[q] = [1 + 2 * e.e, -1];
          for (var k = Math.max(0, q - 400); k < q; k++) { var o = R[k], dv = e.v - o.v, dp = e.p - o.p; if (dv < 1 || dv > 15 || dp < (e.tb && o.tb ? 60 : 450) * dv || dp > 8000 * dv) continue; if (S1[k][0] + 1 + 2 * e.e > S1[q][0]) S1[q] = [S1[k][0] + 1 + 2 * e.e, k]; }
          if (bestI < 0 || S1[q][0] > S1[bestI][0]) bestI = q;
        });
        if (bestI < 0) break;
        var ch = []; for (var q = bestI; q >= 0; q = S1[q][1]) ch.unshift(R[q]);
        ch.forEach(function (e) { used[e.i] = 1; });
        if (ch.length < 3) break;
        var f = ch[0], l = ch[ch.length - 1], s = (l.p - f.p) / (l.v - f.v), off0 = f.p / s - f.v, ev = 0, an = 0; var zz = {}; ch.forEach(function (e) { if (!e.g && e.z.length > 4) zz[e.z.slice(0, 18)] = (zz[e.z.slice(0, 18)] || 0) + 1; }); ch.forEach(function (e) { an += e.a; }); var inr = off0 >= -2.5 && off0 <= 3; ch.forEach(function (e) { if (!e.e && (inr || an >= 2) && zz[e.z.slice(0, 18)] >= Math.max(3, ch.length * 0.4)) e.e = 1; ev += e.e; }); ev /= ch.length;   // the same heading after them: the next page's own
        if (!((an >= 2 && ev >= 0.5) || (inr && (ev >= 0.6 || (ch.length >= 5 && ev >= 0.33))) || (ch.length >= 8 && ev >= 0.5))) continue;
        if (!an && s < 700) continue;
        // few numbers and none of them set apart: pages are of one length, a list's items are not
        if (an < 2 && ch.length < 12 && ch.some(function (e, q) { if (!q) return false; var o = ch[q - 1], z = (e.p - o.p) / (e.v - o.v); return z < s * (ch.length < 8 ? 0.42 : 0.28) || z > s * (ch.length < 8 ? 2.6 : 4); })) continue;
        Object.keys(zz).forEach(function (k) { if (zz[k] >= Math.max(5, ch.length * 0.4)) HH[k] = 1; });
        ch.forEach(function (e, q) {
          if (gone[e.i]) return;
          if (!e.e) {   // nothing beside it tells: its place between its neighbours must
            for (var b = q - 1; b >= 0 && !ch[b].e; b--); for (var c = q + 1; c < ch.length && !ch[c].e; c++);
            var B = ch[b] || ch[q - 1], C2 = ch[c] || ch[q + 1]; if (!B || !C2) { if (Math.abs(e.p / s - off0 - e.v) > 1.2) return; }
            else if (Math.abs(B.v + (e.p - B.p) / (C2.p - B.p) * (C2.v - B.v) - e.v) > 0.6 + 0.3 * (C2.v - B.v) / 2) return;
          }
          gone[e.i] = 1;
        });
        // a very short page between two that are known
        if (ch.length >= 8) ch.forEach(function (c, q) {
          var b = ch[q - 1]; if (!b || c.v - b.v < 2 || c.v - b.v > 6) return;
          for (var v = b.v + 1; v < c.v; v++) { var F = N.filter(function (e) { return e.v === v && e.p > b.p && e.p < c.p; }); if (F.length === 1 && !gone[F[0].i]) { gone[F[0].i] = 1; used[F[0].i] = 1; } }
        });
      }
      N.forEach(function (e) { if (!gone[e.i] && e.a && HH[e.z.slice(0, 18)]) gone[e.i] = 1; });
      // one or two only: centred or at the right, where the page would end; or right beside a scanner's or eOffice's mark
      N.forEach(function (e) {
        if (gone[e.i] || !(e.a || e.mk) || (e.a && P.length > 12) || /\b(day of|dated?|this|the|of)\W*$/i.test(e.u) || P.some(function (p) { return p !== e.p && Math.abs(p - e.p) < (e.a ? 400 : 150); })) return; var est = e.p / 2500 + 1, W3 = function (t) { return (t.match(/[A-Za-z\u0900-\u097f]{2,}/g) || []).length; };
        if (e.p > 500 && (e.a ? e.v >= est * 0.4 - 0.5 && e.v <= est * 1.9 + 0.6 : e.v >= est * 0.6 && e.v <= est * 1.6) && (!e.u || W3(e.u) >= 2) && (W3(e.u) >= 3 || W3(e.z) >= 3)) gone[e.i] = 1;
      });
    }
    // an eOffice number printed again beside the page numbers ("52591/2020/BUDGET")
    var act = null, ad = '';
    function refl() {
      var G = {}; full.forEach(function (x, j) { if (!gone[x] && /^\d{4,7}\/20\d\d\/[A-Za-z][\w&.()\- ]{0,40}$/.test(T[x])) (G[T[x]] || (G[T[x]] = [])).push(gone[full[j - 1]] || gone[full[j + 1]] ? x : -1); });
      Object.keys(G).forEach(function (k) { if (G[k].length >= 2) G[k].forEach(function (x) { if (x >= 0) gone[x] = 1; }); });
    }
    // an Act printed in the old statute book: "[CH. 2.] Government of India [26 GEO. 5.] Act, 1935." over each page, "A.D. 1935." beside it
    (function () {
      var C = {}, D = {}, m; full.forEach(function (x) {
        if ((m = /^\[?[^\][]{3,10}[\])1]{1,2}\W{0,3}([A-Z][A-Za-z ]{5,60}?)\.?\s*\[.{2,11}?[\])1]?\s*-?\s*Act, (\d{4})/.exec(T[x])) && /\b(G[EeUu][Oo]|Vict|Edw)\b/.test(T[x])) C[m[1] + '|' + m[2]] = (C[m[1] + '|' + m[2]] || 0) + 1;
        if ((m = /^A\.\s?D\.\s?(1[89]\d\d)\.?$/.exec(T[x]))) D[m[1]] = (D[m[1]] || 0) + 1;
      });
      Object.keys(C).forEach(function (k) { if (C[k] >= 5) act = k.split('|'); });
      if (act && D[act[1]] >= 8) ad = act[1];
      if (act) full.forEach(function (x) { if (T[x].length < 80 && ((ad && /^A\.\s?[DR]\.\s?\d{3}\S{0,4}(\s*Section\.?)?$/.test(T[x])) || T[x] === 'Act, ' + act[1] + '.' || /^\[?\d{1,2}\W{0,2}\s?G\w{1,2}\W{0,2}\s?\d\W{1,4}$/.test(T[x]) || (T[x].length < act[0].length + 12 && /^\[?\w{2,3}\W{0,3}\d{1,2}\W{1,4}[A-Z]/.test(T[x]) && T[x].replace(/\W+$/, '').slice(-act[0].length) === act[0]))) gone[x] = 1; });
    })();
    full.forEach(function (x, j) { if (j > 7 && T[x].length < 110 && (/^\W{0,3}(\d{1,3}\s+)?\[?\s*भाग\s+[IVX]+.{0,24}\]?\s*भारत\s+का\s+राज.{0,34}$/.test(T[x]) || /^\W{0,3}.?Hkkx\s*[IVX]+.{0,24}Hkkjr\s+dk\s+jkti.{0,34}$/.test(T[x]))) gone[x] = 1; });
    for (var turn = 0, was = -1; turn < 4 && was !== Object.keys(gone).length; turn++) { was = Object.keys(gone).length; lone(); runs(); refl(); titles(at); if (M) titles(far, 1); }
    // what went at three page breaks or more goes from inside a table as well; an office reference also from the edge of a paragraph
    var ran = {}, refs = {};
    full.forEach(function (x) { if (!gone[x] || T[x].length < 10 || weak[x] || base[x]) return; var k = key(T[x]); ran[k] = (ran[k] || 0) + 1; if ((/\d{4,}\/20\d\d/.test(T[x]) && T[x].length <= 80) || (T[x].length >= 40 && /\bpage\s*\d/i.test(T[x]))) refs[T[x]] = (refs[T[x]] || 0) + 1; });
    Object.keys(ran).forEach(function (k) { if (ran[k] < 3 || k.indexOf('#') < 0 || KEEP.test(k)) delete ran[k]; });
    Object.keys(sig).forEach(function (x) { delete gone[x]; });
    // every page mark counts here, also those on lines that have already gone
    var all4 = {}; T.forEach(function (x) { var m4 = x && /\bpage\s*\d{1,4}\s*of\s*(\d{1,4})(?!\d)/i.exec(x); if (m4) all4[m4[1]] = (all4[m4[1]] || 0) + 1; }); Object.keys(all4).forEach(function (k) { if (all4[k] > (tot[k] || 0)) tot[k] = all4[k]; });
    return { gone: gone, act: act, ad: ad, sig: Object.keys(sig).map(function (x) { return T[x]; }), base: base, cut: cutp, pages: tot, ran: ran, eo: Object.keys(eo), eon: eon, dts: dts.length, dtt: dtt, refs: Object.keys(refs).filter(function (r) { return refs[r] >= 3; }) };
  }
  // Where each line stands: letters before it (tables counted), and whether it is centred or at the right.
  function place(L, root) {
    var M = { pos: [], al: L.map(function (el) {
      for (var e = el, k = 0; e && k < 3; e = e.parentElement, k++) { var a = (e.style && e.style.textAlign) || (e.getAttribute && e.getAttribute('align')) || ''; if (a) return /^(right|end)$/i.test(a) ? 'r' : /^center$/i.test(a) ? 'c' : ''; }
      return '';
    }), keep: L.map(function (el) { return el.textContent.length < 40 && /^\W*\d{1,3}\W*$/.test(txt(el)) && /border-radius|display\s*:\s*(inline-)?(flex|grid)/i.test(el.getAttribute('style') || '') ? 1 : 0; }) }, ix = new Map(), acc = 0, had = {}, tw = document.createTreeWalker(root, 4), nd, up;
    L.forEach(function (el, i) { ix.set(el, i); M.pos[i] = 0; });
    while ((nd = tw.nextNode())) { for (up = nd.parentNode; up && up !== root && !ix.has(up); up = up.parentNode); if (ix.has(up) && !had[ix.get(up)]) { had[ix.get(up)] = 1; M.pos[ix.get(up)] = acc; } acc += nd.nodeValue.trim().length; }
    return M;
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
    if ((m = /^\W*THE GAZETTE OF INDIA\s*:\s*EXTRAORDINARY\s*(?=[\u0900-\u097f])/.exec(t))) R.push([m.index, m.index + m[0].length]);
    if (/THE GAZETTE OF INDIA/.test(t)) while ((m = re.exec(t))) R.push([m.index, m.index + m[0].length]);
    // the same header, misread or left open, at the head of a paragraph; after "SEC. 1" the page's number stands last
    if ((m = /^\s*(?:\d{1,4}\s+THE GAZETTER? OF INDIA\s*:?\s*EXTRAORDINARY\s*[\[{(]\s*PART\s+[IVX]+\s*[-–—]+(?!\s*SEC)|[\[{(]?\s*SEC\.?\s*\d+\s*[\]})]?\s*THE GAZETTER? OF INDIA\s*:?\s*EXTRAORDINARY\s*\d{1,4}(?![.)\d]))/i.exec(t)) && !R.length) R.push([m.index, m.index + m[0].length]);
    // the same marks run into a paragraph
    if ((m = /\s*\(computer no\.?\s*\d+\s*\)?\s*$/i.exec(t)) && /^file no/i.test(t) && t.length < 200 && !R.length) R.push([m.index, t.length]);
    function cut(a, b) { if (b > a && !R.some(function (x) { return x[0] < b && a < x[1]; })) R.push([a, b]); }
    S.eo.forEach(function (r) { for (var at = t.indexOf(r); at >= 0; at = t.indexOf(r, at + r.length)) if (!/^\s*(dated|dt)\b/i.test(t.slice(at + r.length)) && !/\b(no|vide)\.?\s*$/i.test(t.slice(0, at))) cut(at, at + r.length); });
    if ((m = /^\s*(?:\S{3,60}(?:\s\S{1,30}){0,2}\s)?(?:[iIl|]\/\d{4,}|1\/\d{5,})\/20\d\d\s*(?=[A-Z(\u0900-\u097f])/.exec(t)) && !EOFNOT.test(m[0]) && t.length > m[0].length) cut(m.index, m.index + m[0].length);
    if (/INDIA POST/.test(t)) { re = /INDIA POST\s*[-–—]\s*(?:APT|Advance Postal Technology)\s*Page\s*\d{1,3}\s*of\s*\d{1,3}/g; while ((m = re.exec(t))) cut(m.index, m.index + m[0].length); }
    if (t.indexOf(':_:') >= 0) { MARKW.lastIndex = 0; while ((m = MARKW.exec(t))) cut(m.index, m.index + m[0].length); }
    if (S.dts) { re = new RegExp(DTIME.source, 'g'); while ((m = re.exec(t))) { var af = t.slice(m.index + m[0].length), sk = /^\s*/.exec(af)[0].length; if (S.dts > 1 && S.dtt.length > 3 && af.slice(sk, sk + S.dtt.length) === S.dtt) cut(m.index, m.index + m[0].length + sk + S.dtt.length); } re = /\s*\babout:blank\s+\d{1,3}\/\d{1,3}/g; while ((m = re.exec(t))) cut(m.index, m.index + m[0].length); }
    if (/\/20[12]\d/.test(t)) { re = /(^|[^\d\/.\-])([I1l|]\/\d{6,8}\/20[12]\d)(?!\s*(?:dated|dt|\/|-))/g; while ((m = re.exec(t))) if (!/\b(no|vide|letter|number)\W*$/i.test(t.slice(0, m.index + m[1].length))) cut(m.index + m[1].length, m.index + m[0].length); }
    if ((m = SCANT.exec(t))) cut(m.index, t.length);
    if (S.act && (m = new RegExp('^\\s*\\[?[^\\][]{3,10}[\\])1]{0,2}\\W{0,3}' + S.act[0] + '\\.?\\s*\\[(?:[^\\]]{2,13}?[\\])1]{0,2}\\s*-?\\s*Act, ' + S.act[1] + '\\.?(\\s*\\](?=\\s*$))?|[^\\][]{2,10}\\])(\\s*Section\\.?\\s*$)?').exec(t))) cut(m.index, m.index + m[0].length);
    if (S.ad) { re = new RegExp('(^|\\s)A\\.\\s?D\\.\\s?' + S.ad + '[.,](\\s*Section\\.?\\s*$)?', 'g'); while ((m = re.exec(t))) cut(m.index, m.index + m[0].length); }
    if (S.sig.length && S.sig.indexOf(t.replace(/[\u00a0\u200b]/g, ' ').replace(/\s+/g, ' ').trim()) >= 0) { var tl0 = t.replace(/\s+$/, ''), so = /A?digitally\s+signed\s+by\W*\s/i.exec(t); cut(so.index, so.index + so[0].length); if ((m = /\s*Date\W*\s*\d.{0,14}?\d\d?:\d.{0,12}?(?=\s[A-Za-z(]|$)|\s*Date\W*\s*\d[\d.\-\/]*/i.exec(tl0.slice(so.index + so[0].length)))) cut(so.index + so[0].length + m.index, so.index + so[0].length + m.index + m[0].length); return R.sort(function (a, b) { return a[0] - b[0]; }); }
    if ((m = SIGNT.exec(t))) cut(m.index, t.length);
    if ((m = /^\s*page\s*\d{1,3}\s*of\s*\d{1,3}\s*(?=[A-Z])/i.exec(t)) && !/^\s*page\s*\d+\s*of\s*\d+\s+of\b/i.test(t)) cut(m.index, m.index + m[0].length);
    if ((m = PGTAIL.exec(t)) && /\d|\b[Il]\b/.test(m[0]) && !/\b(at|on|in|see|from|per|to|and|the|vide|same|refer|this|each|please)\s*$/i.test(t.slice(0, m.index))) cut(m.index, t.length);
    if ((m = /\s*\bpage\s*\d{1,3}\s*of\s*\d{0,3}\w?\W{0,2}$/i.exec(t)) && m.index > 0 && !/\b(at|on|in|see|from|per|to|and|the|vide|same|refer|this|each|please)\s*$/i.test(t.slice(0, m.index))) cut(m.index, t.length);
    if ((m = CONTT.exec(t)) && !/\b(be|is|are|was|were|not|to)\s*$/i.test(t.slice(0, m.index + 1))) cut(m.index + (/^[.;:,)]/.test(m[0]) && !/^\.\s*\./.test(m[0]) ? 1 : 0), t.length);
    S.refs.forEach(function (r) {
      if (/\bpage\s*\d/i.test(r)) { for (var at = t.indexOf(r); at >= 0; at = t.indexOf(r, at + r.length)) R.push([at, at + r.length]); return; }
      var q = r.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&').replace(/\s+/g, '\\s+');
      if ((m = new RegExp('^\\s*' + q + '(?=\\s)').exec(t)) || (m = new RegExp('\\s' + q + '\\s*$').exec(t))) if (!R.some(function (x) { return x[0] < m.index + m[0].length && m.index < x[1]; })) R.push([m.index, m.index + m[0].length]);
    });
    re = /([^\s(]*)([\s(]*)\bpage\s*[-–:]?\s*(\d{1,4})\s*of\s*(\d{1,4})(?!\d)(?:o\b)?\)?/gi;
    if (/page/i.test(t)) while ((m = re.exec(t))) if (pages[m[4]] >= 2 && +m[3] <= +m[4] && !(pages[m[4]] >= 3 ? /^(at|see|vide|refer|from)$/i : /^(at|on|in|see|from|per|to|and|the|of|vide|same|or|refer|this|each)$/i).test(m[1])) cut(m.index + m[1].length + m[2].length, m.index + m[0].length);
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
  // The title printed beside "Page 3 of 33" on every page, wherever the mark stands: in a small table of its own,
  // in the middle of a paragraph, or run together with the words of the page.
  var MARKN = /\bpage\s*(?:no\.?)?\s*[-–:|]?\s*(\d{1,4})\s*(?:of|\/)\s*(\d{1,4})(?!\d)\)?|\b(\d{1,4})\s*\|\s*p\s?a\s?g\s?e(?![a-z])/gi, BLK = 'p,div,h1,h2,h3,h4,h5,h6,li,td,th';
  function beside(d) {
    if (!/p\s?a\s?g\s?e/i.test(d.textContent)) return null;
    var tw = d.ownerDocument.createTreeWalker(d, 4), nd, N = [], s = '', was = null, m, G = {}, cuts = [];
    while ((nd = tw.nextNode())) {
      var pe = nd.parentElement; if (!pe || /^(STYLE|SCRIPT)$/.test(pe.tagName) || pe.closest('[data-rl-formbar],[data-rl-jumpnav]')) continue;
      var bl = pe.closest(BLK), tb = pe.closest('table'); if (tb && !d.contains(tb)) tb = null; if (bl !== was) s += '\n'; was = bl;
      N.push({ n: nd, a: s.length, b: s.length + nd.length, bl: bl, tb: tb }); s += nd.nodeValue;
    }
    function at(p) { var lo = 0, hi = N.length - 1; while (lo < hi) { var c = (lo + hi + 1) >> 1; if (N[c].a <= p) lo = c; else hi = c - 1; } return N[lo]; }
    MARKN.lastIndex = 0; while ((m = MARKN.exec(s))) { var g0 = m[2] || 'bar', v = +(m[1] || m[3]); if (m[2] && v > +m[2]) continue; (G[g0] || (G[g0] = [])).push({ a: m.index, b: m.index + m[0].length, v: v }); }
    Object.keys(G).forEach(function (g0) {
      var L = G[g0], n = L.length; if (n < 3 || (g0 !== 'bar' && n < g0 * 0.3) || L.some(function (x, q) { return q && x.v <= L[q - 1].v; })) return;
      // the words next to each mark, nearest first; another table's words, or a long table's, are not a title
      function words(q, side) {
        var x = L[q], R = [], tbl = at(x.a).tb, small = tbl && txt(tbl).length < 300, from = side < 0 ? Math.max(q ? L[q - 1].b : 0, x.a - 260) : x.b, to = side < 0 ? x.a : Math.min(q < n - 1 ? L[q + 1].a : s.length, x.b + 260), re = /[^\s\u00a0\u200b]+/g, w; re.lastIndex = from;
        while ((w = re.exec(s)) && w.index < to) R.push({ a: w.index, b: Math.min(to, w.index + w[0].length), k: w[0].toLowerCase().replace(/\d+/g, '#') });
        if (side < 0) R.reverse();
        for (var c = 0; c < R.length; c++) { var t0 = at(R[c].a).tb; if (t0 && !(t0 === tbl && small)) return R.slice(0, c); }
        return R;
      }
      // the title a few words away from the mark on most pages, and found nowhere else
      function near4(R, side) {
        var W0 = R.map(function (r) { return side < 0 ? r.slice().reverse() : r; }), J = W0.map(function (r) { return ' ' + r.map(function (w) { return w.k; }).join(' ') + ' '; }), all = null;
        for (var len = 14; len >= 4; len--) for (var q0 = 0; q0 < Math.min(3, n); q0++) for (var k0 = 0; k0 + len <= W0[q0].length; k0++) {
          var g = W0[q0].slice(k0, k0 + len), ph = ' ' + g.map(function (w) { return w.k; }).join(' ') + ' ', hit = J.filter(function (x) { return x.indexOf(ph) >= 0; }).length;
          if (hit < 4 || hit < 0.6 * n || hit < 0.75 * J.filter(function (x) { return x.trim(); }).length) continue;
          var raw = s.slice(g[0].a, g[len - 1].b), lw = raw.match(/[A-Za-z]{3,}/g) || []; if (lw.length < 3 || /[:;]$/.test(raw) || lw.filter(function (w) { return /^[A-Z]/.test(w); }).length < 0.7 * lw.length) continue;
          if (all === null) all = ' ' + s.toLowerCase().replace(/\d+/g, '#').replace(/[\s\u00a0\u200b]+/g, ' ') + ' ';
          if (all.split(ph).length - 1 > hit + 3) continue;
          // the words that most of them share before and after it are part of it
          var at4 = []; W0.forEach(function (r, q) { for (var z = 0; z + len <= r.length; z++) if (' ' + r.slice(z, z + len).map(function (w) { return w.k; }).join(' ') + ' ' === ph) { at4.push({ r: r, q: q, a: z, b: z + len - 1 }); z += len - 1; } });
          [-1, 1].forEach(function (way) {
            for (var step = 0; step < 16; step++) {
              var nx = {}; at4.forEach(function (x) { var w = x.r[way < 0 ? x.a - 1 : x.b + 1]; if (w && !x['e' + way]) nx[w.k] = (nx[w.k] || 0) + 1; });
              var more = Object.keys(nx).sort(function (a, b) { return nx[b] - nx[a]; })[0]; if (!more || nx[more] < Math.max(3, 0.6 * at4.length) || /[:;]$/.test(more) || (/#/.test(more) && !/[a-z]/.test(more))) break;
              at4.forEach(function (x) { var w = x.r[way < 0 ? x.a - 1 : x.b + 1]; if (w && !x['e' + way] && w.k === more) { if (way < 0) x.a--; else x.b++; } else x['e' + way] = 1; });
            }
          });
          at4.forEach(function (x) { if (x.q === 0 && L[0].v <= 1) return; cuts.push([x.r[x.a].a, x.r[x.b].b]); });
          return;
        }
      }
      [-1, 1].forEach(function (side) {
        var R = L.map(function (x, q) { return words(q, side); }), keep = L.map(function (x, q) { return q; }), len = 0;
        for (var k = 0; k < 24; k++) {
          var C = {}; keep.forEach(function (q) { var w = R[q][k]; if (w) (C[w.k] || (C[w.k] = [])).push(q); });
          var top = Object.keys(C).sort(function (a, b) { return C[b].length - C[a].length; })[0];
          if (!top || C[top].length < Math.max(3, 0.6 * n) || C[top].length < 0.85 * keep.length) break;
          keep = C[top]; len = k + 1;
        }
        if (!len) { near4(R, side); return; }
        var one = R[keep[1]].slice(0, len); if (side < 0) one.reverse();
        var ph = one.map(function (w) { return s.slice(w.a, w.b); }).join(' '); if (ph.replace(/[^A-Za-z\u0900-\u097f]/g, '').length < 6) return;
        var mine = keep.map(function (q) { var W0 = R[q].slice(0, len), a = Math.min(W0[0].a, W0[len - 1].a), b = Math.max(W0[0].b, W0[len - 1].b), ip = /^POST\b/.test(s.slice(a, b)) && /INDIA\s+$/.exec(s.slice(Math.max(0, a - 9), a)); return [ip ? a - ip[0].length : a, b]; });
        // it is given once in the post: where it stands nowhere else, the first one stays
        var pk = ph.toLowerCase().replace(/\d+/g, '#').replace(/[^a-z#\u0900-\u097f]/g, ''), fl = s.toLowerCase().replace(/\d+/g, '#').replace(/[^a-z#\u0900-\u097f]/g, ''), c0 = 0; for (var z = fl.indexOf(pk); z >= 0; z = fl.indexOf(pk, z + pk.length)) c0++;
        if (c0 <= mine.length && L[keep[0]].v <= 2) mine.shift();
        cuts = cuts.concat(mine);
      });
      // a mark in the middle of a paragraph goes here; one that ends or opens a line is a page break and is taken below
      L.forEach(function (x) {
        var b = at(x.a).bl; if (!b || at(x.a).tb) return; var l = s.lastIndexOf('\n', x.a) + 1, r = s.indexOf('\n', x.b); if (r < 0) r = s.length;
        var by = cuts.filter(function (c) { return (c[1] <= x.a && c[1] >= l && !/\S/.test(s.slice(c[1], x.a))) || (c[0] >= x.b && c[0] < r && !/\S/.test(s.slice(x.b, c[0]))); }).length, bf = /\S/.test(s.slice(l, x.a)), af = s.slice(x.b, r).trim();
        if (by ? af : bf && af.length >= 15 && !/INDIA\s+POST.{0,40}$/.test(s.slice(l, x.a))) cuts.push([x.a, x.b]);
      });
    });
    if (!cuts.length) return null;
    // nothing is taken yet: the lines are read first as they stand
    return function () {
    cuts.sort(function (a, b) { return a[0] - b[0]; });
    var hit = [];
    for (var i = N.length - 1; i >= 0; i--) { var e = N[i], t = e.n.nodeValue, ch = false; for (var c = cuts.length - 1; c >= 0; c--) { var a = Math.max(cuts[c][0], e.a), b = Math.min(cuts[c][1], e.b); if (a < b) { t = t.slice(0, a - e.a).replace(/\s+$/, ' ') + t.slice(b - e.a); ch = true; } } if (ch) { e.n.nodeValue = t; hit.push(e.bl); } }
    hit.forEach(function (b) { if (b && b.isConnected && b.closest('table') && !/^T[DH]$/.test(b.tagName) && b !== d && !txt(b) && !b.querySelector('img,table')) b.remove(); });
    };
  }
  // Page lines kept in a table: a row, or a whole small table, that holds nothing else.
  function tableFeet(d, S) {
    var ch = false, pages = S.pages, C = {}, rows = [];
    [].forEach.call(d.querySelectorAll('tr'), function (tr) {
      if (tr.querySelector('table,img')) return; var t = txt(tr); if (!t || t.length > 200) return;
      if (PGOF.test(t) || FOOT.test(t) || markLine(t) || (STAMP.test(t) && t.length > 8) || FILENO.test(t) || S.ran[key(t)]) { rows.push([tr, t]); var k = key(t); C[k] = (C[k] || 0) + 1; }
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
      var m = PGOF.exec(t); if (!(m ? (m.index < 2 || pages[m[5]] >= 2 || t.length < 90) : (FOOT.test(t) || (markLine(t) && !DOTNO.test(t)) || S.ran[key(t)] || (STAMP.test(t) && t.length > 12)))) return;
      if (txt(el.closest('td,th')) === t && el.closest('table').rows.length > 1 && !m) return;
      el.remove(); ch = true;
    });
    // a page mark run into the words of a cell
    [].forEach.call(d.querySelectorAll('td,th'), function (c) {
      if (c.querySelector('table')) return; var t = c.textContent; if (t.length < 12 || !/INDIA POST|:_:|\/20\d\d/.test(t)) return;
      var R = cellCuts(t, S); if (R.length) { snip(c, R); ch = true; }
    });
    return ch;
  }
  function cellCuts(t, S) {
    var R = [], m, re = /INDIA POST\s*[-–—]\s*(?:APT|Advance Postal Technology)\s*Page\s*\d{1,3}\s*of\s*\d{1,3}/g;
    while ((m = re.exec(t))) R.push([m.index, m.index + m[0].length]);
    MARKW.lastIndex = 0; while ((m = MARKW.exec(t))) R.push([m.index, m.index + m[0].length]);
    S.eo.forEach(function (r) { for (var at = t.indexOf(r); at >= 0; at = t.indexOf(r, at + r.length)) if (!R.some(function (x) { return x[0] < at + r.length && at < x[1]; })) R.push([at, at + r.length]); });
    return R.sort(function (a, b) { return a[0] - b[0]; });
  }
  function joins(a, b) {
    if (/^\(?([a-z]|[ivx]+|\d+(\.\d+)*)[.)]/i.test(b) || !/[a-z0-9,\-]$/i.test(a) || a.length < 12) return false;
    if (a.length > 40 && FNWORD.test(a) && /^[A-Za-z0-9(“"‘'₹]/.test(b) && !HEADS.test(b)) return true;   // "… respective Heads of" / "Account."
    if (/^[a-z]/.test(b) || /^\([a-z]{3,}/.test(b)) return true;
    return /^\d/.test(b) && /[a-z,]$/i.test(a) && !/^\d+(\.\d+)*\s*([A-Z]|$)/.test(b) && /[a-z]{3}/i.test(b);
  }
  var DONE = '<!--rl-pc8-->';
  function html(h) {
    if (!h || typeof h !== 'string' || h.slice(-DONE.length) === DONE) return h;
    var r = clean(h); return r && /<\w/.test(r) ? r + DONE : r;
  }
  function clean(h) {
    if (!h || typeof DOMParser === 'undefined' || !/<\w/.test(h)) return h;
    if (/^\s*<div\b[^>]*\bdata-rl-pdf="1"/.test(h)) return h;   // read by rl-pdf.js, which left the page lines out by their place on the page
    var d;
    try { d = new DOMParser().parseFromString('<div id="rl-pc">' + h + '</div>', 'text/html').getElementById('rl-pc'); } catch (e) { return h; }
    if (!d) return h;
    var changed = false;
    // Thin full-width pictures are ruled lines, not content.
    [].slice.call(d.querySelectorAll('img')).forEach(function (im) {
      var w = +im.getAttribute('width') || 0, hh = +im.getAttribute('height') || 0;
      if (w && hh && w / hh > 14) { var p = im.parentElement; im.remove(); changed = true; if (p && p !== d && !txt(p) && !p.querySelector('img,table')) p.remove(); }
    });
    var bs = beside(d);
    var leaves = [].slice.call(d.querySelectorAll('p,div,h1,h2,h3,h4,h5,h6,li')).filter(function (el) {
      return !el.closest('table') && !el.querySelector('p,div,h1,h2,h3,h4,h5,h6,li,table');
    });
    var PL = place(leaves, d), S = scan(leaves.map(txt), PL), gone = [];
    Object.keys(S.gone).forEach(function (i) { gone[i] = 1; });
    if (bs) { var hadt = leaves.map(txt); bs(); changed = true; leaves.forEach(function (el, i) { if (hadt[i] && !txt(el) && !el.querySelector('img')) gone[i] = 1; }); }
    // A page number sits next to a footer/header line, or the lone numbers run in order (2, 3, 4 …).
    var nums = [];
    leaves.forEach(function (el, i) { var t = txt(el); if (!gone[i] && !PL.keep[i] && NUM.test(t)) nums.push({ i: i, v: +t.replace(/\D/g, '') }); });
    // "(3)" counts only right beside a footer line; a plain "3" within three lines of one.
    var near = function (i, r) { for (var k = Math.max(0, i - r); k <= Math.min(leaves.length - 1, i + r); k++) if (S.base[k] && k !== i) return true; return false; };
    nums.forEach(function (n) { var t = txt(leaves[n.i]); if (near(n.i, /[()\[\]]/.test(t) ? 1 : 3)) gone[n.i] = 1; });
    var ends = {};
    leaves.forEach(function (el, i) {
      if (gone[i]) return;
      var R = cutsOf(el.textContent, S.cut[i], S);
      if (R.length) { var tl = el.textContent.replace(/\s+$/, '').length; if (R[R.length - 1][1] >= tl) ends[i] = 1; snip(el, R); changed = true; if (!txt(el) || markLine(txt(el))) { gone[i] = 1; return; } }
      var r = inlineClean(el.innerHTML); if (r === null) return;
      el.innerHTML = r.replace(/^\s+|\s+$/g, ''); changed = true;
      var t = txt(el); if (!t || NUM.test(t)) gone[i] = 1;
    });
    var cut = [];
    leaves.forEach(function (el, i) { if (gone[i]) { cut.push(i); if (!FOOT.test(hadt ? hadt[i] : txt(el))) for (var q = i + 1; q < leaves.length; q++) if (!gone[q]) { leaves[q].setAttribute('data-rl-brk', '1'); break; } el.remove(); changed = true; } });
    if (tableFeet(d, S)) changed = true;
    // Where a page break was: empty lines go, a sentence cut in two is joined, and the gap closes.
    var brk = {}; cut.forEach(function (i) { brk[i] = 1; });
    var idx = leaves.map(function (el, i) { return i; }).filter(function (i) { return !gone[i]; });
    function afterCut(ix, q) { return q > 0 && ix[q] - ix[q - 1] > 1; }
    for (var k = 0; k < idx.length; k++) {
      var el = leaves[idx[k]];
      if (!el.isConnected) continue;
      var t = txt(el);
      if (!t && !el.querySelector('img,table,br')) {
        var pe = k > 0 ? leaves[idx[k - 1]] : null;
        if ((pe && !txt(pe) && !pe.querySelector('img,table')) || (idx[k] > 0 && brk[idx[k] - 1])) { el.remove(); changed = true; continue; }
      }
      if (topPt(el) > 24) { setTop(el, 10); changed = true; }
      if (!afterCut(idx, k) && el.tagName === 'P' && k > 0 && /^[A-Za-z0-9().\-]+\/\S+\s+(dated|dt\.?)\s/i.test(t)) {
        var pr = leaves[idx[k - 1]];
        if (pr.isConnected && pr.tagName === 'P' && pr.nextElementSibling === el && txt(pr).length > 60 && /[A-Za-z,\-]$/.test(txt(pr))) { pr.innerHTML = pr.innerHTML.replace(/\s+$/, '') + ' ' + el.innerHTML.replace(/^\s+/, ''); el.remove(); changed = true; continue; }
      }
      var afterBreak = false; for (var j = idx[k] - 1; j >= 0 && (gone[j] || !leaves[j].isConnected); j--) if (gone[j]) { afterBreak = true; break; }
      if (k > 0 && ends[idx[k - 1]]) afterBreak = true;
      if (afterBreak && k > 0 && /^(P|DIV)$/.test(el.tagName)) {
        var prev = null; for (var q = k - 1; q >= 0; q--) { var c = leaves[idx[q]]; if (c.isConnected && txt(c)) { prev = c; break; } }
        if (prev && /^(P|LI|DIV)$/.test(prev.tagName) && joins(txt(prev), t)) {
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
    if (w >= 640 || W.RLWide) return false;   // RLWide: the checker asks for the full layout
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
      if (R.length) { lines[i] = l.trim(); if (!lines[i] || markLine(lines[i])) { gone[i] = 1; return; } }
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
    var L = [].slice.call(root.querySelectorAll('p,div,h1,h2,h3,h4,h5,h6,li')).filter(function (el) { return !el.closest('table,[data-rl-formbar],[data-rl-jumpnav],[data-rl-pdf="1"]') && !el.querySelector('p,div,h1,h2,h3,h4,h5,h6,li,table,img'); });
    var bs = beside(root), S = scan(L.map(txt), place(L, root)), n = 0;
    if (bs) { var hadt = L.map(txt); bs(); n = 1; L.forEach(function (el, i) { if (hadt[i] && !txt(el)) S.gone[i] = 1; }); }
    var was = false, pv = null;
    L.forEach(function (el, i) {
      if (S.gone[i]) { el.remove(); n++; was = true; return; }
      if (was && txt(el)) {
        was = false;
        if (pv && pv.isConnected && pv.tagName === 'P' && el.tagName === 'P' && pv.parentNode === el.parentNode && !S.cut[i] && joins(txt(pv), txt(el))) { pv.innerHTML = pv.innerHTML.replace(/\s+$/, '') + ' ' + el.innerHTML.replace(/^\s+/, ''); el.remove(); n++; return; }
      }
      if (txt(el)) pv = el;
      var R = cutsOf(el.textContent, S.cut[i], S); if (R.length) { snip(el, R); n++; if (!txt(el) || markLine(txt(el))) el.remove(); }
    });
    return tableFeet(root, S) || n > 0;
  }
  // Run last, on the finished post, after each reader's own layout steps.
  function mobile(h) {
    if (!h || typeof DOMParser === 'undefined' || W.RLWide || (W.innerWidth || 1024) >= 640) return h;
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
