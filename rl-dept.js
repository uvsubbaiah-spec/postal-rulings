/* The blog's search box with the departments beside it, as in the app: all departments, or any number ticked; the
   search and the list follow the choice. Loaded by rl-blog.js on the pages that list posts and by rl-forms.js on
   a single post. The ticks are the theme's own department buttons (.rl-chip) and its saved choice (rl_depts), so
   the lists work as before; the side panel that held those buttons is no longer shown. */
(function (W, D) {
  'use strict';
  if (W.RLDept) return;
  var me = D.currentScript && D.currentScript.src, BASE = me ? me.replace(/rl-dept\.js.*$/, '') : '';
  // The top bar's "Pay fixation" button now leads to Postal Tools, where pay fixation stands beside the claim forms and the fund reports.
  [].forEach.call(D.querySelectorAll('a.rlpaybtn'), function (a) {
    a.href = BASE + 'postal-tools.html'; a.title = 'Postal Tools: pay fixation, claim forms and APT fund reports';
    var g = a.querySelector('svg'); if (g) g.innerHTML = '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.1L3.5 17.2a1.5 1.5 0 0 0 0 2.1l1.2 1.2a1.5 1.5 0 0 0 2.1 0l5.8-5.8a4 4 0 0 0 5.1-5.4l-2.6 2.6-2.5-.5-.5-2.5z"></path>';
    [].forEach.call(a.childNodes, function (n) { if (n.nodeType === 3 && /pay fixation/i.test(n.nodeValue)) n.nodeValue = 'Postal Tools'; });
  });
  var form = D.getElementById('rlSearchForm'), box = D.getElementById('rlSearchInput'); if (!form || !box) return;
  W.RLDept = 1;
  var esc = function (s) { return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var each = function (s, f) { [].forEach.call(D.querySelectorAll(s), f); };
  var CSS = '#rlSearchForm{padding-left:0;overflow:hidden}' +
    '#rlSearchForm .rl-dsel{flex:0 1 auto;display:inline-flex;align-items:center;gap:7px;max-width:44%;min-height:42px;margin:-10px 0;align-self:stretch;padding:0 13px 0 16px;border:0;border-right:1px solid var(--ink-200);border-radius:0;background:transparent;color:var(--ink-900);font:700 14px var(--font-body);cursor:pointer;box-shadow:none}' +
    '#rlSearchForm .rl-dsel:hover{background:var(--rl-chip-bg,#f6f3ee)}#rlSearchForm .rl-dsel span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#rlSearchForm .rl-dsel svg{flex:0 0 auto;transition:transform .15s ease}#rlSearchForm .rl-dsel[aria-expanded="true"] svg{transform:rotate(180deg)}' +
    '#rlSearchForm .rl-dsel:focus-visible{outline:3px solid var(--red-600);outline-offset:-4px}' +
    '.rl-dpan{background:#fff;border:1px solid var(--ink-200);border-radius:14px;padding:12px;margin:-10px 0 18px;color:var(--ink-900);font-family:var(--font-body)}.rl-dpan[hidden],.rl-dr[hidden],.rl-dpk:empty{display:none}' +
    '.rl-dpan input[type=search]{width:100%;height:44px;box-sizing:border-box;padding:0 14px;border:1px solid var(--ink-200);border-radius:10px;font:500 16px var(--font-body);color:var(--ink-900);background:#fff;margin:0 0 8px;-webkit-appearance:none;appearance:none}' +
    '.rl-dl{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:0 16px;max-height:320px;overflow-y:auto;overscroll-behavior:contain}' +
    '.rl-dr{display:flex;align-items:center;gap:10px;min-height:44px;padding:3px 6px;border-bottom:1px solid var(--ink-200);font-size:14.5px;font-weight:500;line-height:1.3;cursor:pointer}.rl-dr:hover{background:var(--rl-chip-bg,#f6f3ee)}.rl-dr input{width:18px;height:18px;margin:0;flex:0 0 auto;accent-color:var(--red-600)}.rl-dr span{flex:1;min-width:0;overflow-wrap:anywhere}.rl-dr small{flex:0 0 auto;font-size:12.5px;color:var(--ink-600)}' +
    '.rl-dok{margin:12px 0 0;min-height:42px;padding:0 22px;border:0;border-radius:10px;background:var(--rl-grad,var(--red-600));color:#fff;font:700 14px var(--font-body);cursor:pointer}' +
    '.rl-dpk{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:-8px 0 18px}.rl-dpk button{min-height:36px;padding:4px 14px;border-radius:999px;border:1px solid var(--red-600);background:var(--rl-chip-bg,#fff);color:var(--red-700,var(--red-600));font:700 13.5px var(--font-body);cursor:pointer}.rl-dpk button.rl-dall{border-color:transparent;background:none;text-decoration:underline;text-underline-offset:3px;padding:4px 8px}' +
    '.rl-dok:focus-visible,.rl-dpk button:focus-visible,.rl-dr input:focus-visible{outline:3px solid var(--red-600);outline-offset:2px}' +
    '.rl-home .rl-depts{display:none!important}.rl-home{display:block!important}.rl-picked .rl-intro{display:none!important}' +
    '@media (max-width:640px){#rlSearchForm .rl-dsel{max-width:47%;margin:-5px 0;padding:0 9px 0 13px;font-size:13.5px;gap:5px}#rlSearchForm{gap:8px}#rlSearchForm button[type=submit]{width:42px;padding:0;font-size:0;line-height:0;display:flex;align-items:center;justify-content:center}#rlSearchForm button[type=submit]::before{content:"";width:19px;height:19px;background:currentColor;-webkit-mask:var(--rl-mag) center/contain no-repeat;mask:var(--rl-mag) center/contain no-repeat}}' +
    '#rlSearchForm{--rl-mag:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%23000\' stroke-width=\'2.6\' stroke-linecap=\'round\'%3E%3Ccircle cx=\'10.5\' cy=\'10.5\' r=\'6.5\'/%3E%3Cpath d=\'m15.5 15.5 5 5\'/%3E%3C/svg%3E")}';

  var names = [], count = null, total = 0, btn, pan, pk, chips = false;
  function saved() { try { return JSON.parse(localStorage.getItem('rl_depts') || '[]') || []; } catch (e) { return []; } }
  function keep(L) { try { if (L.length) localStorage.setItem('rl_depts', JSON.stringify(L)); else localStorage.removeItem('rl_depts'); } catch (e) {} }
  function picked() { var L = []; if (chips) each('.rl-chip.on', function (c) { L.push(c.getAttribute('data-l')); }); else L = saved().filter(function (n) { return names.indexOf(n) >= 0; }); return L; }
  function put(L) {
    keep(L);
    if (chips) { each('.rl-chip', function (c) { c.classList.toggle('on', L.indexOf(c.getAttribute('data-l')) >= 0); }); W.rlDeptQuery(); }
    paint();
  }
  function paint() {
    var L = picked(), lab = !L.length ? 'All departments' : L.length === 1 ? L[0] : L.length + ' departments';
    btn.querySelector('span').textContent = lab; btn.title = L.join(', ') || lab; btn.setAttribute('aria-label', 'Search in: ' + (L.join(', ') || lab));
    pk.innerHTML = L.map(function (n) { return '<button type="button" data-n="' + esc(n) + '" aria-label="Remove ' + esc(n) + '">' + esc(n) + ' ×</button>'; }).join('') + (L.length ? '<button type="button" class="rl-dall" data-n="">Search all departments</button>' : '');
    D.documentElement.classList.toggle('rl-picked', chips && L.length > 0);
    [].forEach.call(pan.querySelectorAll('input[type=checkbox]'), function (b) { var n = b.getAttribute('data-n'); b.checked = n ? L.indexOf(n) >= 0 : !L.length; });
  }
  function numbers() {
    if (!count) return;
    [].forEach.call(pan.querySelectorAll('small'), function (s) { var n = s.getAttribute('data-n'); s.textContent = n ? count[n] || 0 : total; });
  }
  function open(on) {
    pan.hidden = !on; btn.setAttribute('aria-expanded', String(on)); if (!on) return;
    if (!count) fetch(BASE + 'rl-blog.json').then(function (r) { return r.json(); }).then(function (j) { count = {}; total = j.p.length; j.p.forEach(function (p) { p[3].forEach(function (i) { var n = j.l[i].trim(); count[n] = (count[n] || 0) + 1; }); }); numbers(); return j; }).then(function (j) {
      var go = function () { W.RLMore().then(function (m) { var have = {}; j.p.forEach(function (p) { have[p[0]] = 1; }); m.p.forEach(function (a) { if (have[a[0]]) return; total++; a[3].forEach(function (n) { count[n] = (count[n] || 0) + 1; }); }); numbers(); }); };
      if (W.RLMore) return go(); var s = D.createElement('script'); s.src = BASE + 'rl-more.js'; s.onload = go; D.head.appendChild(s);
    }).catch(function () {});
  }
  function toList() {   // the rulings that were asked for, not the introduction above them
    var g = D.querySelector('.rl-home') || D.getElementById('rlGrid'); if (g && chips) { var y = form.getBoundingClientRect().top + W.scrollY - 12; W.scrollTo({ top: Math.max(0, y), behavior: 'smooth' }); }
  }
  function start() {
    chips = !!D.querySelector('.rl-chip'); var seen = {};
    each('#navdepartments a', function (a) { var n = a.textContent.trim(); if (n && !seen[n]) { seen[n] = 1; names.push(n); } });
    if (!names.length) { W.RLDept = 0; return; }
    var st = D.createElement('style'); st.textContent = CSS; D.head.appendChild(st);
    btn = D.createElement('button'); btn.type = 'button'; btn.className = 'rl-dsel'; btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', 'rlDeptPan');
    btn.innerHTML = '<span></span><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
    form.insertBefore(btn, form.firstChild);
    pan = D.createElement('section'); pan.className = 'rl-dpan'; pan.id = 'rlDeptPan'; pan.hidden = true; pan.setAttribute('aria-label', 'Departments to search in');
    pan.innerHTML = '<input type="search" placeholder="Find a department" aria-label="Find a department" autocomplete="off"><div class="rl-dl"><label class="rl-dr" data-all="1"><input type="checkbox" data-n=""><span><b>All departments</b></span><small data-n=""></small></label>' +
      names.map(function (n) { return '<label class="rl-dr"><input type="checkbox" data-n="' + esc(n) + '"><span>' + esc(n) + '</span><small data-n="' + esc(n) + '"></small></label>'; }).join('') + '</div><button class="rl-dok" type="button">Done</button>';
    pk = D.createElement('div'); pk.className = 'rl-dpk';
    form.insertAdjacentElement('afterend', pan); pan.insertAdjacentElement('afterend', pk);
    if (W.matchMedia && W.matchMedia('(max-width:640px)').matches) box.placeholder = 'Title or OM No.';
    btn.addEventListener('click', function () { open(pan.hidden); });
    pan.addEventListener('change', function (ev) {
      var n = ev.target.getAttribute('data-n'); if (n === null) return; var L = picked(), i = L.indexOf(n);
      if (!n) L = []; else if (i >= 0) L.splice(i, 1); else L.push(n);
      put(L);
    });
    pan.querySelector('input[type=search]').addEventListener('input', function () { var w = this.value.toLowerCase().split(/\s+/).filter(Boolean); [].forEach.call(pan.querySelectorAll('.rl-dr'), function (r) { var t = r.querySelector('span').textContent.toLowerCase(); r.hidden = !w.every(function (x) { return t.indexOf(x) >= 0; }); }); });
    pan.querySelector('input[type=search]').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') ev.preventDefault(); });
    pan.querySelector('.rl-dok').addEventListener('click', function () { open(false); btn.focus({ preventScroll: true }); if (chips) toList(); else if (picked().length && !box.value.trim()) location.href = '/'; });
    pan.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') { open(false); btn.focus(); } });
    pk.addEventListener('click', function (ev) { var b = ev.target.closest('button'); if (!b) return; var n = b.getAttribute('data-n'); put(n ? picked().filter(function (x) { return x !== n; }) : []); btn.focus({ preventScroll: true }); });
    form.addEventListener('submit', function (ev) {
      open(false);
      if (chips) { if (picked().length) setTimeout(toList, 0); return; }
      if (!box.value.trim()) { ev.preventDefault(); location.href = '/'; }
    });
    if (!chips) D.addEventListener('click', function (ev) {   // from a single post: a department or Home in the menu means that page, not the last choice
      var a = ev.target.closest && ev.target.closest('a[href]'); if (!a) return; var u; try { u = new URL(a.href, location.href); } catch (e) { return; }
      if (u.hostname === location.hostname && (u.pathname === '/' || /^\/search\/label\//.test(u.pathname))) { keep([]); paint(); }
    }, true);
    // the theme's own ways to change the choice (Home in the menu, Clear) show here too
    if (chips) { var l = D.getElementById('rlDeptList'), t = 0; if (l) new MutationObserver(function () { clearTimeout(t); t = setTimeout(paint, 30); }).observe(l, { subtree: true, attributes: true, attributeFilter: ['class'] }); }
    paint();
  }
  // the theme makes its department buttons once the page has been read; this waits for them
  var tries = 0; (function go() { if ((D.readyState === 'loading' || (D.getElementById('rlDeptList') && !D.querySelector('.rl-chip'))) && tries++ < 120) return setTimeout(go, 40); start(); })();
})(window, document);

/* "Ask DakSi" in an arc around the outside of the blog's DakSi icon, as in the app: the round button at the foot of
   the page on a computer, and the middle of the bottom bar on a phone. */
(function (W, D) {
  'use strict';
  var n = 0;
  var ring = function () { n++; return '<svg class="rl-dkring" width="100" height="100" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><path id="rlDkA' + n + '" d="M15.5 50a34.5 34.5 0 0 1 69 0" fill="none"></path><text><textPath href="#rlDkA' + n + '" startOffset="50%">Ask DakSi</textPath></text></svg>'; };
  var CSS = '.rl-dkring{position:absolute;left:50%;top:50%;width:100px;height:100px;max-width:none;margin:-50px 0 0 -50px;overflow:visible;pointer-events:none}.rl-dkring text{font:800 15px "Baloo 2",var(--font-body);letter-spacing:1.4px;text-anchor:middle;fill:var(--red-600);stroke:var(--rl-dkpage,#fff);stroke-width:5px;stroke-linejoin:round;paint-order:stroke}' +
    'body:has(#dk-panel.on) #dk-fab .rl-dkring{display:none}#dk-fab{right:22px;bottom:18px;border-radius:50%}#dk-fab .dk-tile{border-radius:50%;background:linear-gradient(135deg,#E23A2E,#B30000 55%,#6E0000)}#dk-fab .dk-tile svg{transform:scale(.8)}#dk-fab .dk-tile rect{fill:none}' +
    '.rl-tabs .dk i{position:relative;border-radius:50%;margin-top:-12px}.rl-tabs .dk>span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}';
  CSS += '#dk-fab::before,#dk-fab::after{content:"";position:absolute;left:50%;top:50%;width:124px;height:124px;margin:-62px 0 0 -62px;background:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'124\' height=\'124\'%3E%3Cpath transform=\'translate(9 40) scale(1.1)\' fill=\'%23FFCB05\' stroke=\'%23C77800\' stroke-width=\'.6\' d=\'M0-6C.9-1.4 1.4-.9 6 0C1.4.9.9 1.4 0 6C-.9 1.4-1.4.9-6 0C-1.4-.9-.9-1.4 0-6Z\'/%3E%3Cpath transform=\'translate(102 18) scale(0.95)\' fill=\'%23FFCB05\' stroke=\'%23C77800\' stroke-width=\'.6\' d=\'M0-6C.9-1.4 1.4-.9 6 0C1.4.9.9 1.4 0 6C-.9 1.4-1.4.9-6 0C-1.4-.9-.9-1.4 0-6Z\'/%3E%3Cpath transform=\'translate(94 108) scale(1.05)\' fill=\'%23FFCB05\' stroke=\'%23C77800\' stroke-width=\'.6\' d=\'M0-6C.9-1.4 1.4-.9 6 0C1.4.9.9 1.4 0 6C-.9 1.4-1.4.9-6 0C-1.4-.9-.9-1.4 0-6Z\'/%3E%3C/svg%3E") center/100% no-repeat;opacity:0;pointer-events:none}#dk-fab::after{background-image:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'124\' height=\'124\'%3E%3Cpath transform=\'translate(24 104) scale(0.95)\' fill=\'%23FFCB05\' stroke=\'%23C77800\' stroke-width=\'.6\' d=\'M0-6C.9-1.4 1.4-.9 6 0C1.4.9.9 1.4 0 6C-.9 1.4-1.4.9-6 0C-1.4-.9-.9-1.4 0-6Z\'/%3E%3Cpath transform=\'translate(56 7) scale(0.85)\' fill=\'%23FFCB05\' stroke=\'%23C77800\' stroke-width=\'.6\' d=\'M0-6C.9-1.4 1.4-.9 6 0C1.4.9.9 1.4 0 6C-.9 1.4-1.4.9-6 0C-1.4-.9-.9-1.4 0-6Z\'/%3E%3Cpath transform=\'translate(116 72) scale(1.1)\' fill=\'%23FFCB05\' stroke=\'%23C77800\' stroke-width=\'.6\' d=\'M0-6C.9-1.4 1.4-.9 6 0C1.4.9.9 1.4 0 6C-.9 1.4-1.4.9-6 0C-1.4-.9-.9-1.4 0-6Z\'/%3E%3C/svg%3E")}#dk-fab:is(:hover,:focus-visible,:active){pointer-events:auto}#dk-fab{transition:transform .25s cubic-bezier(.3,1.6,.5,1)}@media (prefers-reduced-motion:no-preference){#dk-fab:is(:hover,:focus-visible,:active) .rl-dkring{animation:dkOrbit 2.8s cubic-bezier(.55,.05,.3,1) infinite}#dk-fab:is(:hover,:focus-visible,:active) .rl-dkring text{animation:dkInk 2.8s linear infinite}#dk-fab:is(:hover,:focus-visible,:active){transform:scale(1.07);animation:dkGlow 1.4s ease-out infinite}#dk-fab:is(:hover,:focus-visible,:active) .dk-tile svg{animation:dkHopB 1.4s ease-in-out infinite}#dk-fab:is(:hover,:focus-visible,:active)::before{animation:dkStar 1.4s ease-in-out infinite}#dk-fab:is(:hover,:focus-visible,:active)::after{animation:dkStar 1.4s ease-in-out .7s infinite}}.rl-tabs .dk i::before,.rl-tabs .dk i::after{content:"";position:absolute;left:50%;top:50%;width:124px;height:124px;margin:-62px 0 0 -62px;background:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'124\' height=\'124\'%3E%3Cpath transform=\'translate(9 40) scale(1.1)\' fill=\'%23FFCB05\' stroke=\'%23C77800\' stroke-width=\'.6\' d=\'M0-6C.9-1.4 1.4-.9 6 0C1.4.9.9 1.4 0 6C-.9 1.4-1.4.9-6 0C-1.4-.9-.9-1.4 0-6Z\'/%3E%3Cpath transform=\'translate(102 18) scale(0.95)\' fill=\'%23FFCB05\' stroke=\'%23C77800\' stroke-width=\'.6\' d=\'M0-6C.9-1.4 1.4-.9 6 0C1.4.9.9 1.4 0 6C-.9 1.4-1.4.9-6 0C-1.4-.9-.9-1.4 0-6Z\'/%3E%3Cpath transform=\'translate(94 108) scale(1.05)\' fill=\'%23FFCB05\' stroke=\'%23C77800\' stroke-width=\'.6\' d=\'M0-6C.9-1.4 1.4-.9 6 0C1.4.9.9 1.4 0 6C-.9 1.4-1.4.9-6 0C-1.4-.9-.9-1.4 0-6Z\'/%3E%3C/svg%3E") center/100% no-repeat;opacity:0;pointer-events:none}.rl-tabs .dk i::after{background-image:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'124\' height=\'124\'%3E%3Cpath transform=\'translate(24 104) scale(0.95)\' fill=\'%23FFCB05\' stroke=\'%23C77800\' stroke-width=\'.6\' d=\'M0-6C.9-1.4 1.4-.9 6 0C1.4.9.9 1.4 0 6C-.9 1.4-1.4.9-6 0C-1.4-.9-.9-1.4 0-6Z\'/%3E%3Cpath transform=\'translate(56 7) scale(0.85)\' fill=\'%23FFCB05\' stroke=\'%23C77800\' stroke-width=\'.6\' d=\'M0-6C.9-1.4 1.4-.9 6 0C1.4.9.9 1.4 0 6C-.9 1.4-1.4.9-6 0C-1.4-.9-.9-1.4 0-6Z\'/%3E%3Cpath transform=\'translate(116 72) scale(1.1)\' fill=\'%23FFCB05\' stroke=\'%23C77800\' stroke-width=\'.6\' d=\'M0-6C.9-1.4 1.4-.9 6 0C1.4.9.9 1.4 0 6C-.9 1.4-1.4.9-6 0C-1.4-.9-.9-1.4 0-6Z\'/%3E%3C/svg%3E")}.rl-tabs .dk:is(:hover,:focus-visible,:active) i{pointer-events:auto}.rl-tabs .dk i{transition:transform .25s cubic-bezier(.3,1.6,.5,1)}@media (prefers-reduced-motion:no-preference){.rl-tabs .dk:is(:hover,:focus-visible,:active) i .rl-dkring{animation:dkSwing 1.8s ease-in-out infinite}.rl-tabs .dk:is(:hover,:focus-visible,:active) i .rl-dkring text{animation:dkInk 2.8s linear infinite}.rl-tabs .dk:is(:hover,:focus-visible,:active) i{transform:scale(1.07);animation:dkGlow 1.4s ease-out infinite}.rl-tabs .dk:is(:hover,:focus-visible,:active) i svg:not(.rl-dkring){animation:dkHop 1.4s ease-in-out infinite}.rl-tabs .dk:is(:hover,:focus-visible,:active) i::before{animation:dkStar 1.4s ease-in-out infinite}.rl-tabs .dk:is(:hover,:focus-visible,:active) i::after{animation:dkStar 1.4s ease-in-out .7s infinite}}@keyframes dkOrbit{0%{transform:rotate(0)}80%,100%{transform:rotate(360deg)}}@keyframes dkInk{50%{fill:#E08A00}}@keyframes dkGlow{0%{box-shadow:0 0 0 0 rgba(255,203,5,.85),0 0 14px 4px rgba(255,203,5,.55)}100%{box-shadow:0 0 0 24px rgba(255,203,5,0),0 0 14px 4px rgba(255,203,5,.2)}}@keyframes dkHop{0%,64%,100%{transform:none}14%{transform:translateY(-5px) rotate(-12deg) scale(1.14)}30%{transform:translateY(0) rotate(10deg) scale(1.08)}46%{transform:translateY(-2px) rotate(-6deg)}}@keyframes dkStar{0%,100%{opacity:0;transform:scale(.6) rotate(-14deg)}50%{opacity:1;transform:scale(1) rotate(10deg)}}@keyframes dkSwing{0%,100%{transform:rotate(0)}25%{transform:rotate(-34deg)}75%{transform:rotate(34deg)}}@keyframes dkHopB{0%,64%,100%{transform:scale(.8)}14%{transform:scale(.92) translateY(-5px) rotate(-12deg)}30%{transform:scale(.87) rotate(10deg)}46%{transform:scale(.82) translateY(-2px) rotate(-6deg)}}#dk-sbtn:hover .dk-tile svg{animation:dkHop 1.4s ease-in-out infinite}';   // when pointed at: the words circle the icon, the icon hops, a glow spreads, stars twinkle
  var t = 0; (function go() {
    var f = D.getElementById('dk-fab'), b = D.querySelector('.rl-tabs .dk i');
    if ((!f || !b || D.readyState === 'loading') && t++ < 120) return setTimeout(go, 40);
    if (!f && !b) return;
    var s = D.createElement('style'); s.textContent = CSS; D.head.appendChild(s);
    var g = getComputedStyle(D.body).backgroundColor; if (g && !/rgba\(.*, 0\)|transparent/.test(g)) D.documentElement.style.setProperty('--rl-dkpage', g);
    if (f) f.insertAdjacentHTML('beforeend', ring());
    if (b) b.insertAdjacentHTML('beforeend', ring());
  })();
})(window, document);

/* On a phone: CGHS hospitals and rates stand with the buttons at the top, and the padlock and the saved rulings in the
   bottom bar. The buttons still do what the theme's own ones do. */
(function (W, D) {
  'use strict';
  var I = function (d, n) { return '<svg width="' + n + '" height="' + n + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
  var CSS = '.brandrow>.rl-hb{display:none}@media (max-width:900px){.rl-tabs [data-a="cghs"],.rl-tabs [data-a="rates"],body:not(.rl-editing) .brandrow>:is(.rlock,.savedbtn){display:none!important}.brandrow>.rl-hb{display:inline-flex;order:9!important;gap:6px;cursor:pointer;font-family:var(--font-body)}}' +
    '.rl-tabs .rl-bl.on{color:var(--red-600)}.rl-tabs .rl-bs{position:relative}.rl-tabs .rl-bs b{position:absolute;left:50%;top:1px;margin-left:5px;min-width:17px;height:17px;box-sizing:border-box;padding:0 4px;border-radius:999px;background:var(--red-600);color:#fff;font:800 10.5px/17px var(--font-body);text-align:center}.rl-tabs .rl-bs b:empty{display:none}';
  var t = 0; (function go() {
    var bar = D.querySelector('.rl-tabs'), row = D.querySelector('.brandrow'), lock = D.getElementById('rlock'), sv = row && row.querySelector('.savedbtn'), n = D.getElementById('savedCount');
    if ((!bar || !row || D.readyState === 'loading') && t++ < 120) return setTimeout(go, 40);
    if (!bar || !lock || !sv || !row.contains(lock) || !bar.querySelector('[data-a="cghs"]') || !bar.querySelector('[data-a="rates"]')) return;
    var s = D.createElement('style'); s.textContent = CSS; D.head.appendChild(s);
    [['cghs', 'Hospitals', '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 7v10M7 12h10"/>'], ['rates', 'CGHS rates', '<path d="M6 3h12M6 8h12M14 21 6 13h3a5 5 0 0 0 0-10"/>']].forEach(function (a) {
      var b = D.createElement('button'); b.type = 'button'; b.className = 'brand-app rlsumbtn rl-hb'; b.innerHTML = I(a[2], 14) + a[1]; b.onclick = function () { bar.querySelector('[data-a="' + a[0] + '"]').click(); }; row.appendChild(b);
    });
    var L = D.createElement('button'); L.type = 'button'; L.className = 'rl-bl'; L.innerHTML = I('<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>', 22) + '<span>Admin</span>'; L.onclick = function () { lock.click(); };
    var S = D.createElement('button'); S.type = 'button'; S.className = 'rl-bs'; S.innerHTML = I('<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>', 22) + '<span>Saved</span><b></b>'; S.onclick = function () { sv.click(); };
    bar.appendChild(L); bar.appendChild(S);
    var paint = function () { L.classList.toggle('on', lock.classList.contains('on')); var k = n ? n.textContent.trim() : ''; S.lastChild.textContent = k === '0' ? '' : k; }; paint();
    var mo = new MutationObserver(paint); mo.observe(lock, { attributes: true, attributeFilter: ['class'] }); if (n) mo.observe(n, { childList: true, characterData: true, subtree: true });
  })();
})(window, document);
