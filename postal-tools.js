/* Postal Tools (postal-tools.html): makes the "Fund reports" button for the bookmarks bar, and lets the administrator
   download, repair and replace the tool file. The reports themselves are read by tools/apt/apt-fund-reports.js in the
   person's own APT tab, without a browser extension; no report data comes to this page or to the server. */
(function (W, D) {
  'use strict';
  var $ = function (i) { return D.getElementById(i); }, JS = 'tools/apt/apt-fund-reports.js', INFO = { settings: {}, zip: null, own: '' }, EP = null;
  var show = function (e, on) { e.hidden = !on; }, pad = function (n) { return ('0' + n).slice(-2); }, iso = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  function endpoint() { return EP || (EP = fetch('config.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (c) { if (!c.endpoint) throw new Error('The server address is missing.'); return c.endpoint; })); }
  function ask(q) { return endpoint().then(function (u) { return fetch(u + '?' + q + '&_=' + Date.now()); }).then(function (r) { return r.json(); }); }
  function post(o) { return endpoint().then(function (u) { return fetch(u, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(o) }); }).then(function (r) { return r.json(); }).then(function (r) { if (!r || !r.ok) throw new Error(r && /unauth|PIN/i.test(r.error || '') ? 'The PIN was not accepted. Sign in again as administrator in the app.' : (r && r.error) || 'The server did not answer.'); return r; }); }
  function pin() { try { return localStorage.getItem('rulings_admin') === '1' ? localStorage.getItem('rl_admin_pin') || localStorage.getItem('rulings_pin') || '' : ''; } catch (x) { return ''; } }
  function give(blob, name) { var a = D.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; D.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000); }
  var bytes = function (b64) { var b = atob(b64), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };

  function note(id, t) { var e = $(id); show(e, true); e.textContent = t; }

  // ---------- the button ----------
  var own = null, text = '';
  function original() { return own || (own = fetch(JS, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('The tool file could not be fetched.'); return r.text(); })); }
  function current() { return !INFO.zip ? original() : ask('tool=apt&zip=1').then(function (r) { if (!r.ok || !r.b64) throw new Error('The tool file could not be fetched.'); return inside(bytes(r.b64)); }).then(function (F) { var k = Object.keys(F).filter(function (n) { return /(^|\/)apt-fund-reports\.js$/.test(n); })[0]; if (!k || !/^\s*\/\*\s+Postal Tools/.test(F[k]) || !/askBox/.test(F[k])) return original(); return F[k]; }); }
  function withSettings(t) { return 'window.__ptSet=' + JSON.stringify(INFO.settings || {}) + ';window.__ptFrom=' + JSON.stringify(EPU ? EPU + '?tool=apt' : '') + ';\n' + t; }
  // without the remarks and the empty space at the start of the lines: a shorter bookmark
  function slim(t) { return t.replace(/\r/g, '').replace(/^\s*\/\*[\s\S]*?\*\/\s*/, '').split('\n').map(function (l) { return l.trim(); }).filter(function (l) { return l && l.slice(0, 2) !== '//'; }).join('\n'); }
  var EPU = '';
  function make() { return current().then(function (t) { text = withSettings(t); var b = $('bm'); b.href = 'javascript:' + encodeURIComponent(withSettings(slim(t)) + '\nvoid 0'); b.textContent = 'Fund reports'; b.title = 'Drag me to the bookmarks bar'; b.draggable = true; b.removeAttribute('aria-disabled'); }).catch(function (x) { note('bmsg', x.message + ' Load this page again.'); }); }
  var phone = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent); if (phone) note('bmsg', 'Open this page on a computer: the reports cannot be fetched on a phone.');
  $('bm').addEventListener('click', function (ev) { ev.preventDefault(); note('bmsg', !text ? 'One moment, the button is getting ready.' : 'Do not press it here: drag it onto the bookmarks bar. Then press it there, on the report page of APT.'); });
  $('bm').addEventListener('dragstart', function () { note('bmsg', 'Let it go on the bookmarks bar at the top.'); });
  function copy(t, id, done) { navigator.clipboard.writeText(t).then(function () { note(id, done); }, function () { note(id, 'The browser did not allow copying. Press the button again.'); }); }
  $('cbm').addEventListener('click', function () { if (!text) return note('bmsg', 'One moment, the button is getting ready.'); copy($('bm').href, 'bmsg', 'Copied. Now add a page to the bookmarks bar and paste it as the address.'); });
  $('copy').addEventListener('click', function () { if (!text) note('cmsg', 'One moment, the script is getting ready.'); else copy(text, 'cmsg', 'Copied. Paste it into the Console of the report page in APT.'); });
  function links() { var S = INFO.settings || {}, P = { received: S.receivedPath || '/budget/fundreceived-report', consumption: S.consumptionPath || '/budget/fund-consumption-detailed-report' }; D.querySelectorAll('[data-rep]').forEach(function (a) { a.href = 'https://app.indiapost.gov.in' + P[a.getAttribute('data-rep')]; }); }

  // ---------- administrator ----------
  var FIELDS = [['receivedPath', 'Address of Fund Received Report', '/budget/fundreceived-report'], ['consumptionPath', 'Address of Fund Consumption Detailed Report', '/budget/fund-consumption-detailed-report'], ['fyBox', 'Name (id) of the Financial Year box', 'finYear'], ['officeBox', 'Name (id) of the Office box', 'fromOffice'], ['fromBox', 'Name (id) of the From Date box', 'fromDate'], ['toBox', 'Name (id) of the To Date box', 'toDate'], ['submitText', 'Words on the Submit button', 'Submit'], ['actionOffice', 'Request of the office report', 'getCurrentOfficeBudgetReport'], ['actionConsolidated', 'Request of the consolidated report', 'getDOConsolidationBudgetReport']];
  var say = function (t) { $('amsg').textContent = t; };
  function fields() { var g = $('sg'); g.textContent = ''; FIELDS.forEach(function (f) { var l = D.createElement('label'), i = D.createElement('input'); l.className = 'f'; l.textContent = f[1]; i.className = 'in'; i.type = 'text'; i.id = 's_' + f[0]; i.placeholder = f[2]; i.value = (INFO.settings || {})[f[0]] || ''; l.appendChild(i); g.appendChild(l); }); var l = D.createElement('label'), t = D.createElement('textarea'); l.className = 'f'; l.style.gridColumn = '1/-1'; l.textContent = 'Headings of the Excel columns'; var s = D.createElement('small'); s.textContent = 'One on each line: field name = heading, for example consumed_amount = Consumed Amount'; l.appendChild(s); t.className = 'in'; t.id = 's_headings'; var H = (INFO.settings || {}).headings || {}; t.value = Object.keys(H).map(function (k) { return k + ' = ' + H[k]; }).join('\n'); l.appendChild(t); g.appendChild(l); }
  function about() { $('ainf').textContent = INFO.zip ? 'In use: the replaced tool file, version ' + INFO.zip.version + ', put in on ' + new Date(INFO.zip.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) + '. The original is version ' + INFO.own + '.' : 'In use: the original tool file, version ' + INFO.own + '.'; show($('back'), !!INFO.zip); }
  function save(set, done) { say('Saving…'); return post({ action: 'toolSave', pin: pin(), tool: 'apt', settings: set }).then(function () { INFO.settings = set; fields(); about(); links(); make(); say(done); }).catch(function (x) { say('Not saved: ' + x.message); }); }
  $('sets').addEventListener('submit', function (ev) {
    ev.preventDefault(); var set = {}, bad = ''; FIELDS.forEach(function (f) { var v = $('s_' + f[0]).value.trim(); if (!v || v === f[2]) return; if (/Path$/.test(f[0])) { v = v.replace(/^https:\/\/app\.indiapost\.gov\.in/i, ''); if (!/^\/[\w\/-]{3,120}$/.test(v)) bad = f[1] + ': write it like ' + f[2]; } if (/^action/.test(f[0]) && !/^\w+$/.test(v)) bad = f[1] + ': one word without spaces'; set[f[0]] = v; });
    var H = {}; $('s_headings').value.split(/\n/).forEach(function (l) { var m = /^\s*([\w.]+)\s*=\s*(.+?)\s*$/.exec(l); if (m) H[m[1]] = m[2]; else if (l.trim()) bad = 'Headings: write each line as field = heading.'; }); if (Object.keys(H).length) set.headings = H; if (bad) return say(bad); save(set, 'The repair is saved. Run the check again to see that everything is found.');
  });
  $('orig').addEventListener('click', function () { save({}, 'The original settings are back.'); });
  D.querySelectorAll('[data-dl]').forEach(function (b) { b.addEventListener('click', function () { (b.getAttribute('data-dl') === 'cur' ? current() : original()).then(function (t) { give(new Blob([t], { type: 'text/javascript' }), 'apt-fund-reports.js'); }).catch(function (x) { say(x.message); }); }); });
  // what is inside a ZIP: name → text (the server keeps a replaced tool file as a small ZIP)
  function inside(u) {
    var v = new DataView(u.buffer, u.byteOffset, u.length), e = u.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) return Promise.reject(new Error('This is not a ZIP file.')); var n = v.getUint16(e + 10, true), p = v.getUint32(e + 16, true), L = []; if (n > 60) return Promise.reject(new Error('The ZIP holds too many files.'));
    for (var i = 0; i < n; i++) { if (v.getUint32(p, true) !== 0x02014b50) return Promise.reject(new Error('The ZIP file is damaged.')); var how = v.getUint16(p + 10, true), cs = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true), name = new TextDecoder().decode(u.subarray(p + 46, p + 46 + nl)), s = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true); L.push({ name: name, how: how, d: u.subarray(s, s + cs) }); p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true); }
    return Promise.all(L.filter(function (f) { return /\.(json|js|html)$/i.test(f.name); }).map(function (f) { return (f.how ? new Response(new Blob([f.d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : Promise.resolve(new TextDecoder().decode(f.d))).then(function (t) { return [f.name, t]; }); })).then(function (A) { var o = {}; L.forEach(function (f) { o[f.name] = ''; }); A.forEach(function (a) { o[a[0]] = a[1]; }); return o; });
  }
  function zipped(name, str) {
    var n = new TextEncoder().encode(name), d = new TextEncoder().encode(str), c = -1, i, k; for (i = 0; i < d.length; i++) { c ^= d[i]; for (k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xEDB88320 : c >>> 1; } c = ~c >>> 0;
    var u = new Uint8Array(98 + 2 * n.length + d.length), v = new DataView(u.buffer), o = 30 + n.length + d.length;
    var head = function (p) { v.setUint16(p, 20, true); v.setUint16(p + 2, 0x800, true); v.setUint16(p + 8, 0x21, true); v.setUint32(p + 10, c, true); v.setUint32(p + 14, d.length, true); v.setUint32(p + 18, d.length, true); v.setUint16(p + 22, n.length, true); };
    v.setUint32(0, 0x04034b50, true); head(4); u.set(n, 30); u.set(d, 30 + n.length); v.setUint32(o, 0x02014b50, true); v.setUint16(o + 4, 20, true); head(o + 6); u.set(n, o + 46);
    k = o + 46 + n.length; v.setUint32(k, 0x06054b50, true); v.setUint16(k + 8, 1, true); v.setUint16(k + 10, 1, true); v.setUint32(k + 12, 46 + n.length, true); v.setUint32(k + 16, o, true); return u;
  }
  function proof(t) {
    if (!/^\s*\/\*\s+Postal Tools/.test(t) || !/askBox/.test(t)) throw new Error('This is not a Postal Tools file. Start from “Tool file in use” above.');
    var m = /VERSION = '(\d+(?:\.\d+){0,3})'/.exec(t); if (!m) throw new Error('The file has no proper version number.');
    try { new Function(t); } catch (x) { throw new Error('The file has an error in its code: ' + x.message); } return m[1];
  }
  W.RLPostalTools = { inside: inside, proof: proof, zipped: zipped, slim: slim };
  $('file').addEventListener('change', function () {
    var f = this.files[0], me = this; if (!f) return; if (f.size > 1e6) { say('The file is too large (over 1 MB).'); return; } say('Checking the file…');
    f.text().then(function (t) { var ver = proof(t), u = zipped('apt-fund-reports.js', t), b = ''; for (var i = 0; i < u.length; i += 8190) b += btoa(String.fromCharCode.apply(null, u.subarray(i, i + 8190))); return post({ action: 'toolZip', pin: pin(), tool: 'apt', b64: b, version: ver }).then(function () { INFO.zip = { version: ver, at: Date.now() }; about(); make(); say('The new tool file, version ' + ver + ', is in use from now on. Everyone drags the button into the bookmarks bar once more.'); }); }).catch(function (x) { say('Not replaced: ' + x.message); }).then(function () { me.value = ''; });
  });
  $('back').addEventListener('click', function () { say('Changing…'); post({ action: 'toolZip', pin: pin(), tool: 'apt', b64: '' }).then(function () { INFO.zip = null; about(); make(); say('The original tool file is in use again.'); }).catch(function (x) { say('Not changed: ' + x.message); }); });

  fetch('tools/apt/version.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (v) { INFO.own = v.version; about(); }).catch(function () {});
  make(); fields();
  endpoint().then(function (u) { EPU = u; return ask('tool=apt'); }).then(function (r) { if (r && r.ok && r.tool) { INFO.settings = r.tool.settings || {}; INFO.zip = r.tool.zip || null; fields(); about(); links(); } return make(); }).catch(function () {});
  // the administrator's part: only after the server has confirmed the PIN of a signed-in administrator
  if (pin()) post({ action: 'checkPin', pin: pin() }).then(function () { show($('adm'), true); }).catch(function () {});
})(window, document);
