import sys, os
sys.stdout.reconfigure(encoding="utf-8")
BASE = "E:/UVS/postal-rulings/"
FILES = ["cozy.html", "fireside.html", "sapphire.html"]
HELPERS = """  function nkey(s) { return String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/'/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); }
  function accFor(st, key) { return st && st.acc && key ? (st.acc[key] || null) : null; }
  function accApply(x, ac) {
    if (!ac) return x;
    var now = Date.now(), n = ac.n || null, l = ac.l || null;
    if (n && (!x[12] || !x[12].length)) x[12] = [n];
    if (l && (!x[13] || !x[13].length)) x[13] = [l];
    if (n && (n[2] == null || n[2] >= now) && !(/nabh/i.test(x[2] || '') && !/non/i.test(x[2] || ''))) x[2] = 'NABH';
    return x;
  }
  function certLine(list, label) {
    var c = (Array.isArray(list) ? list : []).filter(function (x) { return Array.isArray(x); }).sort(function (a, b) { return Number(b[2] || 0) - Number(a[2] || 0); })[0];
    if (!c) return '';
    if (!c[2]) return '<p class="hc-line muted">' + svgI(HI.cert, 16) + '<span>' + label + ' listed on nabh.co · validity not published</span></p>';
    var to = new Date(Number(c[2])), days = Math.round((to - new Date()) / 86400000);
    var d = to.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    return '<p class="hc-line ' + (days < 0 ? 'v-bad' : (days <= 60 ? 'v-warn' : 'v-ok')) + '">' + svgI(HI.cert, 16) + '<span>' + label + (days < 0 ? ' expired ' : ' valid till ') + d + '</span></p>';
  }
"""
REPL = [
 ("  function mergeHosp(srv, st) {\n", HELPERS + "  function mergeHosp(srv, st) {\n"),
 ("      else { x[14] = CGT[rtKey(cityOf(r[4]))] || ''; x[15] = ''; x[16] = 'app'; }\n      return x;\n",
  "      else { x[14] = CGT[rtKey(cityOf(r[4]))] || ''; x[15] = ''; x[16] = 'app'; }\n      return accApply(x, accFor(st, r[0]));\n"),
 ("      out.push(['cg' + i, o[0], /^n\\/?a$/i.test(o[1]) ? '' : o[1], '', o[3] + (o[4] ? ', ' + o[4] : ''), '', '', '', '', '', 'Empanelled', '', null, null, o[2], o[5], 'cghs']);\n",
  "      out.push(accApply(['cg' + i, o[0], /^n\\/?a$/i.test(o[1]) ? '' : o[1], '', o[3] + (o[4] ? ', ' + o[4] : ''), '', '', '', '', '', 'Empanelled', '', null, null, o[2], o[5], 'cghs'], accFor(st, o[6] || ('n:' + nkey(o[0]) + '|' + nkey(o[3])))));\n"),
 ("        (va ? '<p class=\"hc-line ' + va.cls + '\">' + svgI(HI.cal, 16) + '<span>' + esc(va.label) + '</span></p>' : '') +\n",
  "        (va ? '<p class=\"hc-line ' + va.cls + '\">' + svgI(HI.cal, 16) + '<span>' + esc(va.label) + '</span></p>' : '') +\n        certLine(r.nabh, 'NABH') + certLine(r.nabl, 'NABL') +\n"),
]
for f in FILES:
    p = BASE + f
    raw = open(p, "rb").read().decode("utf-8")
    crlf = raw.count("\r\n"); lf = raw.count("\n")
    assert crlf == lf, (f, crlf, lf)
    text = raw.replace("\r\n", "\n")
    if "function accApply" in text:
        print(f, "already patched; skipping"); continue
    for old, new in REPL:
        c = text.count(old)
        assert c == 1, (f, c, old[:70])
        text = text.replace(old, new)
    open(p, "wb").write(text.replace("\n", "\r\n").encode("utf-8"))
    print(f, "patched")
