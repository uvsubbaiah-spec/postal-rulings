// The app is for the administrator only. Readers are shown to the blog and to Postal Tools.
// To open the app to everyone again: set ADMIN_ONLY to false, here and nowhere else.
var ADMIN_ONLY = true;
(function (W, D) {
  if (!ADMIN_ONLY || W.__rlGate) return; W.__rlGate = 1;
  var base = (D.currentScript && D.currentScript.src || '').replace(/rl-gate\.js.*$/, ''), BLOG = 'https://postalrulings.blogspot.com/';
  var get = function (k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  var out = function () { try { localStorage.removeItem('rulings_pin'); localStorage.removeItem('rl_admin_pin'); localStorage.removeItem('rulings_admin'); } catch (e) {} };
  var ask = function (pin) {
    return fetch(base + 'config.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (c) { return fetch(c.endpoint, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'checkPin', pin: pin }) }); }).then(function (r) { return r.json(); });
  };
  // the Classic look ends the administrator's part at every start; the other looks begin with it
  var on = function () { return get('rl_admin_pin'); }, pin = on(), classic = !/(cozy|fireside|sapphire)\.html$/.test(location.pathname), was = false;
  if (pin) {
    try { localStorage.setItem('rulings_pin', pin); if (classic) localStorage.removeItem('rulings_admin'); else localStorage.setItem('rulings_admin', '1'); } catch (e) {}
    // known on this device: the app opens at once, and the PIN is checked behind it (without a connection the app still opens)
    ask(pin).then(function (r) { if (r && r.ok === false && !/busy|try again|limit|timed/i.test(String(r.error || ''))) { out(); location.reload(); } }, function () {});
    // after signing out the entry page comes back
    var t = setInterval(function () { var adm = get('rulings_admin') === '1'; if (adm) was = true; if (!on() || classic && was && !adm) { clearInterval(t); out(); location.reload(); } }, 1500); return;
  }
  W.__rlShut = 1; try { W.stop(); } catch (e) {}
  var id = (new URLSearchParams(location.search).get('doc') || (/(?:#read\/|#doc\/)([\w-]{20,})/.exec(location.hash) || [])[1] || '');
  var css = ':root{color-scheme:light dark;--bg:#f6efe4;--card:#fffdf9;--ink:#15110d;--dim:#5b5147;--line:#e2d6c4;--red:#b30000}@media(prefers-color-scheme:dark){:root{--bg:#171310;--card:#221c17;--ink:#f6efe6;--dim:#cfc3b4;--line:#41372d;--red:#d23b2f}}' +
    '*{box-sizing:border-box}html,body{margin:0;min-height:100%}body{background:var(--bg);color:var(--ink);font:16px/1.55 system-ui,"Segoe UI",Roboto,Arial,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:max(20px,env(safe-area-inset-top)) 16px 20px}' +
    'main{width:100%;max-width:420px;background:var(--card);border:1px solid var(--line);border-radius:18px;padding:26px 24px 22px}h1{font:700 26px/1.25 Georgia,"Times New Roman",serif;margin:0 0 6px}p{margin:0 0 16px;color:var(--dim)}label{display:block;font-weight:600;margin:0 0 6px}' +
    'input{width:100%;font:inherit;color:var(--ink);background:transparent;border:1px solid var(--dim);border-radius:12px;padding:12px 14px}button,a.b{display:block;width:100%;font:600 16px/1.3 inherit;font-family:inherit;text-align:center;text-decoration:none;border-radius:999px;padding:13px 18px;margin-top:12px;cursor:pointer}' +
    'button{background:var(--red);color:#fff;border:0}a.b{color:var(--ink);border:1px solid var(--line);background:transparent}input:focus-visible,button:focus-visible,a:focus-visible{outline:3px solid #e0a100;outline-offset:2px}.m{min-height:1.5em;margin:10px 0 0;color:var(--ink);font-size:15px}hr{border:0;border-top:1px solid var(--line);margin:20px 0 10px}.s{font-size:15px;margin:0}';
  var draw = function () {
    D.documentElement.innerHTML = '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="robots" content="noindex"><title>Postal Rulings</title><style>' + css + '</style></head><body><main><h1>Postal Rulings</h1><p>This app is for the administrator.</p>' +
      '<form id="g"><label for="p">Admin PIN</label><input id="p" type="password" autocomplete="current-password" required><button type="submit">Open the app</button><p class="m" id="m" role="status"></p></form><hr><p class="s">Looking for a ruling? The published rulings are on the blog.</p><a class="b" id="bl" href="' + BLOG + '">Read on the blog</a><a class="b" href="' + base + 'postal-tools.html">Postal Tools</a></main></body>';
    var f = D.getElementById('g'), i = D.getElementById('p'), m = D.getElementById('m');
    f.addEventListener('submit', function (e) {
      e.preventDefault(); var v = i.value.trim(); if (!v) return; m.textContent = 'Checking\u2026';
      ask(v).then(function (r) { if (r && r.ok) { try { localStorage.setItem('rl_admin_pin', v); localStorage.setItem('rulings_pin', v); localStorage.setItem('rulings_admin', '1'); } catch (x) {} location.reload(); } else { m.textContent = 'That PIN is not right. Try again.'; i.select(); } }, function () { m.textContent = 'The server could not be reached. Check the connection and try again.'; });
    });
    // a link to one ruling leads on to the same ruling on the blog
    if (id) fetch(base + 'rl-groups.json').then(function (r) { return r.json(); }).then(function (g) { var o = (g.o || []).filter(function (o) { return o[0] === id; })[0], b = o && o[9]; if (b) { var a = D.getElementById('bl'); a.href = /^https?:/.test(b) ? b : BLOG + b + (/\.html$/.test(b) ? '' : '.html'); a.textContent = 'Read this ruling on the blog'; } }).catch(function () {});
  };
  draw();
})(window, document);
