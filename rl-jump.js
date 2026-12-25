/* Postal Rulings: the "Jump to" list of a post - chapters, rules, appendices, forms, headings and
   numbered paragraphs, each named by its subject. One file for the Classic, Cozy, Fireside and
   Sapphire looks and for the blog; loaded by rl-forms.js. It is drawn on screen only and is never
   part of the saved post. A list made by hand (Edit index) is shown as it was made. */
(function (W, D) {
  'use strict';
  if (W.RLJump) return;
  var SKIP = '[data-rl-jumpnav],[data-rl-formbar],[data-rl-fitbar],[data-rl-anchor-btn],[data-rl-jump],.rltoc,.rlfold,.rl-side,.post-body .actions,script,style,template,button,svg';
  var BLOCK = 'p,div,table,ul,ol,li,h1,h2,h3,h4,h5,h6,section,blockquote';
  var one = function (s) { return String(s || '').replace(/[\u200b\u2060\ufeff]/g, '').replace(/[\s\u00a0]+/g, ' ').trim(); };
  var solid = function (s) { return String(s || '').replace(/[\s\u00a0\u200b]+/g, '').length; };
  var norm = function (s) { return String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''); };

  // ---------- the post as lines, in reading order ----------
  function words(c) { if (!c.querySelector('br,' + SKIP)) return one(c.textContent); var x = c.cloneNode(true); x.querySelectorAll(SKIP).forEach(function (n) { n.remove(); }); x.querySelectorAll('br').forEach(function (n) { n.replaceWith(' '); }); return one(x.textContent); }
  function leaves(el, out) {
    Array.prototype.forEach.call(el.children, function (c) {
      if (c.matches(SKIP)) return;
      if (c.tagName === 'TABLE') { out.push({ el: c, t: '', table: 1 }); return; }
      if (c.querySelector(BLOCK)) { leaves(c, out); return; }
      var t = words(c); if (t) out.push({ el: c, t: t });
    });
    return out;
  }
  var css = function (n, p) { var v = n.style && n.style[p]; return v || ''; };
  // share of a line that is bold
  function heavy(x) {
    if (x.b != null) return x.b;
    var el = x.el, n = solid(x.t) || 1;
    if (/^H[1-6]$/.test(el.tagName) || /^(bold|[6-9]00)/.test(css(el, 'fontWeight')) || el.closest('b,strong')) return (x.b = 1);
    var s = 0; el.querySelectorAll('b,strong,span,font').forEach(function (k) { if ((/^(B|STRONG)$/.test(k.tagName) || /^(bold|[6-9]00)/.test(css(k, 'fontWeight'))) && !(k.parentElement && k.parentElement.closest('b,strong') && el.contains(k.parentElement.closest('b,strong')))) s += solid(k.textContent); });
    return (x.b = Math.min(1, s / n));
  }
  function lined(x) { var u = 0; x.el.querySelectorAll('u').forEach(function (k) { u += solid(k.textContent); }); return u / (solid(x.t) || 1); }
  function centred(el) { for (var i = 0; el && i < 3; i++, el = el.parentElement) { var a = css(el, 'textAlign') || el.getAttribute('align') || (el.tagName === 'CENTER' ? 'center' : ''); if (a) return /center/.test(a); } return false; }
  var caps = function (t) { var l = t.replace(/[^A-Za-z]/g, ''); return l.length > 4 && l === l.toUpperCase(); };

  // ---------- what a line is ----------
  var NUM = '(?:[0-9]{1,3}[A-Z]?|[IVXL]{1,6}|[A-Z])';
  var MAJOR = new RegExp('^[\\[("\u201c\u2018\']*(chapter|ch|part|section|schedule|appendix|annexure|annex|anx|enclosure|volume|unit|module|\u0905\u0928\u0941\u0932\u0917\u094d\u0928\u0915|\u092a\u0930\u093f\u0936\u093f\u0937\u094d\u091f|\u0905\u0927\u094d\u092f\u093e\u092f)(?![a-z\u0900-\u097f])[\\s.:\\-\u2013\u2014]*(' + '(?:no\\.?\\s*)?[\'"\u2018\u201c(]?' + NUM + '(?:\\s?[-/(]\\s?[0-9A-Z]{1,3}\\)?)?[\'"\u2019\u201d)]?' + ')?(?=$|[\\s.:,\\-\u2013\u2014)\\]"\u201d])', 'i');
  var RULE = /^["\u201c]*(ru[l1i]e|article|clause|para(?:graph)?|section|sec\.?|regulation|s\.?\s?r\.?|f\.?\s?r\.?)\s*[-.]?\s*(?:no\.?\s*)?(\d{1,3}(?:-?[A-Z]{1,2}(?![a-z]))?)(?:\s*((?:\(\s*[0-9a-zA-Z]{1,4}\s*\)\s*)+))?(?=$|[\s.:,\-\u2013\u2014)])/i;
  var PARA = /^[\[(]?\s*(\d{1,2})\s*[.)\]]\s*(?=[^\s\d./)])/;
  var ASK = /^(?:q(?:uestion|ues|n)?\.?\s*(?:no\.?)?\s*[-.:(]?\s*(\d{0,3})\s*[.):\-]*)\s+(?=\S)/i;
  var TAIL = /^(to[,:.]?$|to[,:]\s|copy\s*(also\s*)?(by\s+(e-?)?(mail|post|fax)\s+)?(to|forwarded|submitted|for)|copies?\s+(also\s+)?(to|forwarded|for)\b|forwarded\s+to|for\s+information|distribution|endorsement|yours?\s+(faithfully|sincerely)|memo\s*no|\u0938\u0947\u0935\u093e \u092e\u0947\u0902|\u092a\u094d\u0930\u0924\u093f\u0932\u093f\u092a\u093f)/i;
  var HEADNO = /^(government of|govt\.? of|ministry of|department of|dept\.? of|directorate|office of|o\/o|india post|dak bhawan|parliament street|sansad marg|new delhi|north block|nirman bhawan|sardar patel|bharat sarkar|\u092d\u093e\u0930\u0924|f\.?\s*no|no\.|file no|dated?\b|date\s*[:\-]|tel|fax|e-?mail|website|www\.|http|page\b|signature|sd\/|place\b|name\b|designation\b|office memorandum$|memorandum$|order$|circular$|corrigendum$|addendum$|notification$|immediate$|most immediate$|by e-?mail|speed post|subject?\b|sub\s*[:.\-]|ref\b|reference\b|encl|yours|note\s*[:.\-]?$|nil$|contents$|index$|table of contents|s[li1]?\.?\s*no|contd|p\.t\.o|\*+)/i;
  var GAZ = /gazette of|extraordinary|\u0905\u0938\u093e\u0927\u093e\u0930\u0923|\bsec(?:tion)?\s*[.\-\u2013]?\s*\d\s*[(\]]/i;
  var IDLE = /^(?:jump to.*|total|office|modified|applicable|other|others|yes|no|nil|remarks?|approved|important|sent|date|name|amount|rate|rates|group|level|or|and|city|state|contents|index|foreword|sd|draft|copy|page|grand total|sub total)$/i;
  var POST = /^(?:the\s+)?(?:(?:sr|senior|dy|deputy|jt|joint|addl|additional|asst|asstt|assistant|under|chief|principal|section|desk|accounts?|administrative|executive|superintending|superintendent|director|secretary|manager|member|chairperson|chairman|adviser|advisor|a\.?d\.?g|d\.?d\.?g|ddg|adg|cpmg|pmg|dps|ssp|spos?|ssrm|general|staff|law|supdt)\b[\s.,\-]*){1,4}(?:$|\(|general|director|secretary|officer|to the|of the|postmaster|post offices|,|tele)/i;
  var ADDR = /^(?:(?:all|a[1l]l|special|nodal|uti|the|shri|smt|sr\.?|ps|pps|psos?|p\.s|office|offices|ministry|secretar(?:y|ies)|chief|director(?:ate|s)?|dy\.?|deputy|addl\.?|joint|comptroller|controller|c\s*&\s*ag|ddg|adg|cgm|gm|nic|dopt|hindi|guard file|spare|national|union|official|registrar|governors?|members?|dept\.?|department|web|websites?|pao|integrated|president'?s?|vice[- ]president'?s?|prime minister'?s?|cabinet|lok sabha|rajya sabha|supreme court|staff side|regional|central|planning|army|uploading|copy)\b)/i;
  var VERB = /\b(?:shall|will|may|is|are|was|were|has|have|had|should|must|can|cannot|be|been|means|includes?|would|could|requested|directed|decided)\b/i;
  // closing paragraphs that every order has, by what they do
  var TOPIC = [[/^(?:these|the|this)\s+(?:above\s+|revised\s+)?(?:orders?|instructions?|provisions?|guidelines|o\.?m\.?|office memorandum|rates?|rules|decisions?|amendments?|policy)\b[^.]{0,60}\b(?:be effective|take effect|come into (?:force|effect)|be applicable|effective)\s+(?:from|with effect|w\.?e\.?f|with immediate|on)/i, 'Date of effect'],
    [/^.{0,90}(?:indian audit (?:and|&) accounts? (?:department|service)|comptroller (?:and|&) auditor general of india)/i, 'Indian Audit and Accounts Department staff'],
    [/^(?:this|it|these orders?|the above)\s+(?:issues?|is issued|has been issued|is being issued|has|have|is)\s+(?:with\s+|in\s+)?(?:the\s+)?(?:concurrence|approval|approved|consultation)/i, 'Approval and concurrence'],
    [/^(?:the\s+)?hindi version/i, 'Hindi version'],
    [/^.{0,70}\b(?:brought|bring|circulated?|disseminated?)\b.{0,60}\b(?:notice of|knowledge of|to|among(?:st)?) (?:all|the)?\s*(?:the )?(?:concerned|officials|offices|subordinate|staff|employees|field)/i, 'Circulation to all concerned'],
    [/^.{0,60}\b(?:receipt of (?:this|the) (?:letter|memo|order|om|circular|communication)|acknowledge (?:the )?receipt)/i, 'Acknowledge receipt'],
    [/^(?:this|these|the present)\b.{0,60}\b(?:supersedes?|in supersession of)\b/i, 'Earlier orders replaced']];
  var NAMES = { ch: 'Chapters', ru: 'Rules', ap: 'Appendices', su: 'On this page', fm: 'Forms', hd: 'Headings', qa: 'Questions', pa: 'Paragraphs', cu: 'Sections' };

  function noisy(t) {
    var w = String(t).split(/[\s\/]+/).filter(function (z) { return /[A-Za-z]/.test(z); }), bad = 0; if (!w.length) return false;
    w.forEach(function (z) { var y = z.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, ''); if (/[a-z][A-Z]{2,}[a-z]?|[A-Za-z]\d+[a-z]+|^\d+[a-z]{1,2}[A-Z]|[a-z][,;:!{}$^~][A-Za-z]/.test(y) || (/^[a-z]{5,}$/i.test(y) && y !== y.toUpperCase() && !/[aeiouy]/i.test(y)) || /[$^~{}|\\]/.test(z)) bad++; });
    return bad / w.length > (w.length < 4 ? 0.3 : 0.16);
  }
  function headish(x) {
    if (x.h != null) return x.h;
    var t = x.t, ok = false;
    if (t && !x.table && t.length <= 150 && /[A-Za-z\u0900-\u097f]{3}/.test(t) && !HEADNO.test(t) && !/^[(\[][^)\]]*[)\]]\.?$/.test(t) && !/(?:[,;&\/]|\band|\bor)$/i.test(t) && !/^\d{1,4}(?!\s*[.)\]])/.test(t) && !/\b\d{3}\s?\d{3}$/.test(t) && !/ [Xx\u00d7=\u00f7+] /.test(t) && (t.match(/\(/g) || []).length <= (t.match(/\)/g) || []).length && !/[\u25ba\u2022\u27a2\u27a4\u25aa\u25cf\u25cb\u2713\uf0b7\uf0d8].*[\u25ba\u2022\u27a2\u27a4\u25aa\u25cf\u25cb\u2713\uf0b7\uf0d8]/.test(t) && !POST.test(t) && !/^[(\[].*\b(?:O\.?\s?M|No|dated|dt|rule|para)\b.*[)\]]$/i.test(t) && !/^O\.?\s?M\.?\s*(?:No|dated)/i.test(t) && !/[$^~{}|\\<>\u2022]|[A-Za-z]\d+[a-z]/.test(t) && !GAZ.test(t) && !/(?:\.{4,}|_{3,}|\u2026{2,})/.test(t)) {
      var h = /^H[1-6]$/.test(x.el.tagName), b = heavy(x) > 0.85, u = lined(x) > 0.85;
      ok = h || ((b || u) && t.length <= 130) || (caps(t) && t.split(' ').length <= 14);
      if (ok && !h && /^[a-z]/.test(t)) ok = false;
      if (ok && x.el.closest('li') && !b && !u) ok = false;
    }
    return (x.h = ok);
  }
  // ---------- names ----------
  var SMALL = /^(a|an|and|as|at|by|for|from|in|into|of|on|or|per|the|to|under|upon|with|vs|via)$/i, KEEPUP = /^(TA|DA|LTC|HRA|CGHS|GDS|GFR|DDO|PAO|PSU|PSUS|OM|MTS|PA|SA|PLI|RPLI|POSB|CBS|SB|RD|TD|MIS|NPS|UPS|OPS|CEA|DOPT|DOP|DOPPW|DOE|MOF|CVC|CAT|EMD|GEM|E|IT|HQ|SPOS|RMS|CPC|MACP|ACP|AEBAS|APAR|ACR|FAQ|FAQS|FR|SR|FRSR|CCS|CCA|CSMA|MA|CSD|GPF|TDS|GST|PAN|UTR|DBT|IPPB|APT|CPMG|HRD|OBC|EWS|AAO|SAO|AO|JA|HO|SO|BO|MO|EMO|COD|GOI|SAG|JAG|AIIMS|NABH|NABL|HCO|HCOS|PWBD|PRAN|UTI|HSG|LSG|LDC|LDCE|JAO|ASP|IP|SOP|TOR|CA|AG|RTI|USD|UPI|IFSC|II|III|IV|VI|VII|VIII|IX|XI|XII|XIII|XIV|XV|I|V|X|A|B|C|D|F|G|H)$/;
  // a heading set in capitals reads easier in ordinary letters
  function calm(t) {
    if (!caps(t)) return t;
    var first = true;
    return t.replace(/[A-Za-z][A-Za-z'\u2019]*/g, function (w, at) {
      var sep = at ? t.charAt(at - 1) : ''; if (/[.&]/.test(sep) && w.length === 1 || t.charAt(at + w.length) === '.' && w.length === 1) { first = false; return w; }
      if (/\d/.test(sep)) { return w.length < 3 && !/^(?:ST|ND|RD|TH)$/.test(w) ? w : w.toLowerCase(); }
      var nxt = t.charAt(at + w.length); if (/^HO[CD]S?$/.test(w)) { first = false; return 'Ho' + w.charAt(2) + (w.charAt(3) ? 's' : ''); }
      if ((KEEPUP.test(w) && !(w === 'A' && !first) || (w.length > 1 && !/[AEIOUY'\u2019]/.test(w)) || (sep === '(' && nxt === ')' && w.length < 5)) && !(/^(?:SR|JR|DR|MR|MRS|MS|ST)$/.test(w) && nxt === '.')) { first = false; return w; }
      if (SMALL.test(w) && !first) return w.toLowerCase();
      first = false; return w.charAt(0) + w.slice(1).toLowerCase();
    });
  }
  function tidy(t) { return one(t).replace(/^[\u25ba\u2022\u27a2\u27a4\u25aa\u25cf\u25cb\u2713\u2219\uf0b7\uf0d8*\s]+/, '').replace(/^\[[^\]]{0,120}\b(?:dated?|no)\b[^\]]{0,80}\]\s*(?=\S)/i, '').replace(/^[\s.:;,\-\u2013\u2014)\]*]+/, '').replace(/[\s.:;,\-\u2013\u2014(\[*]+$/, '').replace(/\s*\((?:see|refer|vide|under|\[)[^)]*\)?$/i, '').trim(); }
  function cut(t, n) { if (t.length <= n) return t; var s = t.slice(0, n + 1), i = s.lastIndexOf(' '); return s.slice(0, i > n * 0.6 ? i : n).replace(/[\s,;:.\-\u2013(]+$/, '') + '\u2026'; }
  var STOCK = [
    /^(?:the )?undersigned (?:is|am|has been) (?:further )?directed (?:to (?:refer to|say|state|inform|convey|forward|enclose|invite (?:a |kind |your )*(?:reference|attention)(?: to)?|request|draw (?:kind |your )*attention(?: to)?)|that)?(?: herewith)?(?: that)?[ ,:]*/i,
    /^(?:sir|madam|sir\s*\/\s*madam|dear sir)[ ,.\/]+(?:madam)?[ ,.]*/i,
    /^i am (?:further )?(?:directed|to) (?:to )?(?:refer to|say|state|inform|convey|forward|enclose|invite (?:a |kind |your )*(?:reference|attention)(?: to)?|request|draw (?:kind |your )*attention(?: to)?)?(?: herewith)?(?: that)?[ ,:]*/i,
    /^(?:kind |a |your )*(?:reference|attention) is (?:also )?(?:invited|drawn) to[ ,:]*/i, /^(?:please|kindly) refer to[ ,:]*/i,
    /^it (?:has|have) (?:also |further |now |since |therefore |accordingly |been )*(?:been )?(?:decided|clarified|observed|noticed|brought to (?:the )?notice[^,]*?|stated|requested|reiterated|directed)(?: (?:that|to|by[^,]{0,60}? (?:that|to)))?[ ,:]*/i,
    /^it is (?:also |further |hereby |therefore |once again |again |requested |accordingly )*(?:decided|clarified|informed|stated|mentioned|reiterated|requested|directed|impressed|emphasi[sz]ed|certified|noticed|observed)?(?: (?:that|to))?[ ,:]*/i,
    /^(?:in this (?:connection|regard|context)|in view of (?:the )?(?:above|this)|in (?:the )?light of (?:the )?above|accordingly|further|furthermore|moreover|therefore|hence|however|also|besides|now|meanwhile|subsequently|as such|thus)[ ,:]+/i,
    /^(?:the )?matter (?:has been|was|is) (?:further |also )*(?:examined|considered|reviewed)(?: in (?:consultation|detail)[^.;]{0,90}?)? and (?:it (?:has been|is|was) (?:decided|clarified|observed)(?: (?:that|to))?)?[ ,:]*/i,
    /^this (?:issues|has the approval|is issued) with the /i, /^(?:that|to say that|to state that)\s+/i];
  // the crux of a paragraph, in a few words
  function crux(t, n) {
    t = one(t); var bare = t.replace(/^(?:[\[(]?\s*\d{1,3}(?:\.\d+)?\s*[.)\]]\s*)+/, ''); for (var y = 0; y < TOPIC.length; y++) if (TOPIC[y][0].test(bare) && (bare.length < 420 || y === 0)) return TOPIC[y][1];
    t = t.replace(/^(?:[\[(]?\s*(?:\d{1,3}|[a-z]|[ivxl]{1,5})\s*[.)\]]\s*)+/i, '');
    for (var k = 0, was; k < 5; k++) { was = t; for (var i = 0; i < STOCK.length; i++) { var r = t.replace(STOCK[i], ''); if (r !== t && r.length > 18) { t = r; break; } } if (t === was) break; }
    t = t.replace(/,\s*(?:therefore|accordingly|however|inter[- ]alia|further|also)\s*,\s*/ig, ' ').replace(/^[\s.,:;\-\u2013]+/, '');
    var hid = t.replace(/\b(?:No|Nos|Rs|Dr|Sh|Smt|Govt|Dept|Deptt|Dte|viz|etc|i\.e|e\.g|vs|Ltd|Pvt|O\.M|F|dt|w\.e\.f|Sec|Art|Para|St|Mr|Ms|Dy|Lt|Jt|Addl|Estt|Sl|S|Admn|Genl|www|[A-Za-z])\.(?!\s*$)/ig, function (q) { return q.slice(0, -1) + '\u0001'; }), m = /[.;?](?=\s|$)|:(?=\s|$)/g, e;
    while ((e = m.exec(hid))) { if (e.index > n) break; if (e.index < 12 || e[0] === ':' && hid.slice(0, e.index).split(' ').length < 3 || e[0] !== '?' && hid.slice(0, e.index).split(' ').length < 4 && e[0] !== ':') continue; t = t.slice(0, e.index + (e[0] === '?' ? 1 : 0)); break; }
    t = cut(t.replace(/[\s,;:\-\u2013]+$/, ''), n);
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  // the words set in bold or underlined at the start of a paragraph are its heading
  function lead(x, from) {
    var s = '', stop = false;
    (function go(n) {
      Array.prototype.forEach.call(n.childNodes, function (c) {
        if (stop) return;
        if (c.nodeType === 3) { if (!one(c.nodeValue)) { s += ' '; return; } var p = c.parentElement, on = false; while (p && p !== x.el.parentElement) { if (/^(B|STRONG|U)$/.test(p.tagName) || /^(bold|[6-9]00)/.test(css(p, 'fontWeight'))) { on = true; break; } if (p === x.el) break; p = p.parentElement; } if (on || one(s + c.nodeValue).length <= from) s += c.nodeValue; else stop = true; return; }
        if (c.nodeType === 1 && !(c.matches && c.matches(SKIP))) go(c);
      });
    })(x.el);
    s = one(s); return s.length > from + 3 && s.length < x.t.length + 1 ? tidy(s.slice(from)) : '';
  }

  // ---------- the list ----------
  function find(root) {
    var L = leaves(root, []), n = L.length, out = [], i, x, m;
    L.forEach(function (z, k) { z.i = k; });
    // text repeated at the head or foot of every page is no heading
    var seen = {}; L.forEach(function (z) { if (z.t && z.t.length < 90) seen[z.t] = (seen[z.t] || 0) + 1; });
    var total = L.reduce(function (a, z) { return a + (z.t ? z.t.split(' ').length : z.table ? 12 : 0); }, 0);
    var body = -1; for (i = 0; i < n; i++) if (/^(sub(?:ject)?\s*[:.\-]|\u0935\u093f\u0937\u092f)/i.test(L[i].t)) { body = i; break; }
    if (body < 0) for (i = 0; i < n; i++) if (L[i].t.split(' ').length > 25 || /^H[1-6]$/.test(L[i].el.tagName) && i > 2) { body = i - 1; break; }
    var forms = []; try { if (W.RLForms) forms = W.RLForms.find(root); } catch (e) {}
    var F = new Map(); forms.forEach(function (f) { F.set(f.L[f.a].el, f); });
    // a title may run on over the next lines
    function run(k, t, max) {
      var used = k;
      for (var j = k + 1; j < Math.min(n, k + 5) && t.length < max; j++) {
        var y = L[j]; if (!y.t || y.table || F.has(y.el)) break;
        if (/^[(\[]\s*(?:see|refer|vide|under|rule|para|referred)/i.test(y.t) && y.t.length < 90 && !t) { continue; }
        var low = /^[a-z]/.test(y.t) && heavy(y) > 0.85 && y.t.length < 80;
        if (!(headish(y) || low) || RULE.test(y.t) || MAJOR.test(y.t) && L[k].t !== y.t || PARA.test(y.t) || /^\(?\d{1,2}(?:\.\d{1,2})*[.)]?\s/.test(y.t) || GAZ.test(y.t) || /^[A-Z][.)]\s/.test(y.t) || /^[IVX]+[.)]\s/.test(y.t)) break;
        if (t && !low && /[.:]$/.test(L[used].t)) break;
        var open = /(?:[-\u2013]|\b(?:of|and|the|for|to|in|on|by|with|or|from|under))$/i.test(t);
        if (t && !low && !open && !(caps(y.t) === caps(t.replace(/^\S+\s/, '')) && centred(y.el) === centred(L[k].el))) break;
        t = one(/[a-z]-$/.test(t) ? t + y.t.charAt(0).toLowerCase() + y.t.slice(1) : t + ' ' + y.t); used = j;
      }
      return { t: t, to: used };
    }
    var nx, tail = false, expect = 0, lastRule = '', add = function (k, label, text, z, extra) { var it = { k: k, label: label, text: text, el: z.el, i: z.i }; if (extra) for (var q in extra) it[q] = extra[q]; out.push(it); return it; };
    var ruleCount = L.filter(function (z) { return z.t && RULE.test(z.t) && /^ru/i.test(z.t); }).length, inForm = -1;
    var dots = L.filter(function (z) { return z.t && /^\d{1,2}\s*\./.test(z.t); }).length >= 3;
    for (i = 0; i < n; i++) {
      x = L[i]; if (!x.t || x.table) continue;
      var t = x.t, f = F.get(x.el);
      if (f) {
        var ft = f.title, fm = /^((?:form|annexure|appendix|proforma|schedule|certificate|statement|gfr)\b[\s.:\-\u2013]*(?:(?:no\.?\s*)?(?:[A-Z]{2,4}\s*)?[-\s]?(?:\d{1,3}|[IVXL]{1,5}\b|[A-Z]\b)(?:\s*[-\u2013\/]\s*[A-Z0-9]{1,2}\b|[A-Z]\b)?)?)[\s.:\-\u2013\u2014]*(.*)$/i.exec(ft);
        var hasNo = fm && /\d|[IVXL]{1,5}$|\b[A-Z]$/.test(fm[1]), fl = hasNo ? tidy(fm[1]).replace(/^[A-Z]{4,}/, function (w) { return w.charAt(0) + w.slice(1).toLowerCase(); }) : '', fx = tidy(hasNo ? fm[2] || '' : ft);
        var fo = /^(?:to|of)\s+(appendix|annexure|schedule)[\s\-\u2013]*(\d{1,2}|[IVXL]{1,5}|[A-Z])\b[\s.:\-\u2013]*/i.exec(fx); if (fl && fo) { fx = fx.slice(fo[0].length); }
        fl = fl.replace(/^([A-Za-z]+)[\s.\-\u2013]+/, '$1 ').replace(/^(\D+?)[\s\-\u2013]+(\d)/, '$1 $2').replace(/(\d)\s*[-\u2013]\s*([A-Za-z])$/, function (w, a, b) { return a + '-' + b.toUpperCase(); }) + (fl && fo ? ' to ' + fo[1].charAt(0).toUpperCase() + fo[1].slice(1).toLowerCase() + ' ' + fo[2] : '');
        if (fl && !fx) for (var fz = i + 1; fz < Math.min(n, i + 6) && !fx; fz++) { var fy = L[fz]; if (fy.t && !fy.table && !/^[(\[]/.test(fy.t) && !HEADNO.test(fy.t) && !/^(?:annex|append|form|grant)/i.test(fy.t)) { var fw = tidy(fy.t.replace(/[._\u2026]{2,}/g, ' ')); if (fw.length > 11) fx = crux(fw, 72); } }
        add('fm', fl, calm(cut(fx, 110)), x);
        inForm = f.b - 1; tail = false; expect = 0; continue;
      }
      m = MAJOR.exec(t);
      if (m && (t.length <= 150) && (headish(x) || t.length <= m[0].length + 3 || centred(x.el)) && !GAZ.test(t) && !(/^(chapter|module|section|part|unit|ch|volume|schedule)$/i.test(m[1]) && !m[2]) && !(/^[A-Z]$/.test(m[2] || '') && /^(ch)$/i.test(m[1]) || /^part$/i.test(m[1]) && /^[a-z]$/.test(m[2] || '')) && !/[.]{4,}/.test(t) && seen[t] < 4) {
        var word = m[1].toLowerCase(), num = one(m[2] || '').replace(/^no\.?\s*/i, ''), rest = tidy(t.slice(m[0].length)), r1 = run(i, one(t.slice(m[0].length)).replace(/^[\s.:;,\-\u2013\u2014)\]*\u201d"]+/, ''), 110), of = /^(to|of)\s+(appendix|annexure|chapter|schedule|part)[\s\-\u2013]*([0-9]{1,2}|[IVXL]{1,5}|[A-Z])\b[\s.:\-\u2013]*/i.exec(r1.t); if (of) r1.t = r1.t.slice(of[0].length);
        var kind = /^(app|ann|anx|encl|sched|\u0905\u0928\u0941|\u092a\u0930\u093f)/.test(word) ? 'ap' : 'ch';
        var nm = /^ch/.test(word) ? 'Chapter' : /^(annex|anx)/.test(word) ? 'Annexure' : m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase();
        if (/[a-z]/.test(num) && num.length < 4 && kind === 'ch') num = num.toUpperCase();
        var tx = tidy(r1.t.replace(/^[(\[][^)\]]*[)\]]\s*/, '')).replace(/(\S{4,})\s+(?:I|A|1|1\.1|\d\.1)\.?\s+[A-Z].*$/, function (w, a) { return / (?:I|A|1)\. | \d\.1\.? /.test(w) ? a : w; }); if (!/[A-Za-z\u0900-\u097f]{3}/.test(tx) || /^[(\[][^)\]]*[)\]]$/.test(tx)) tx = '';
        if (!tx) { nx = L[r1.to + 1]; if (nx && nx.t && /^[(\[]/.test(nx.t)) nx = L[r1.to + 2]; if (nx && nx.t && !nx.table && !TAIL.test(nx.t) && !HEADNO.test(nx.t)) tx = crux(nx.t, 70); if (/^[(\[][^)\]]*[)\]]?$/.test(tx)) tx = ''; }
        if (i <= inForm && kind === 'ch') continue;
        inForm = -1; add(kind, one(nm + ' ' + num.replace(/\s*-\s*/g, '-') + (of ? ' ' + of[1].toLowerCase() + ' ' + of[2].charAt(0).toUpperCase() + of[2].slice(1).toLowerCase() + ' ' + of[3] : '')), calm(cut(tx, 90)), x, { hard: 1 }); i = Math.max(i, r1.to); tail = false; expect = 0; lastRule = ''; continue;
      }
      if (i <= inForm) continue;
      if (TAIL.test(t) || TAIL.test(t.replace(/^[\u0900-\u097F\s.,:;\-]+\/\s*/, ''))) { if (i > body) { tail = true; } continue; }
      m = RULE.exec(t);
      if (m && !/^\s*[a-z]/.test(t.slice(m[0].length)) && (/^ru/i.test(m[1]) ? true : (heavy(x) > 0.05 || headish(x))) && !/^\s*(?:of|and|to|or|above|below|ibid|read)\b/.test(t.slice(m[0].length))) {
        var isRule = /^ru/i.test(m[1]), id = m[2].replace(/\s/g, ''), sub = (m[3] || '').replace(/\s/g, ''), rr = t.slice(m[0].length), full = heavy(x) > 0.85;
        var base = isRule ? 'Rule' : /^s/i.test(m[1]) && /r/i.test(m[1]) ? 'SR' : /^f/i.test(m[1]) ? 'FR' : /^para/i.test(m[1]) ? 'Para' : m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase().replace(/\.$/, '');
        var key = base + id, same = key === lastRule;
        if (!same || (full && tidy(rr).length > 3)) {
          var tt = tidy(rr), to = i;
          if (full && tt) { var r2 = run(i, one(rr).replace(/^[\s.:;,\-\u2013\u2014)]+/, ''), 120); tt = tidy(r2.t).replace(/\.\s+(?:The|A|An|In|If|It|All|Where|When)$/, ''); to = r2.to; }
          else if (tt) { var ld = lead(x, m[0].length); if (ld && ld.length <= 110 && !/^\(?\w{1,4}\)?$/.test(ld)) tt = ld; else { var c1 = /^[A-Z][^.:;]{2,85}?(?=\s*[:.]\s*[-\u2013\u2014]?\s*(?:[A-Z(]|$))/.exec(tt); tt = c1 && c1[0].split(' ').length <= 12 ? c1[0] : crux(tt, 72); } }
          if (!tt) { nx = L[i + 1]; if (nx && nx.t && !nx.table && !RULE.test(nx.t)) tt = crux(nx.t, 72); }
          add('ru', base + ' ' + id + (same || full && sub && /^\(1\)$/.test(sub) === false && sub ? ' ' + sub : ''), calm(cut(tt, 100)), x); if (to > i) i = to;
        }
        lastRule = key; tail = false; expect = 0; continue;
      }
      if (i <= body && body >= 0 && !/^H[1-6]$/.test(x.el.tagName)) continue;
      if (tail) continue;
      m = ASK.exec(t); if (m && t.length > 14 && (/\?/.test(t) || m[1])) { var qt = t.slice(m[0].length).replace(/^\(?\s*marks?\b[^)]{0,14}\)?\s*/i, ''); if (qt.length < 14) for (var qz = i + 1; qz < Math.min(n, i + 4); qz++) if (L[qz].t.length > 14 && !L[qz].table) { qt = L[qz].t; break; } add('qa', 'Q' + (m[1] ? ' ' + m[1] : ''), crux(qt, 95), x); continue; }
      m = PARA.exec(t);
      if (m && !/^\s*\d+\s*[.)]\s*\S+\//.test(t) && !x.el.closest('td,th')) {
        if (dots && !/^\d{1,2}\s*\./.test(t) && !(headish(x) && !/^[(\[]/.test(t))) continue;
        if (ADDR.test(t.slice(m[0].length)) && !VERB.test(t.slice(0, 140))) { expect = +m[1] + 1; continue; }
        var no = +m[1], h1 = headish(x) || heavy(x) > 0.85, rest2 = t.slice(m[0].length);
        var fits = no === expect || no === 1 || (no === 2 && expect <= 2);
        if (fits && (h1 || t.length >= 60 || /\?$/.test(t)) && ruleCount < 8) {
          expect = no + 1;
          if (!h1 && !VERB.test(t) && !/\?/.test(t) && !lead(x, m[0].length)) continue;
          var ask = /^(?!observation|note)[^.]{8,240}\?/i.exec(rest2), l2 = h1 ? '' : lead(x, m[0].length), rn = h1 ? run(i, tidy(rest2), 120) : { t: '', to: i };
          add(ask ? 'qa' : 'pa', String(no), ask ? crux(ask[0], 95) : h1 ? calm(cut(tidy(rn.t), 90)) : l2 && l2.length > 3 && l2.length <= 80 ? calm(l2) : crux(rest2, 72), x, { big: h1 }); i = Math.max(i, rn.to); continue;
        }
        if (fits) expect = no + 1;
        if (!h1) continue;
      }
      if (headish(x) && seen[t] < 3 && tidy(t).length > 3 && !/^\d+$/.test(t)) {
        // not a name and designation under a signature, nor a sentence set in bold
        if (t.split(' ').length > 18 && !/^H/.test(x.el.tagName)) continue;
        var r3 = run(i, tidy(t), 120), hl = /^(\d{1,2}(?:\.\d{1,2}){1,3}|\(?(?:[A-Za-z]|[IVXivx]{1,5}|\d{1,3})(?=[.)]))[.)]*\s*(?=[^\s.)])/.exec(r3.t), txt = tidy(hl ? r3.t.slice(hl[0].length) : r3.t);
        nx = L[r3.to + 1]; if (!nx) { i = r3.to; continue; }
        if (!/^H/.test(x.el.tagName)) { var wc = txt.split(' ').length; if (IDLE.test(txt) || (wc < 3 && seen[t] > 1) || (wc === 1 && (txt.length < 5 || !(nx.table || nx.t.length > 40)))) { i = r3.to; continue; } }
        if (nx.t && (POST.test(nx.t) || /^(?:tel|ph|phone|mob|e-?mail|sd\/)\b/i.test(nx.t) || /^\((?:dr|shri|smt|sh|ms|mr)\b/i.test(nx.t)) && txt.split(' ').length < 6 && !/^H/.test(x.el.tagName)) { i = r3.to; continue; }
        if (!txt || /^[A-Z][a-z]+ ?[-\u2013]? ?\d+$/.test(txt)) { i = r3.to; continue; }
        add('hd', hl ? hl[1] + (hl[1].charAt(0) === '(' ? ')' : '') : '', calm(cut(txt, 90)), x); i = r3.to; if (/^H/.test(x.el.tagName)) expect = 0;
      }
    }
    out = out.filter(function (o, k) { var b = out[k - 1]; return !(b && o.k === 'hd' && o.text && (norm(b.text).indexOf(norm(o.text)) === 0 || norm(b.label + b.text) === norm(o.text))); });
    // a printed contents page repeats the headings: keep the place where the text is
    var last = {}; out.forEach(function (o, k) { var key = o.k === 'fm' || !o.label ? norm(o.label + o.text) : norm(o.label); if (o.k === 'qa' || o.k === 'pa' && !o.big) return; if (o.k === 'pa') key = norm(o.text.replace(/\s*\d+$/, '')); (last[o.k + key] = last[o.k + key] || []).push(k); });
    var drop = {}; Object.keys(last).forEach(function (key) { var a = last[key]; if (a.length < 2) return; a.forEach(function (k, q) { var room = (out[k + 1] ? out[k + 1].i : n) - out[k].i; if (q < a.length - 1 && room <= 2) drop[k] = 1; }); });
    var first = out.findIndex(function (o) { return o.k === 'ch' || o.k === 'ap'; }); if (first > 0) out.forEach(function (o, k) { if (k < first && o.k === 'hd' && out[k + 1].i - o.i <= 2) drop[k] = 1; });
    out = out.filter(function (o, k) { return !drop[k]; });
    // headings that follow one another without any text (a title page) are not places to go
    if (out.filter(function (o) { return o.k === 'pa'; }).length < 2 && !out.some(function (o) { return o.k !== 'pa' && o.k !== 'hd'; })) out = out.filter(function (o) { return o.k !== 'pa' || o.big; });
    // a post with no marked parts at all: its paragraphs, by their crux
    if (out.length < 3 && total >= 600) {
      var ps = L.filter(function (z) { return z.i > body && z.t.split(' ').length > 24 && !z.table && !/^(?:[a-z\u0900-\u097f]|\d+\s*\(|[^A-Za-z\d"\u201c'\u2018(\[]*[a-z])/.test(z.t) && VERB.test(z.t); }), stop = L.findIndex(function (z) { return z.i > body + 1 && TAIL.test(z.t); });
      if (stop > 0) ps = ps.filter(function (z) { return z.i < stop; });
      if (ps.length >= 4 && ps.length <= 40) { var have = out.slice(); out = ps.map(function (z) { return { k: 'pa', label: '', text: crux(z.t, 72), el: z.el, i: z.i }; }).concat(have.filter(function (o) { return !ps.some(function (z) { return z.el === o.el; }); })).sort(function (a, b) { return a.i - b.i; }); }
    }
    out = out.filter(function (o) { return (o.text || /\d|[IVX]/.test(o.label)) && !((o.k === 'hd' || o.k === 'pa') && noisy(o.text)); });
    // the opening paragraph usually carries no number: it is the crux of the order
    var p1 = out.findIndex(function (o) { return o.k === 'pa'; });
    if (p1 >= 0 && out[p1].label === '2') for (i = Math.max(body + 1, p1 ? out[p1 - 1].i + 1 : 0); i < out[p1].i; i++) { x = L[i]; if (x.t && !x.table && x.t.split(' ').length > 14 && VERB.test(x.t) && !/^(?:\(|to\b|copy\b|sub)/i.test(x.t)) { out.splice(p1, 0, { k: 'pa', label: '1', text: crux(x.t, 72), el: x.el, i: i }); break; } }
    var firm = out.filter(function (o) { return o.k !== 'pa'; }).length;
    if (total < (firm ? 260 : 450) || out.length < 3 && !(out.length === 2 && total > 500)) out = [];
    out.total = total; return out;
  }

  // chapters and appendices hold the rules and headings that follow them
  function tree(list) {
    var top = [], cur = null, hard = list.some(function (o) { return o.k === 'ch' || o.k === 'ap'; });
    list.forEach(function (o) {
      o.kids = []; o.up = null;
      if (o.k === 'ch' || o.k === 'ap') { cur = o; top.push(o); return; }
      if (o.k === 'su') { top.push(o); cur = null; return; }
      if (o.k === 'fm') { top.push(o); if (cur && cur.k === 'ch') cur = null; return; }
      if (hard && cur && cur.kids) { o.up = cur; cur.kids.push(o); return; }
      top.push(o);
    });
    // long lists of numbered paragraphs under headings fold in the same way
    if (!hard && top.length > 14) {
      var hs = top.filter(function (o) { return o.k === 'hd' || o.big; }), t2 = [], c2 = null;
      if (hs.length >= 3 && hs.length < top.length * 0.7) { top.forEach(function (o) { if (o.k === 'hd' || o.big || o.k === 'fm') { c2 = o.k === 'fm' ? null : o; t2.push(o); } else if (o.k === 'su') { c2 = null; t2.push(o); } else if (c2) { o.up = c2; c2.kids.push(o); } else t2.push(o); }); top = t2; }
    }
    return top;
  }

  // ---------- a list made by hand ----------
  var PLAIN = /^(?:[a-z]{0,1}\s?)?[(\[]?(?:\d{1,3}|[ivxl]{1,6}|[a-z])[)\].]?$/i;
  // a list of bare numbers ("2", "3", "ii") says less than the list made here
  function named(c) { c = (c || []).filter(function (r) { return r && (r.label || r.match); }); return c.length > 1 && c.filter(function (r) { return PLAIN.test(one(r.label)); }).length <= c.length * 0.4; }
  function byHand(root) {
    var c = null; try { c = W.RLMarksFor ? W.RLMarksFor(root) : null; } catch (e) {}
    if (c && c.length && c[0] && c[0].none) return 'none';
    if (c && c.length) {
      if (!named(c)) return null; c = c.filter(function (r) { return r && (r.label || r.match); });
      var L = leaves(root, []).filter(function (x) { return x.t; }), T = L.map(function (x) { return norm(x.t); }), got = [], from = 0;
      // a line inside a table can be named too
      root.querySelectorAll('td,th').forEach(function (d) { if (!d.querySelector(BLOCK)) { var w = norm(d.textContent); if (w) { L.push({ el: d, t: one(d.textContent) }); T.push(w); } } });
      c.forEach(function (r) {
        var q = norm(r.match || r.label).slice(0, 60), k = -1; if (!q) return;
        k = T.findIndex(function (t, j) { return j >= from && t.indexOf(q) === 0; });
        if (k < 0) k = T.findIndex(function (t) { return t.indexOf(q) === 0; }); if (k < 0) k = T.findIndex(function (t) { return t.indexOf(q) >= 0; });
        if (k < 0 && q.length > 24) k = T.findIndex(function (t) { return t.indexOf(q.slice(0, 24)) === 0; });
        if (k >= 0) { got.push({ k: 'cu', label: '', text: one(r.label) || cut(L[k].t, 40), el: L[k].el }); from = k + 1; }
      });
      return got.length >= 2 ? got : null;
    }
    // on the blog the list travels inside the post
    var bar = root.querySelector('[data-rl-jump]'); if (!bar) return null; if (bar.getAttribute('data-rl-jump') === 'none') return 'none';
    var a = Array.prototype.map.call(bar.querySelectorAll('a[href^="#"]'), function (n) { var el = D.getElementById(decodeURIComponent(n.getAttribute('href').slice(1))); return el && !bar.contains(el) ? { k: 'cu', label: '', text: one(n.textContent), el: el } : null; }).filter(Boolean);
    if (a.length < 2) return null;
    if (bar.getAttribute('data-rl-jump') !== 'c' && a.filter(function (o) { return PLAIN.test(o.text) || norm(o.el.textContent).indexOf(norm(o.text.replace(/\u2026$/, ''))) === 0; }).length > a.length * 0.6) return null;
    return a.filter(function (o) { return PLAIN.test(o.text); }).length > a.length * 0.4 ? null : a;
  }

  function around(root) {
    var a = [], put = function (el, t) { t = one(t); if (t && t.length < 60 && el.getClientRects().length && !el.contains(root) && !root.contains(el)) a.push({ k: 'su', label: '', text: t, el: el }); };
    D.querySelectorAll('[data-rl-jumpto]').forEach(function (e) { put(e, e.getAttribute('data-rl-jumpto')); });
    var sec = root.closest('.rsec'), b = root.closest('.post-body');
    if (sec && sec.parentElement) Array.prototype.forEach.call(sec.parentElement.querySelectorAll('.rsec'), function (e) { var h = e.querySelector('.rsec-h'); if (h && e !== sec) put(e, h.firstChild && h.firstChild.nodeType === 3 ? h.firstChild.nodeValue : h.textContent); });
    if (b && !root.matches('.post-body')) b.querySelectorAll('[data-rl-sec]').forEach(function (e) { if (!/^(summary|amendnote|history|related)$/.test(e.getAttribute('data-rl-sec')) || (e.closest('.rl-side') && e.getBoundingClientRect().top < root.getBoundingClientRect().bottom - 5)) return; var h = e.firstElementChild; if (h) { h = h.cloneNode(true); h.querySelectorAll('button,.rlfold,svg').forEach(function (z) { z.remove(); }); put(e, h.textContent.replace(/[\u25b4-\u25bf]|\d[\d,]*\s*words?\s*$/g, ' ')); } });
    if (b) { var cm = D.getElementById('comments'); if (cm) put(cm, 'Discussion'); }
    return a;
  }

  // ---------- the bar ----------
  var CSS = ':host{all:initial;display:block;--c:var(--card,var(--surface-card,#fff));--i:var(--ink,var(--text-primary,var(--ink-900,#1d1a16)));--s:var(--ink-soft,var(--text-secondary,var(--ink-600,#5f574d)));--l:var(--rule,var(--border-default,var(--ink-200,#ddd6cc)));--a:var(--accent-fill,var(--color-primary,var(--red-600,#B30000)));--g:var(--rj-g,var(--a));--o:var(--accent-ink,#fff);font-family:var(--font-body,var(--font-sans,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif))}' +
    '*{box-sizing:border-box;font-family:inherit}button{all:unset;box-sizing:border-box;cursor:pointer;-webkit-tap-highlight-color:transparent}button:focus-visible,input:focus-visible{outline:3px solid #FFCB05;outline-offset:1px}' +
    '.bar{display:flex;align-items:center;gap:8px;padding:6px;background:var(--c);border:1px solid var(--l);border-radius:14px;box-shadow:0 4px 14px -8px rgba(20,12,6,.45)}' +
    '.open{flex:none;display:inline-flex;align-items:center;gap:6px;min-height:38px;padding:0 13px;border-radius:10px;background:var(--g);color:var(--o);font-size:13px;font-weight:700;white-space:nowrap}.open svg:last-child{transition:transform .16s}.on .open svg:last-child{transform:rotate(180deg)}' +
    '.strip{flex:1 1 auto;min-width:0;display:flex;gap:6px;overflow-x:auto;overscroll-behavior-x:contain;scrollbar-width:none;-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 26px),transparent);mask-image:linear-gradient(90deg,#000 calc(100% - 26px),transparent);padding-right:24px}.strip::-webkit-scrollbar{display:none}' +
    '.chip{flex:none;max-width:230px;min-height:38px;display:inline-flex;align-items:center;gap:5px;padding:0 12px;border:1px solid var(--l);border-radius:10px;font-size:13px;color:var(--i);white-space:nowrap;overflow:hidden}.chip b{font-weight:700;flex:none}.chip span{overflow:hidden;text-overflow:ellipsis}.chip.cur{border-color:var(--a);box-shadow:inset 0 0 0 1px var(--a);font-weight:700}' +
    '.panel{display:none;position:absolute;left:0;right:0;top:calc(100% + 6px);z-index:2;flex-direction:column;max-height:min(68vh,560px);background:var(--c);color:var(--i);border:1px solid var(--l);border-radius:14px;box-shadow:0 18px 44px -14px rgba(20,12,6,.55);overflow:hidden}.on .panel{display:flex}' +
    '.top{flex:none;display:flex;gap:8px;align-items:center;padding:10px 10px 8px}.top input{all:unset;box-sizing:border-box;flex:1 1 auto;min-width:0;height:40px;padding:0 13px;border:1px solid var(--l);border-radius:10px;font-size:15px;color:var(--i);background:transparent;cursor:text}.top input::placeholder{color:var(--s)}.top .n{flex:1 1 auto;font-size:14px;font-weight:700;padding-left:4px}.x{flex:none;min-height:40px;padding:0 12px;display:inline-flex;align-items:center;font-size:13px;font-weight:700;color:var(--i);border:1px solid var(--l);border-radius:10px}' +
    '.tabs{flex:none;display:flex;gap:6px;overflow-x:auto;padding:0 10px 9px;border-bottom:1px solid var(--l);scrollbar-width:none}.tabs::-webkit-scrollbar{display:none}.tab{flex:none;min-height:34px;padding:0 11px;display:inline-flex;align-items:center;gap:5px;border:1px solid var(--l);border-radius:999px;font-size:12.5px;font-weight:600;color:var(--i)}.tab i{font-style:normal;color:var(--s);font-weight:500}.tab[aria-pressed=true]{background:var(--g);color:var(--o);border-color:transparent}.tab[aria-pressed=true] i{color:inherit;opacity:.85}' +
    '.list{flex:1 1 auto;overflow-y:auto;scrollbar-width:thin;scrollbar-color:var(--s) transparent;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:6px}.cap{padding:12px 10px 5px;font-size:11.5px;font-weight:700;letter-spacing:.04em;color:var(--s)}' +
    '.row{display:flex;align-items:stretch;border-radius:9px}.go{flex:1 1 auto;min-width:0;display:flex;gap:9px;align-items:baseline;min-height:42px;padding:10px;font-size:14.5px;line-height:1.38;color:var(--i);border-radius:9px;overflow-wrap:break-word}.go b{flex:none;font-weight:700;max-width:42%}.go span{flex:1 1 0;min-width:0}.go small{display:block;font-size:12px;color:var(--s);margin-top:1px}' +
    '.go:hover,.more:hover{background:color-mix(in srgb,var(--a) 9%,transparent)}.row.cur>.go{background:color-mix(in srgb,var(--a) 13%,transparent);box-shadow:inset 3px 0 0 var(--a)}.kid .go{min-height:38px;padding:8px 10px 8px 24px;font-size:13.5px}.kid.hd .go{font-weight:700}' +
    '.more{flex:none;display:inline-flex;align-items:center;gap:4px;padding:0 11px;font-size:12px;font-weight:600;color:var(--s);border-radius:9px}.more svg{transition:transform .16s}.more[aria-expanded=true] svg{transform:rotate(180deg)}.none{padding:18px 12px;font-size:14px;color:var(--s)}' +
    '@media (max-width:520px){.go{flex-wrap:wrap;gap:0 9px}.go span{flex:1 1 170px}.go b{max-width:100%}.more{padding:0 8px}}@media (min-width:760px){.chip{max-width:280px}.panel{right:auto;width:min(620px,100%)}}@media (prefers-reduced-motion:reduce){*{transition:none!important}}@media print{:host{display:none!important}}';
  var DOWN = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  var LIST = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h11M4 18h7"/></svg>';
  var mk = function (tag, cls, txt) { var e = D.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (tag === 'button') e.type = 'button'; return e; };

  function scroller(el) { for (var p = el.parentElement; p && p !== D.body && p !== D.documentElement; p = p.parentElement) { var o = getComputedStyle(p).overflowY; if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight + 4) return p; } return null; }
  function under(host) { var x = host.closest('[data-rl-jumpbar]') || host; return (parseFloat(getComputedStyle(x).top) || 0) + (x.getBoundingClientRect().height || 50) + 10; }
  // a form begins at its Print and Save PDF buttons
  function spotOf(o) { var q = o.k === 'fm' && o.el.previousElementSibling; return q && q.matches('[data-rl-formbar]') ? q : o.el; }
  function move(host, el, glow) {
    var sc = scroller(host), off = under(host), at = function () { return el.getBoundingClientRect().top - (sc ? sc.getBoundingClientRect().top : 0) - off; };
    var by = at(), far = Math.abs(by) > innerHeight * 4, calmly = W.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches;
    (sc || W).scrollBy({ top: by, behavior: far || calmly ? 'auto' : 'smooth' });
    // the page above may still be opening: keep the place until it has, or until the reader moves
    var user = false, stop = function () { user = true; }, mine = move.turn = (move.turn || 0) + 1; ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(function (v) { W.addEventListener(v, stop, { once: true, passive: true }); });
    var pos = function () { return sc ? sc.scrollTop : W.scrollY; }, last = null;
    [700, 1500, 2500, 4000, 6000].forEach(function (ms) { setTimeout(function () {
      if (user || mine !== move.turn || !el.isConnected) return;
      if (Math.abs(at()) > 6) { if (last !== null && Math.abs(pos() - last) > 4) { user = true; return; } (sc || W).scrollBy({ top: at(), behavior: 'auto' }); }
      last = pos();
    }, ms); });
    try { setTimeout(function () { (glow || el).animate([{ backgroundColor: 'rgba(255,203,5,.55)' }, { backgroundColor: 'rgba(255,203,5,0)' }], { duration: 1600, easing: 'ease-out' }); }, far ? 60 : 420); } catch (e) {}
  }

  function draw(host, root, list) {
    var sh = host.shadowRoot || host.attachShadow({ mode: 'open' }), top = tree(list), st = { tab: '', q: '', open: {} };
    host.style.setProperty('--rj-g', getComputedStyle(root).getPropertyValue('--accent-fill').trim() ? 'var(--accent-fill)' : 'var(--rl-grad,var(--a))');
    sh.innerHTML = '<style>' + CSS + '</style><div class="w"></div>';
    var w = sh.lastChild, bar = mk('div', 'bar'), op = mk('button', 'open'), strip = mk('div', 'strip'), panel = mk('div', 'panel'); w.appendChild(bar); w.appendChild(panel); bar.appendChild(op); bar.appendChild(strip);
    op.innerHTML = LIST + '<span>Jump to</span>' + DOWN; op.setAttribute('aria-expanded', 'false'); panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Jump to a section');
    var kinds = {}; list.forEach(function (o) { kinds[o.k] = (kinds[o.k] || 0) + 1; });
    var order = ['ch', 'ru', 'ap', 'fm', 'hd', 'qa', 'pa', 'cu'].filter(function (k) { return kinds[k]; });
    var go = function (o) { shut(); if (host.__before) host.__before(o.el); move(host, spotOf(o), o.el); };
    var name = function (e, o, small) { if (o.label) e.appendChild(mk('b', '', o.label)); if (o.text || small) { var s = mk('span', '', o.text); if (small) s.appendChild(mk('small', '', small)); e.appendChild(s); } };
    top.forEach(function (o) { var c = mk('button', 'chip'); name(c, o); c.title = one(o.label + ' ' + o.text); c.onclick = function () { go(o); }; o.chip = c; strip.appendChild(c); });
    var tp = mk('div', 'top'), inp = null, tabs = null, ls = mk('div', 'list');
    var real = list.filter(function (o) { return o.k !== 'su'; }).length;
    if (real > 12) { inp = mk('input'); inp.type = 'search'; inp.placeholder = kinds.ru ? 'Find a rule no. or word' : 'Find a section'; inp.setAttribute('aria-label', inp.placeholder); inp.oninput = function () { st.q = inp.value; fill(); }; tp.appendChild(inp); } else tp.appendChild(mk('div', 'n', real + ' sections'));
    var x = mk('button', 'x', 'Close'); x.onclick = function () { shut(); op.focus(); }; tp.appendChild(x); panel.appendChild(tp);
    if (order.length > 1 && real > 12) { tabs = mk('div', 'tabs'); [''].concat(order).forEach(function (k) { var b = mk('button', 'tab', k ? NAMES[k] : 'All'); b.appendChild(mk('i', '', String(k ? kinds[k] : real))); b.setAttribute('aria-pressed', String(k === st.tab)); b.onclick = function () { st.tab = k; Array.prototype.forEach.call(tabs.children, function (n) { n.setAttribute('aria-pressed', String(n === b)); }); ls.scrollTop = 0; fill(); }; tabs.appendChild(b); }); panel.appendChild(tabs); }
    panel.appendChild(ls);
    function row(o, kid, small) { var r = mk('div', 'row' + (kid ? ' kid ' + o.k : '') + (o === host.__cur ? ' cur' : '')), b = mk('button', 'go'); name(b, o, small); b.onclick = function () { go(o); }; r.appendChild(b); return r; }
    function fill() {
      ls.textContent = ''; var q = norm(st.q), f = D.createDocumentFragment();
      if (q || st.tab) {
        var hit = list.filter(function (o) { return (!st.tab || o.k === st.tab) && (!q || norm(o.label + o.text).indexOf(q) >= 0); });
        if (q) { var ex = function (o) { return norm(o.label) === q || norm(o.label).replace(/^\D+/, '') === q ? 0 : norm(o.label).indexOf(q) >= 0 ? 1 : 2; }; hit = hit.map(function (o, i) { return [ex(o), i, o]; }).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).map(function (a) { return a[2]; }); }
        if (!hit.length) f.appendChild(mk('div', 'none', 'Nothing here matches \u201c' + st.q + '\u201d. Try fewer letters or another tab.'));
        hit.forEach(function (o) { f.appendChild(row(o, false, o.up ? one(o.up.label + ' ' + cut(o.up.text, 44)) : '')); });
      } else {
        var groups = []; top.forEach(function (o) { var k = o.k, g = groups.filter(function (z) { return z.k === k; })[0]; if (!g) groups.push(g = { k: k, a: [] }); g.a.push(o); });
        if (!(kinds.ch || kinds.ap || kinds.fm)) { var su = groups.filter(function (g) { return g.k === 'su'; })[0]; groups = [{ k: 'x', a: top.filter(function (o) { return o.k !== 'su'; }) }]; if (su) groups.unshift(su); }
        groups.forEach(function (g) {
          if (groups.length > 1) f.appendChild(mk('div', 'cap', NAMES[g.k] || 'In the post'));
          g.a.forEach(function (o) {
            var r = row(o); f.appendChild(r); if (!o.kids.length) return;
            var m = mk('button', 'more'), box = mk('div'), on = !!st.open[list.indexOf(o)] || top.filter(function (z) { return z.kids.length; }).length === 1; m.innerHTML = '<span></span>' + DOWN; m.firstChild.textContent = o.kids.length; m.setAttribute('aria-label', 'Show the ' + o.kids.length + ' parts of ' + one(o.label + ' ' + o.text)); r.appendChild(m); f.appendChild(box);
            var set = function (v) { m.setAttribute('aria-expanded', String(v)); st.open[list.indexOf(o)] = v; box.textContent = ''; if (v) o.kids.forEach(function (c) { box.appendChild(row(c, true)); }); }; set(on); m.onclick = function () { set(m.getAttribute('aria-expanded') !== 'true'); };
          });
        });
      }
      ls.appendChild(f);
    }
    function shut() { w.classList.remove('on'); op.setAttribute('aria-expanded', 'false'); }
    op.onclick = function () {
      if (w.classList.contains('on')) { shut(); return; }
      var c = host.__cur; if (c && c.up) st.open[list.indexOf(c.up)] = true; fill(); w.classList.add('on'); op.setAttribute('aria-expanded', 'true');
      // room for the list below the bar, clear of a bottom menu
      var b = host.getBoundingClientRect().bottom, room = innerHeight - b - 86; if (room < 300 && b > 140) { (scroller(host) || W).scrollBy({ top: host.getBoundingClientRect().top - 8 - (parseFloat(getComputedStyle(host).top) || 0), behavior: 'auto' }); room = innerHeight - host.getBoundingClientRect().bottom - 86; }
      panel.style.maxHeight = Math.max(240, Math.min(room, 600)) + 'px';
      var r = ls.querySelector('.cur'); ls.scrollTop = r ? Math.max(0, r.offsetTop - ls.offsetTop - 90) : 0;
    };
    host.__shut = shut; host.__list = list; host.__spy = function () {
      if (!host.isConnected || !list.length || !list[0].el.isConnected || !host.getClientRects().length) return;
      var off = under(host) + (scroller(host) ? scroller(host).getBoundingClientRect().top : 0) + 6, a = 0, b = list.length - 1, at = -1;
      while (a <= b) { var m = (a + b) >> 1; if (spotOf(list[m]).getBoundingClientRect().top <= off) { at = m; a = m + 1; } else b = m - 1; }
      var o = at < 0 ? null : list[at]; if (o === host.__cur) return; host.__cur = o;
      var t = o && (o.up || o); top.forEach(function (z) { if (z.chip.classList.contains('cur') !== (z === t)) z.chip.classList.toggle('cur', z === t); });
      strip.scrollTo({ left: t ? Math.max(0, t.chip.offsetLeft - strip.offsetLeft - 8) : 0, behavior: 'auto' });
    };
    host.__cur = null; host.__spy(); setTimeout(function () { if (host.__list === list) host.__spy(); }, 900);
  }

  // ---------- on the page ----------
  var BLOG = function (r) { return r.closest('.post-body'); };
  function editing(root) { return !!(root.closest('[contenteditable="true"],[data-doc-editor]') || root.querySelector('[contenteditable="true"]')); }
  function roots() {
    var a = Array.prototype.filter.call(D.querySelectorAll('[data-rl-doc],.post-body [data-rl-sec="document"]'), function (r) { return !r.closest('.sumbox,[data-rl-sec="summary"],[data-rl-sheet]') && !r.matches('.sumbox') && !(r.parentElement && r.parentElement.closest('[data-rl-doc]')); });
    if (!a.length && D.querySelectorAll('.post-body').length === 1) { var p = D.querySelector('.post-body'); if (!p.querySelector('[data-rl-sec]')) a = [p]; }
    return a;
  }
  function place(host, root) {
    var spot = D.querySelector('[data-rl-jumphost]'), b = BLOG(root), par, bef;
    if (spot && !b) { par = spot; bef = null; }
    else if (!b) { par = root.parentNode; bef = root; }
    else if (root.matches('.post-body')) { par = root.querySelector(':scope > .rl-main') || root; bef = par.firstElementChild === host ? host.nextElementSibling : par.firstElementChild; }
    else { par = root; var h = root.firstElementChild; if (h === host) h = null; bef = h && one(h.textContent).length < 60 ? h.nextElementSibling : h; if (bef === host) bef = host.nextElementSibling; }
    if (host.parentNode !== par || (bef ? host.nextElementSibling !== bef : par.lastElementChild !== host)) par.insertBefore(host, bef || null);
  }
  function weigh(root) { var n = root.textContent.length; root.querySelectorAll('[data-rl-formbar],[data-rl-anchor-btn]').forEach(function (b) { n -= b.textContent.length; }); return n; }
  var hosts = [];
  function dress(root) {
    var h = root.__rjHost; if (editing(root)) { if (h) { h.remove(); root.__rjSig = ''; } return; }
    var c = null; try { c = W.RLMarksFor ? W.RLMarksFor(root) : null; } catch (e) {}
    var sig = weigh(root) + ':' + JSON.stringify(c || 0).length + ':' + (W.RLForms ? 1 : 0) + ':' + root.querySelectorAll('p,table').length;
    if (root.__rjSig === sig && (!h || h.isConnected && h.__list && h.__list.every(function (o) { return o.el.isConnected; }))) { if (h) place(h, root); return; }
    root.__rjSig = sig; var list = byHand(root); if (list === 'none') list = []; if (!list) list = find(root);
    list.forEach(function (o) { o.text = o.text.replace(/^(Deleted|Omitted)\W*\d+$/i, '$1'); });
    if (!list.length) { if (h) h.remove(); root.__rjHost = null; mark(); return; }
    list = list.concat(around(root)).sort(function (p, q) { return p.el === q.el ? 0 : p.el.compareDocumentPosition(q.el) & 4 ? -1 : 1; });
    if (!h) { h = D.createElement('div'); h.setAttribute('data-rl-jumpnav', '1'); h.setAttribute('data-rl-keep', '1'); h.setAttribute('contenteditable', 'false'); h.setAttribute('translate', 'no'); root.__rjHost = h; h.__root = root; }
    var b = BLOG(root); if (b) h.className = 'rltoc';
    h.style.cssText = 'display:block;z-index:40;padding:0;border:0;background:none;box-shadow:none;border-radius:0;text-indent:0;' + (!b && D.querySelector('[data-rl-jumphost]') ? 'position:relative;margin:0' : 'position:sticky;margin:0 0 14px;' + 'top:calc(env(safe-area-inset-top,0px) + 6px)');
    if (b) h.__before = function (el) { var s = el.closest('[data-rl-closed="1"]'); if (s && W.rlFoldSet) W.rlFoldSet(s, true); };
    place(h, root); draw(h, root, list); mark();
  }
  // the older lists give way once this one is there
  function mark() { hosts = Array.prototype.slice.call(D.querySelectorAll('[data-rl-jumpnav]')); D.documentElement.classList.toggle('rj-on', hosts.length > 0); D.documentElement.classList.toggle('rj-blog', hosts.some(function (h) { return h.classList.contains('rltoc'); })); }
  // waits for a pause in the page's changes, but never longer than a second
  var timer, since = 0; function soon(ms) { clearTimeout(timer); since = since || Date.now(); timer = setTimeout(function () { since = 0; var R = roots(); D.querySelectorAll('[data-rl-jumpnav]').forEach(function (h) { if (R.indexOf(h.__root) < 0) h.remove(); }); R.forEach(function (r) { try { dress(r); } catch (e) { if (W.console) console.warn('jump', e); } }); mark(); }, Date.now() - since > 1000 ? 0 : ms || 320); }
  function start() {
    var s = D.createElement('style'); s.textContent = '.rj-blog .post,.rj-blog .post-body [data-rl-sec="document"]{overflow:clip}@media (max-width:1100px){html.rj-blog body,.rj-blog .shell{overflow-x:clip;overflow-y:visible}html.rj-blog .navbar{position:relative}}.rj-on .rltoc:not([data-rl-jumpnav]):not([data-rl-conn]),.rj-on [data-rl-jump]{display:none!important}@media print{[data-rl-jumpnav]{display:none!important}}'; D.head.appendChild(s);
    soon(60);
    new MutationObserver(function (M) { for (var i = 0; i < M.length; i++) { var t = M[i].target; if (t.nodeType === 1 && !t.closest('[data-rl-jumpnav],[data-rl-sheet]')) { soon(); return; } } }).observe(D.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['contenteditable'] });
    var tick = 0; D.addEventListener('scroll', function () { if (tick) return; tick = requestAnimationFrame(function () { tick = 0; hosts.forEach(function (h) { if (h.__spy) h.__spy(); }); }); }, { capture: true, passive: true });
    D.addEventListener('pointerdown', function (e) { hosts.forEach(function (h) { if (h.__shut && !(e.composedPath && e.composedPath().indexOf(h) >= 0)) h.__shut(); }); }, true);
    D.addEventListener('keydown', function (e) { if (e.key === 'Escape') hosts.forEach(function (h) { if (h.__shut) h.__shut(); }); });
  }
  W.RLJump = { find: find, tree: tree, crux: crux, calm: calm, byHand: byHand, named: named, names: NAMES, refresh: function () { roots().forEach(function (r) { r.__rjSig = ''; }); soon(10); },
    // the rows the index editor starts from
    seed: function () { var h = hosts[0]; if (!h || !h.__list) return []; var t = h.__list.filter(function (o) { return !o.up && o.k !== 'su'; }); if (t.length > 80) t = t.filter(function (o) { return o.k !== 'pa'; }); return t.map(function (o) { return { label: o.text ? one((o.label && !/^\d+$/.test(o.label) ? o.label + ' ' : '') + o.text) : o.label, match: one(o.el.textContent).slice(0, 90) }; }); } };
  if (D.body) start(); else D.addEventListener('DOMContentLoaded', start);
})(window, document);
