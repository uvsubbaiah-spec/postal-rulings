/* Postal Tools (postal-tools.html): takes the choices, starts the add-on, shows what it does, and lets the administrator
   download, repair and replace the add-on. The reports themselves are read by tools/apt/apt-fund-reports.js in the
   person's own APT tab; no report data comes to this page or to the server. */
(function (W, D) {
  'use strict';
  var $ = function (i) { return D.getElementById(i); }, OWN = 'tools/apt/postal-tools-addon.zip', JS = 'tools/apt/apt-fund-reports.js', INFO = { settings: {}, zip: null, own: '' }, EP = null, last = null;
  var show = function (e, on) { e.hidden = !on; }, pad = function (n) { return ('0' + n).slice(-2); }, iso = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  function endpoint() { return EP || (EP = fetch('config.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (c) { if (!c.endpoint) throw new Error('The server address is missing.'); return c.endpoint; })); }
  function ask(q) { return endpoint().then(function (u) { return fetch(u + '?' + q + '&_=' + Date.now()); }).then(function (r) { return r.json(); }); }
  function post(o) { return endpoint().then(function (u) { return fetch(u, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(o) }); }).then(function (r) { return r.json(); }).then(function (r) { if (!r || !r.ok) throw new Error(r && /unauth|PIN/i.test(r.error || '') ? 'The PIN was not accepted. Sign in again as administrator in the app.' : (r && r.error) || 'The server did not answer.'); return r; }); }
  function pin() { try { return localStorage.getItem('rl_admin_pin') || localStorage.getItem('rulings_pin') || sessionStorage.getItem('rl_admin_pin') || ''; } catch (x) { return ''; } }
  function give(blob, name) { var a = D.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; D.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000); }
  var bytes = function (b64) { var b = atob(b64), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };

  // ---------- the choices ----------
  var now = new Date(), y0 = now.getMonth() < 3 ? now.getFullYear() - 1 : now.getFullYear();
  for (var y = y0; y >= 2023; y--) { var o = D.createElement('option'); o.value = y + '-' + pad((y + 1) % 100); o.textContent = o.value; $('fy').appendChild(o); }
  function year() { var s = +$('fy').value.slice(0, 4), a = s + '-04-01', b = (s + 1) + '-03-31', t = iso(now); ['from', 'to'].forEach(function (i) { $(i).min = a; $(i).max = b; }); $('from').value = a; $('to').value = t < b ? t : b; }
  $('fy').addEventListener('change', year); year();
  function reps() { return Array.prototype.filter.call(D.getElementsByName('rep'), function (c) { return c.checked; }).map(function (c) { return c.value; }); }
  function which() { var r = reps(); D.querySelectorAll('[data-c]').forEach(function (e) { show(e, r.indexOf('consumption') >= 0); }); D.querySelectorAll('[data-r]').forEach(function (e) { show(e, r.indexOf('received') >= 0); }); var P = INFO.settings || {}; $('openr').href = 'https://app.indiapost.gov.in' + (r[0] === 'consumption' ? P.consumptionPath || '/budget/fund-consumption-detailed-report' : P.receivedPath || '/budget/fundreceived-report'); }
  Array.prototype.forEach.call(D.getElementsByName('rep'), function (c) { c.addEventListener('change', which); }); which();
  function choices() {
    var r = reps(), bad = ''; if (!r.length) bad = 'Choose at least one report.'; else if (r.indexOf('consumption') >= 0) { var a = $('from').value, b = $('to').value; if (!a || !b) bad = 'Choose the From date and the To date.'; else if (a > b) bad = 'The From date is after the To date.'; else if (a < $('from').min || b > $('to').max) bad = 'Both dates must lie in the financial year ' + $('fy').value + '.'; }
    $('bad').textContent = bad; show($('bad'), !!bad); if (bad) return null;
    return { reports: r, opt: { fy: $('fy').value, from: $('from').value, to: $('to').value, offices: $('off').value.trim(), perOffice: $('per').checked, officeSheets: $('osh').checked, doCons: $('doc').checked, parallel: 6, set: INFO.settings || {} } };
  }

  // ---------- the add-on ----------
  var phone = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent), V = '';
  function newer(a, b) { a = String(a).split('.'); b = String(b).split('.'); for (var i = 0; i < 4; i++) { var d = (+a[i] || 0) - (+b[i] || 0); if (d) return d > 0; } return false; }
  function offered() { return (INFO.zip && INFO.zip.version) || INFO.own; }
  function addon() {
    V = D.documentElement.getAttribute('data-postal-tools') || V; var s = $('ast'), up = V && offered() && newer(offered(), V); s.className = 'st ' + (V && !up ? 'ok' : V ? '' : 'no');
    s.lastElementChild.textContent = phone ? 'Open this page on a computer: the reports cannot be fetched on a phone.' : !V ? 'The add-on is not in this browser yet. Download it and follow the steps below.' : up ? 'The add-on is ready (version ' + V + '). Version ' + offered() + ' is available: download it and unpack it over the old folder.' : 'The add-on is ready (version ' + V + ').'; $('go').disabled = !V; if (!V) $('how').open = true;
    $('getzip').textContent = V ? up ? 'Download the new version' : 'Download the add-on again' : 'Download the add-on';
  }
  function send(m) { W.postMessage(Object.assign({ postalTools: 'site' }, m), location.origin); }
  var tries = 0, tm = setInterval(function () { addon(); if (V || ++tries > 6) clearInterval(tm); }, 400);
  function line(text, cls) { show($('out'), true); $('rst').className = 'st ' + (cls || ''); $('rst').lastElementChild.textContent = text; }
  var NAME = { received: 'Fund Received Report', consumption: 'Fund Consumption Detailed Report' };
  W.addEventListener('message', function (ev) {
    var m = ev.data; if (ev.source !== W || ev.origin !== location.origin || !m || m.postalTools !== 'addon') return;
    if (m.version) { V = m.version; addon(); if (m.run) { line(m.run.text, ''); show($('cont'), true); show($('stop'), true); } return; }
    if (m.type === 'gone') return line('The add-on was renewed. Load this page again.', 'no'); if (m.type === 'answer') { if (m.ok === false && m.text) line(m.text, 'no'); return; }
    var t = m.type, head = m.report && t !== 'finished' ? NAME[m.report] + ': ' : ''; line(head + m.text, t === 'finished' || t === 'done' || t === 'checked' ? 'ok' : t === 'error' || t === 'stopped' ? 'no' : '');
    show($('cont'), t === 'signin' || t === 'error'); show($('stop'), !/^(finished|stopped)$/.test(t)); $('go').disabled = !/^(finished|stopped|error)$/.test(t); show($('bar'), !!m.of && t === 'progress'); if (m.of) { $('bar').max = m.of; $('bar').value = m.at || 0; }
    if (t === 'done' && m.files) { show($('fbox'), true); m.files.forEach(function (f) { var li = D.createElement('li'); li.textContent = f; $('files').appendChild(li); }); if (m.failed && m.failed.length) { var li = D.createElement('li'); li.textContent = 'Not read: ' + m.failed.join('; '); $('files').appendChild(li); } }
    if (t === 'checked' && m.result) { var T = D.createElement('table'); Object.keys(m.result).forEach(function (k) { var r = T.insertRow(); r.insertCell().textContent = k; r.insertCell().textContent = m.result[k]; }); var h = D.createElement('h3'); h.textContent = NAME[m.report]; $('cres').append(h, T); show($('cres'), true); }
  });
  function start(c) { $('files').textContent = ''; show($('fbox'), false); $('go').disabled = true; line('Starting…'); send({ ask: 'start', reports: c.reports, opt: c.opt }); }
  $('form').addEventListener('submit', function (ev) { ev.preventDefault(); var c = choices(); if (c && V) start(last = c); });
  $('cont').addEventListener('click', function () { show($('cont'), false); send({ ask: 'continue' }); }); $('stop').addEventListener('click', function () { send({ ask: 'stop' }); });
  $('copy').addEventListener('click', function () {
    var c = choices(), M = $('cmsg'); show(M, true); if (!c) { M.textContent = $('bad').textContent; return; } if (c.reports.length > 1) { M.textContent = 'Choose one report only, then copy again.'; return; }
    fetch(JS, { cache: 'no-cache' }).then(function (r) { return r.text(); }).then(function (t) { return navigator.clipboard.writeText('window.__ptJob = ' + JSON.stringify(Object.assign({ report: c.reports[0] }, c.opt)) + ';\n' + t); }).then(function () { M.textContent = 'Copied. Paste it into the Console of the ' + NAME[c.reports[0]] + ' page in APT.'; }).catch(function () { M.textContent = 'The browser did not allow copying. Use the add-on, or try another browser.'; });
  });
  function zipNow() { return INFO.zip ? ask('tool=apt&zip=1').then(function (r) { if (!r.ok || !r.b64) throw new Error('The add-on could not be fetched.'); return new Blob([bytes(r.b64)], { type: 'application/zip' }); }) : fetch(OWN, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('The add-on could not be fetched.'); return r.blob(); }); }
  function getZip() { var b = $('getzip'); b.disabled = true; return zipNow().then(function (z) { give(z, 'postal-tools-addon.zip'); $('how').open = true; }).catch(function (x) { W.alert(x.message); }).then(function () { b.disabled = false; }); }
  $('getzip').addEventListener('click', getZip);

  // ---------- administrator ----------
  var FIELDS = [['receivedPath', 'Address of Fund Received Report', '/budget/fundreceived-report'], ['consumptionPath', 'Address of Fund Consumption Detailed Report', '/budget/fund-consumption-detailed-report'], ['fyBox', 'Name (id) of the Financial Year box', 'finYear'], ['officeBox', 'Name (id) of the Office box', 'fromOffice'], ['fromBox', 'Name (id) of the From Date box', 'fromDate'], ['toBox', 'Name (id) of the To Date box', 'toDate'], ['submitText', 'Words on the Submit button', 'Submit'], ['actionOffice', 'Request of the office report', 'getCurrentOfficeBudgetReport'], ['actionConsolidated', 'Request of the consolidated report', 'getDOConsolidationBudgetReport']];
  var say = function (t) { $('amsg').textContent = t; };
  function fields() { var g = $('sg'); g.textContent = ''; FIELDS.forEach(function (f) { var l = D.createElement('label'), i = D.createElement('input'); l.className = 'f'; l.textContent = f[1]; i.className = 'in'; i.type = 'text'; i.id = 's_' + f[0]; i.placeholder = f[2]; i.value = (INFO.settings || {})[f[0]] || ''; l.appendChild(i); g.appendChild(l); }); var l = D.createElement('label'), t = D.createElement('textarea'); l.className = 'f'; l.style.gridColumn = '1/-1'; l.textContent = 'Headings of the Excel columns'; var s = D.createElement('small'); s.textContent = 'One on each line: field name = heading, for example consumed_amount = Consumed Amount'; l.appendChild(s); t.className = 'in'; t.id = 's_headings'; var H = (INFO.settings || {}).headings || {}; t.value = Object.keys(H).map(function (k) { return k + ' = ' + H[k]; }).join('\n'); l.appendChild(t); g.appendChild(l); }
  function about() { $('ainf').textContent = (INFO.zip ? 'Offered now: the replaced add-on, version ' + INFO.zip.version + ', put in on ' + new Date(INFO.zip.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) + '. ' : 'Offered now: the original add-on. ') + 'Original version: ' + (INFO.own || '…') + '.'; show($('back'), !!INFO.zip); addon(); which(); }
  function save(set, done) { say('Saving…'); return post({ action: 'toolSave', pin: pin(), tool: 'apt', settings: set }).then(function () { INFO.settings = set; fields(); about(); say(done); }).catch(function (x) { say('Not saved: ' + x.message); }); }
  $('sets').addEventListener('submit', function (ev) {
    ev.preventDefault(); var set = {}, bad = ''; FIELDS.forEach(function (f) { var v = $('s_' + f[0]).value.trim(); if (!v || v === f[2]) return; if (/Path$/.test(f[0])) { v = v.replace(/^https:\/\/app\.indiapost\.gov\.in/i, ''); if (!/^\/[\w\/-]{3,120}$/.test(v)) bad = f[1] + ': write it like ' + f[2]; } if (/^action/.test(f[0]) && !/^\w+$/.test(v)) bad = f[1] + ': one word without spaces'; set[f[0]] = v; });
    var H = {}; $('s_headings').value.split(/\n/).forEach(function (l) { var m = /^\s*([\w.]+)\s*=\s*(.+?)\s*$/.exec(l); if (m) H[m[1]] = m[2]; else if (l.trim()) bad = 'Headings: write each line as field = heading.'; }); if (Object.keys(H).length) set.headings = H; if (bad) return say(bad); save(set, 'The repair is saved. Run the check again to see that everything is found.');
  });
  $('orig').addEventListener('click', function () { save({}, 'The original settings are back.'); });
  $('check').addEventListener('click', function () { if (!V) return say('The add-on has to be in this browser for the check.'); $('cres').textContent = ''; say('The check opens both report pages in APT. The result appears below.'); var c = { reports: ['received', 'consumption'], opt: { check: true, fy: $('fy').value, set: INFO.settings || {} } }; start(c); });
  D.querySelectorAll('[data-dl]').forEach(function (b) { b.addEventListener('click', function () { var k = b.getAttribute('data-dl'); (k === 'cur' ? zipNow() : fetch(k === 'own' ? OWN : JS, { cache: 'no-cache' }).then(function (r) { return r.blob(); })).then(function (z) { give(z, k === 'js' ? 'apt-fund-reports.js' : k === 'own' ? 'postal-tools-addon-original.zip' : 'postal-tools-addon.zip'); }).catch(function (x) { say(x.message); }); }); });
  // what is inside a ZIP: name → text
  function inside(u) {
    var v = new DataView(u.buffer, u.byteOffset, u.length), e = u.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) return Promise.reject(new Error('This is not a ZIP file.')); var n = v.getUint16(e + 10, true), p = v.getUint32(e + 16, true), L = []; if (n > 60) return Promise.reject(new Error('The ZIP holds too many files.'));
    for (var i = 0; i < n; i++) { if (v.getUint32(p, true) !== 0x02014b50) return Promise.reject(new Error('The ZIP file is damaged.')); var how = v.getUint16(p + 10, true), cs = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true), name = new TextDecoder().decode(u.subarray(p + 46, p + 46 + nl)), s = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true); L.push({ name: name, how: how, d: u.subarray(s, s + cs) }); p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true); }
    return Promise.all(L.filter(function (f) { return /\.(json|js|html)$/i.test(f.name); }).map(function (f) { return (f.how ? new Response(new Blob([f.d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : Promise.resolve(new TextDecoder().decode(f.d))).then(function (t) { return [f.name, t]; }); })).then(function (A) { var o = {}; L.forEach(function (f) { o[f.name] = ''; }); A.forEach(function (a) { o[a[0]] = a[1]; }); return o; });
  }
  function proof(F) {
    var k = Object.keys(F).filter(function (n) { return /(^|\/)manifest\.json$/.test(n); })[0], m; if (!k) throw new Error('No manifest.json in this ZIP: it is not a browser add-on.'); try { m = JSON.parse(F[k]); } catch (x) { throw new Error('The manifest.json in this ZIP cannot be read.'); } var base = k.slice(0, -13), ok = /^https:\/\/(app\.indiapost\.gov\.in|uvsubbaiah-spec\.github\.io)\//;
    if (!/^Postal Tools/.test(m.name || '')) throw new Error('This is another add-on (“' + (m.name || 'without a name') + '”), not Postal Tools.'); if (m.manifest_version !== 3) throw new Error('The add-on must use manifest version 3.'); if (!/^\d+(\.\d+){0,3}$/.test(m.version || '')) throw new Error('The add-on has no proper version number.');
    var sites = [].concat(m.host_permissions || [], m.optional_host_permissions || []); (m.content_scripts || []).forEach(function (c) { sites = sites.concat(c.matches || []); }); var odd = sites.filter(function (s) { return !ok.test(s); }); if (odd.length) throw new Error('The add-on wants access to other websites: ' + odd.slice(0, 3).join(', ') + '.'); var perm = (m.permissions || []).concat(m.optional_permissions || []).filter(function (p) { return ['scripting', 'storage', 'downloads', 'tabs'].indexOf(p) < 0; }); if (perm.length) throw new Error('The add-on asks for more rights than it needs: ' + perm.join(', ') + '.');
    var need = [].concat(m.background && m.background.service_worker || [], (m.content_scripts || []).reduce(function (a, c) { return a.concat(c.js || []); }, []), m.action && m.action.default_popup || [], 'apt-fund-reports.js'), miss = need.filter(function (n) { return !((base + n) in F); }); if (miss.length) throw new Error('Files are missing in the ZIP: ' + miss.join(', ') + '.'); return m;
  }
  W.RLPostalTools = { inside: inside, proof: proof };
  $('zip').addEventListener('change', function () {
    var f = this.files[0], me = this; if (!f) return; if (f.size > 3e6) { say('The ZIP is too large (over 3 MB).'); return; } say('Checking the add-on…'); f.arrayBuffer().then(function (b) { var u = new Uint8Array(b); return inside(u).then(function (F) { var m = proof(F), s = ''; if (!newer(m.version, offered())) s = ' Its version, ' + m.version + ', is not higher than ' + offered() + ', so browsers that have the add-on will not be told of it.'; var t = ''; for (var i = 0; i < u.length; i += 8190) t += btoa(String.fromCharCode.apply(null, u.subarray(i, i + 8190))); return post({ action: 'toolZip', pin: pin(), tool: 'apt', b64: t, version: m.version, name: f.name }).then(function () { INFO.zip = { version: m.version, at: Date.now() }; about(); say('The new add-on, version ' + m.version + ', is offered from now on.' + s); }); }); }).catch(function (x) { say('Not replaced: ' + x.message); }).then(function () { me.value = ''; });
  });
  $('back').addEventListener('click', function () { say('Changing…'); post({ action: 'toolZip', pin: pin(), tool: 'apt', b64: '' }).then(function () { INFO.zip = null; about(); say('The original add-on is offered again.'); }).catch(function (x) { say('Not changed: ' + x.message); }); });

  fetch('tools/apt/version.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (v) { INFO.own = v.version; about(); }).catch(function () {});
  ask('tool=apt').then(function (r) { if (r && r.ok && r.tool) { INFO.settings = r.tool.settings || {}; INFO.zip = r.tool.zip || null; fields(); about(); } }).catch(function () {});
  fields(); send({ ask: 'hello' });
  if (pin()) { show($('adm'), true); post({ action: 'checkPin', pin: pin() }).catch(function (x) { show($('adm'), false); }); }
})(window, document);
