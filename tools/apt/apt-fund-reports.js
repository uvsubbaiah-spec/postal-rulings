/*  Postal Tools - APT 2.0 fund reports: download for every office and consolidation
    Reports : Fund Received Report            https://app.indiapost.gov.in/budget/fundreceived-report
              Fund Consumption Detailed Report https://app.indiapost.gov.in/budget/fund-consumption-detailed-report
    Runs in the APT page itself, with the sign-in of the person who uses it. It reads only what that person may see,
    changes nothing in APT, and sends nothing anywhere: the Excel files are made in the browser.
    No browser extension is needed: the "Fund reports" button of the Postal Tools page is kept in the bookmarks bar and
    pressed on the report page. The same text can also be pasted into the Console of that page. */
(async () => {
  'use strict';
  const VERSION = '2.0.0', HOST = /(^|\.)indiapost\.gov\.in$/;

  // ---------- started from the bookmark or the Console: a small box asks what is wanted ----------
  const askBox = async () => {
    if (!HOST.test(location.hostname)) { alert('This button works in APT. Sign in to APT, open the Fund Received Report or the Fund Consumption Detailed Report, and press the button there.'); return null; }
    const S = window.__ptSet || {}, P = { received: S.receivedPath || '/budget/fundreceived-report', consumption: S.consumptionPath || '/budget/fund-consumption-detailed-report' }, N = { received: 'Fund Received Report', consumption: 'Fund Consumption Detailed Report' };
    const K = Object.keys(P).find(k => location.pathname.replace(/\/+$/, '').endsWith(P[k].replace(/\/+$/, ''))), old = document.getElementById('__pt_box'); if (old) old.remove();
    const el = (t, css, text, into) => { const e = document.createElement(t); e.style.cssText = css; if (text) e.textContent = text; if (into) into.appendChild(e); return e; }, F = 'font-family:Arial,sans-serif;color:#15110d;';
    const d = el('dialog', F + 'width:min(460px,calc(100vw - 32px));max-height:calc(100vh - 32px);overflow:auto;box-sizing:border-box;margin:auto;padding:22px;border:0;border-radius:16px;background:#fff;text-align:left;font-size:15px;line-height:1.45'); d.id = '__pt_box'; d.setAttribute('aria-label', 'Postal Tools');
    const head = (a, b) => { el('div', F + 'font-size:13px;font-weight:700;color:#B30000;margin:0 0 2px', 'Postal Tools', d); el('h2', F + 'font-size:20px;line-height:1.25;font-weight:700;margin:0 0 6px;padding:0', a, d); if (b) el('p', F + 'font-size:14px;color:#4c443c;margin:0 0 14px', b, d); };
    const button = (text, main, into) => { const b = el('button', 'font:700 15px Arial,sans-serif;border-radius:999px;padding:11px 20px;margin:0;cursor:pointer;' + (main ? 'background:#B30000;color:#fff;border:1px solid #B30000' : 'background:#fff;color:#15110d;border:1px solid #8a8178'), text, into); b.type = 'button'; return b; };
    const goTo = (k, text, into) => { const a = el('a', F + 'display:inline-block;font-weight:700;font-size:15px;color:#B30000;text-decoration:underline;margin:0 0 10px', text, into); a.href = P[k]; return a; };
    return new Promise(ok => {
      const end = v => { try { d.close(); } catch (e) {} d.remove(); ok(v); }; d.addEventListener('cancel', e => { e.preventDefault(); end(null); });
      if (!K) {
        head('Open a report page first', 'Choose the report. When its page is open, press the Fund reports button in the bookmarks bar again.');
        Object.keys(P).forEach(k => { const r = el('div', '', '', d); goTo(k, N[k], r); }); button('Close', false, el('div', 'margin-top:8px', '', d)).onclick = () => end(null);
      } else {
        const C = K === 'consumption', now = new Date(), p2 = n => String(n).padStart(2, '0'), iso = x => x.getFullYear() + '-' + p2(x.getMonth() + 1) + '-' + p2(x.getDate()), y0 = now.getMonth() < 3 ? now.getFullYear() - 1 : now.getFullYear(), IN = F + 'display:block;width:100%;box-sizing:border-box;height:42px;margin:4px 0 0;padding:8px 12px;border:1px solid #8a8178;border-radius:10px;background:#fff;font-size:15px';
        head(N[K], 'Reads the report for your offices and puts it into Excel files. Nothing is changed in APT.');
        const field = (text, e, into) => { const l = el('label', F + 'display:block;flex:1 1 150px;font-size:14px;font-weight:700;margin:0 0 12px', text, into || d); l.appendChild(e); return e; };
        const fy = field('Financial year', el('select', IN)); for (let y = y0; y >= 2023; y--) { const o = document.createElement('option'); o.value = o.textContent = y + '-' + p2((y + 1) % 100); fy.appendChild(o); }
        let a, b; if (C) { const r = el('div', 'display:flex;flex-wrap:wrap;gap:0 12px', '', d); a = field('From date', el('input', IN), r); b = field('To date', el('input', IN), r); a.type = b.type = 'date'; }
        const year = () => { if (!C) return; const y = +fy.value.slice(0, 4), A = y + '-04-01', B = (y + 1) + '-03-31', t = iso(now); [a, b].forEach(i => { i.min = A; i.max = B; }); a.value = A; b.value = t < B ? t : B; }; fy.onchange = year; year();
        const off = field('Offices (leave empty for all)', el('input', IN)); off.type = 'text'; off.placeholder = 'Parts of names or IDs, with commas';
        const tick = text => { const l = el('label', F + 'display:flex;gap:10px;align-items:flex-start;font-size:14px;font-weight:400;margin:0 0 9px;cursor:pointer', '', d), c = el('input', 'width:18px;height:18px;margin:1px 0 0;flex:none;accent-color:#B30000', '', l); c.type = 'checkbox'; c.checked = true; el('span', F + 'font-size:14px', text, l); return c; };
        el('p', F + 'font-size:14px;margin:2px 0 10px', 'You always get one consolidated file with all offices. Also:', d);
        const per = tick('One file for each office'), osh = tick('A sheet for each office in the consolidated file'), dc = C ? null : tick('DO Consolidated (DO + HO) for division and region offices');
        const bad = el('p', F + 'font-size:14px;font-weight:700;color:#B30000;margin:8px 0 0', '', d); bad.setAttribute('role', 'alert'); const row = el('div', 'display:flex;flex-wrap:wrap;gap:10px;margin:14px 0 14px', '', d);
        const job = check => ({ report: K, fy: fy.value, from: C ? a.value : '', to: C ? b.value : '', offices: off.value.trim(), perOffice: per.checked, officeSheets: osh.checked, doCons: dc ? dc.checked : true, parallel: 6, check, set: S, book: true });
        button('Get the report', true, row).onclick = () => { if (C && (!a.value || !b.value)) bad.textContent = 'Choose the From date and the To date.'; else if (C && a.value > b.value) bad.textContent = 'The From date is after the To date.'; else if (C && (a.value < a.min || b.value > b.max)) bad.textContent = 'The dates must lie in the financial year ' + fy.value + '.'; else end(job(false)); };
        button('Close', false, row).onclick = () => end(null); goTo(C ? 'received' : 'consumption', 'Open the ' + N[C ? 'received' : 'consumption'] + ' instead', el('div', '', '', d));
        const ck = el('button', F + 'display:block;background:none;border:0;padding:4px 0;margin:0;font-size:13px;color:#4c443c;text-decoration:underline;cursor:pointer', 'Something not working? Check this page', d); ck.type = 'button'; ck.onclick = () => end(job(true));
      }
      document.body.appendChild(d); try { d.showModal(); } catch (e) { d.setAttribute('open', ''); d.style.position = 'fixed'; d.style.inset = '0'; d.style.zIndex = '2147483647'; }
    });
  };
  if (!window.__ptJob) {
    if (window.__ptRunning) { alert('The reports are being fetched in this tab. Wait for it to finish. To stop, load the page again.'); return; }
    // repairs made by the administrator, when APT lets the page ask for them; else the ones inside the button
    if (window.__ptFrom && HOST.test(location.hostname)) try { const r = await Promise.race([fetch(window.__ptFrom, { credentials: 'omit', referrerPolicy: 'no-referrer' }).then(x => x.json()), new Promise(x => setTimeout(x, 3000))]); if (r && r.ok && r.tool && r.tool.settings) window.__ptSet = r.tool.settings; } catch (e) {}
    const c = await askBox(); if (!c) return; window.__ptJob = c;
  }

  const JOB = Object.assign({ report: '', fy: '', from: '', to: '', perOffice: true, officeSheets: true, doCons: true, parallel: 6, offices: '', check: false, set: {} }, window.__ptJob || {});
  const SET = JOB.set || {};
  const PATHS = { received: SET.receivedPath || '/budget/fundreceived-report', consumption: SET.consumptionPath || '/budget/fund-consumption-detailed-report' };
  const here = Object.keys(PATHS).find(k => location.pathname.replace(/\/+$/, '').endsWith(PATHS[k].replace(/\/+$/, '')));
  const KIND = here || JOB.report;
  const TITLE = { received: 'Fund Received Report', consumption: 'Fund Consumption Detailed Report' };
  const OFFICE_SHEETS_MAX = 200000, SHEET_ROWS = 1000000;

  // ---------- telling the person what is going on ----------
  const tell = (type, text, more) => { try { window.postMessage(Object.assign({ postalTools: 'page', job: JOB.id || '', report: KIND, type, text }, more || {}), location.origin); } catch (e) {} };
  const banner = (msg, button) => {
    let b = document.getElementById('__pt_banner');
    if (!msg) { if (b) b.remove(); return null; }
    if (!b) {
      b = document.createElement('div'); b.id = '__pt_banner'; b.setAttribute('role', 'status');
      b.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:2147483647;background:#FFCB05;color:#1d1a16;font:600 15px/1.45 Arial,sans-serif;padding:12px 16px;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,.3)';
      document.body.appendChild(b);
    }
    b.textContent = msg;
    if (!button) return null;
    return new Promise(ok => { const k = document.createElement('button'); k.type = 'button'; k.textContent = button; k.style.cssText = 'margin-left:12px;padding:7px 18px;border:0;border-radius:999px;background:#B30000;color:#fff;font:700 14px Arial,sans-serif;cursor:pointer'; k.onclick = () => ok(true); b.appendChild(k); });
  };
  const say = (text, more) => { banner('Postal Tools: ' + text); console.log('Postal Tools: ' + text); tell('progress', text, more); };
  class Stop extends Error {}

  if (window.__ptRunning) { tell('error', 'The tool is already running in this tab. Wait for it to finish.'); return; }
  if (!here) { const t = 'Open the ' + (TITLE[JOB.report] || 'report') + ' page of APT first, then start again.'; banner('Postal Tools: ' + t); setTimeout(() => banner(null), 8000); tell('error', t); return; }
  window.__ptRunning = true;

  const sleep = ms => new Promise(s => setTimeout(s, ms));
  const isObj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  const isPlain = x => isObj(x) && [Object.prototype, null].includes(Object.getPrototypeOf(x));
  const byId = (...ids) => ids.flat().map(i => i && document.getElementById(i)).find(Boolean);
  const until = async (fn, ms) => { const end = Date.now() + ms; for (;;) { const v = fn(); if (v) return v; if (Date.now() > end) return null; await sleep(400); } };

  // ---------- the boxes of the page ----------
  const ownText = n => { if (!n || /^(SELECT|INPUT|TEXTAREA|OPTION)$/.test(n.tagName)) return ''; const c = n.cloneNode(true); c.querySelectorAll('select,input,textarea,option').forEach(x => x.remove()); return c.textContent; };
  const labelOf = el => [el.id, el.name, el.getAttribute('aria-label'), el.getAttribute('placeholder'), el.id && ownText(document.querySelector(`label[for="${CSS.escape(el.id)}"]`)), ownText(el.closest('label')),
    el.previousElementSibling ? ownText(el.previousElementSibling) : el.parentElement && ownText(el.parentElement.previousElementSibling)].filter(Boolean).join(' ').replace(/\s+/g, ' ');
  const words = s => String(s || '').split(/[,;\n]+/).map(x => x.trim()).filter(Boolean);
  function boxes() {
    const selects = [...document.querySelectorAll('select')];
    const fy = byId(words(SET.fyBox), 'finYear', 'financialYear', 'financial_year', 'fy') || selects.find(s => /financial\s*year|fin\.?\s*year|\bf\.?y\b/i.test(labelOf(s))) || selects.find(s => [...s.options].some(o => /^\d{4}\s*-\s*\d{2,4}$/.test(o.textContent.trim())));
    const office = byId(words(SET.officeBox), 'fromOffice', 'office', 'officeId', 'office_id', 'selectedOffice') || selects.find(s => s !== fy && /office/i.test(labelOf(s)));
    const dates = [...document.querySelectorAll('input')].filter(i => !/^(hidden|submit|button|checkbox|radio|file|password)$/i.test(i.type)).filter(i => i.type === 'date' || /date/i.test(labelOf(i)));
    const from = byId(words(SET.fromBox), 'fromDate', 'from_date', 'startDate') || dates.find(i => /from|start/i.test(labelOf(i))) || dates[0];
    const to = byId(words(SET.toBox), 'toDate', 'to_date', 'endDate') || dates.find(i => i !== from && /\bto\b|end|till|upto/i.test(labelOf(i))) || dates.find(i => i !== from);
    return { selects, fy, office, from, to };
  }
  const put = (el, v) => { const p = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(p, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); el.dispatchEvent(new Event('blur', { bubbles: true })); };
  const fyOption = (sel, fy) => { const y = (/(\d{4})/.exec(fy) || [])[1]; return y && [...sel.options].find(o => { const t = o.textContent.trim(), m = /(\d{4})/.exec(t) || /^(\d{4})/.exec(o.value); return o.value && m && m[1] === y; }); };
  const dmy = v => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v || ''); return m ? `${m[3]}-${m[2]}-${m[1]}` : String(v || '').trim().replace(/[\/.]/g, '-'); };
  // the choices made in Postal Tools are put into the page; what the page does not take, the person chooses there
  async function fill(B, dates) {
    if (B.fy && JOB.fy) { const o = fyOption(B.fy, JOB.fy); if (!o) throw new Stop('The financial year ' + JOB.fy + ' is not in the list of the APT page.'); if (B.fy.value !== o.value) { put(B.fy, o.value); await sleep(900); } }
    if (dates) for (const [el, v] of [[B.from, JOB.from], [B.to, JOB.to]]) if (el && v) {
      put(el, el.type === 'date' ? v : dmy(v)); await sleep(250); if (!el.value && el.type !== 'date') { put(el, dmy(v).replace(/-/g, '/')); await sleep(250); }
    }
    const need = () => { const b = boxes(); return [[b.fy, 'Financial Year'], dates && [b.from, 'From Date'], dates && [b.to, 'To Date']].filter(x => x && x[0] && !x[0].value); };
    while (need().length) { const m = need(); m.forEach(([el]) => { if (el.style) el.style.outline = '3px solid #B30000'; }); tell('wait', 'Choose ' + m.map(x => x[1]).join(' and ') + ' on the APT page, then press Continue there.'); await banner('Postal Tools: please choose ' + m.map(x => x[1]).join(' and ') + ' on this page, then press Continue.', 'Continue'); m.forEach(([el]) => { if (el.style) el.style.outline = ''; }); }
  }
  const pageData = () => (self.__next_f || []).map(x => (x && typeof x[1] === 'string' ? x[1] : '')).join('');
  function officeList(sel) {
    const types = new Map(), named = new Map();
    for (const m of pageData().matchAll(/\{[^{}]*"child_office_id"[^{}]*\}/g)) { try { const o = JSON.parse(m[0]), id = String(o.child_office_id); types.set(id, o.office_type_code || null); named.set(id, o.child_office_name || o.office_name || id); } catch (e) {} }
    let L = sel ? [...sel.options].filter(o => o.value && !/^\s*(-+\s*)?(select|all\b)/i.test(o.textContent)).map(o => ({ id: o.value.trim(), name: o.textContent.trim(), type: types.get(o.value.trim()) || null })) : [];
    if (!L.length) L = [...named].map(([id, name]) => ({ id, name, type: types.get(id) }));
    return L;
  }
  function chosen(all) {
    const W = words(JOB.offices).map(x => x.toLowerCase()); if (!W.length) return all;
    const L = all.filter(o => W.some(w => o.id === w || o.name.toLowerCase().includes(w))); if (!L.length) throw new Stop('None of the offices on the APT page has “' + JOB.offices + '” in its name.'); return L;
  }

  // ---------- reading the server's answers (Next.js server action or JSON) ----------
  function decodeFlight(buf) {
    const b = new Uint8Array(buf), dec = new TextDecoder(), rows = {}; let i = 0;
    while (i < b.length) {
      const c = b.indexOf(58, i); if (c < 0) break; const id = dec.decode(b.subarray(i, c)).trim();
      if (b[c + 1] === 84) { const comma = b.indexOf(44, c), len = parseInt(dec.decode(b.subarray(c + 2, comma)), 16); rows[id] = dec.decode(b.subarray(comma + 1, comma + 1 + len)); i = comma + 1 + len; continue; }
      let nl = b.indexOf(10, c); if (nl < 0) nl = b.length; const raw = dec.decode(b.subarray(c + 1, nl)); i = nl + 1;
      try { rows[id] = JSON.parse(raw); } catch (e) { rows[id] = { __raw: raw }; }
    }
    const resolve = (v, depth = 0) => {
      if (depth > 50) return v;
      if (typeof v === 'string' && v[0] === '$') { if (v[1] === '$') return v.slice(1); if (v === '$undefined' || v === '$NaN') return null; if (v[1] === 'D') return v.slice(2); if (v[1] === 'n') return Number(v.slice(2)); const m = v.match(/^\$@?([0-9a-f]+)$/); return m && m[1] in rows ? resolve(rows[m[1]], depth + 1) : v; }
      if (Array.isArray(v)) return v.map(x => resolve(x, depth + 1));
      if (v && typeof v === 'object') { if ('__raw' in v) throw new Error('Server error: ' + v.__raw.slice(0, 200)); const o = {}; for (const k in v) o[k] = resolve(v[k], depth + 1); return o; }
      return v;
    };
    const root = rows['0']; if (root === undefined) throw new Error('Unexpected answer (no row 0)'); return resolve(Array.isArray(root) ? root[0] : root.a);
  }
  const SIGNED_OUT = 'Signed out of APT. Sign in again and start once more.';
  async function parse(r) {
    const ct = (r.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('text/x-component')) return decodeFlight(await r.arrayBuffer()); if (ct.includes('json')) return r.json(); if (ct.includes('text/html')) throw new Stop(SIGNED_OUT);
    const t = await r.text(); try { return JSON.parse(t); } catch (e) { throw new Error('Unexpected answer (' + (ct || 'no content type') + ')'); }
  }
  async function tries(fn) { let last; for (let n = 1; n <= 3; n++) { try { return await fn(); } catch (e) { last = e; if (e instanceof Stop) break; await sleep(600 * n); } } throw last; }
  let signedOut = false;
  async function pool(items, n, fn) { let next = 0; await Promise.all(Array.from({ length: Math.max(1, Math.min(n, items.length)) }, async () => { while (next < items.length && !signedOut) { const k = next++; await fn(items[k], k); } })); }
  function longest(v) { let best = null; const visit = (x, d) => { if (d > 8 || x == null || typeof x !== 'object') return; if (Array.isArray(x)) { if (x.length && x.every(isObj)) { if (!best || x.length > best.length) best = x; return; } x.forEach(y => visit(y, d + 1)); } else for (const k in x) visit(x[k], d + 1); }; visit(v, 0); return best; }
  // one flat row for each record; inner lists (HOA → bills) become one row for each inner record
  function flatten(rows) {
    const out = [], simple = v => v.every(x => x == null || typeof x !== 'object') ? v.join(', ') : JSON.stringify(v);
    const flat1 = (o, pre, into) => { for (const [k, v] of Object.entries(o)) { if (isObj(v)) flat1(v, pre + k + '.', into); else into[pre + k] = Array.isArray(v) ? simple(v) : v; } };
    const walk = (o, base, pre) => { const flat = { ...base }; let kids = null, kk = ''; for (const [k, v] of Object.entries(o)) { const key = pre && k in base ? pre + k : k; if (!kids && Array.isArray(v) && v.length && v.every(isObj)) { kids = v; kk = key; } else if (isObj(v)) flat1(v, key + '.', flat); else flat[key] = Array.isArray(v) ? simple(v) : v; } if (kids) for (const c of kids) walk(c, flat, kk + '.'); else out.push(flat); };
    for (const r of rows) if (isObj(r)) walk(r, {}, ''); return out;
  }
  const extract = res => flatten((Array.isArray(res) ? (res.every(isObj) ? res : longest(res)) : isObj(res) && Array.isArray(res.data) && res.data.every(isObj) ? res.data : longest(res)) || []);
  const note = res => { const m = isObj(res) ? res.error || res.message || '' : ''; return typeof m === 'string' ? m : JSON.stringify(m); };

  // ---------- Excel (.xlsx), made here ----------
  const LABELS = Object.assign({
    financial_year: 'Year', office_id: 'Office ID', office_name: 'Office Name', hoa: 'HOA', hoa_description: 'HOA Description', allocation_type: 'Allocation Type', allotted_budget: 'Allotted Budget (A)', reallotted_budget: 'Reallotted Budget (B)',
    distributed_budget: 'Distributed Budget (C)', transferred_budget: 'Transferred Budget (D)', surrendered_budget: 'Surrendered Budget', re_appropriation_received: 'Re-Appropriation Receipt (E)', re_appropriation_transferred: 'Re-Appropriation Transferred (F)',
    reserved_budget: 'Reserved Budget (G)', consumed_budget: 'Consumed Budget (H)', consumable_budget: 'Consumable Budget (I)', liability_amount: 'Liability (J)', approver_remarks: 'Approver Remarks', _sel_office_id: 'Selected Office ID', _sel_office_name: 'Selected Office' }, KIND === 'consumption' ? { allotted_budget: 'Allotted Budget', reallotted_budget: 'Reallotted Budget', distributed_budget: 'Distributed Budget', transferred_budget: 'Transferred Budget', re_appropriation_received: 'Re-Appropriation Receipt', re_appropriation_transferred: 'Re-Appropriation Transferred', reserved_budget: 'Reserved Budget', consumed_budget: 'Consumed Budget', consumable_budget: 'Consumable Budget', liability_amount: 'Liability' } : {}, SET.headings || {});
  const ORDER = Object.keys(LABELS);
  const esc = s => String(s == null ? '' : s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c])).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
  const pretty = k => String(k).replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_.]+/g, ' ').trim().replace(/\b[a-z]/g, c => c.toUpperCase()).replace(/\b(Hoa|Id|Fy|Ddo|Pao|Ho|Do|Ro|Co|Gst|Gstin|Pan|Utr|Ifsc)\b/g, m => m.toUpperCase());
  const labelFor = k => LABELS[k] || pretty(k);
  const keysFor = rows => { const ks = [], seen = new Set(); for (const r of rows) for (const k of Object.keys(r)) if (!seen.has(k)) { seen.add(k); ks.push(k); } if (KIND !== 'received') return ks; return ORDER.filter(k => seen.has(k)).concat(ks.filter(k => !ORDER.includes(k))); };
  const isTextKey = k => /(^|[_.])(id|code|no|num|number|year|fy|hoa|pan|gstin|ifsc|utr|account)$/i.test(k) || /[a-z](Id|Code|No|Number|Year)$/.test(k);
  const pad = n => String(n).padStart(2, '0');
  const excelDate = s => {
    let y, mo, d, h = 0, mi = 0, se = 0, m;
    if ((m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?(Z|[+-]\d{2}:?\d{2})?$/.exec(s))) { if (m[7]) { const t = new Date(s.replace(' ', 'T')); if (isNaN(t)) return null; [y, mo, d, h, mi, se] = [t.getFullYear(), t.getMonth() + 1, t.getDate(), t.getHours(), t.getMinutes(), t.getSeconds()]; } else [y, mo, d, h, mi, se] = [+m[1], +m[2], +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)]; }
    else if ((m = /^(\d{2})[\/-](\d{2})[\/-](\d{4})(?: (\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(s))) [d, mo, y, h, mi, se] = [+m[1], +m[2], +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)]; else return null;
    if (y < 1900 || mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || se > 59) return null; return { iso: `${y}-${pad(mo)}-${pad(d)}T${pad(h)}:${pad(mi)}:${pad(se)}.000`, time: !!(h || mi || se) };
  };
  const textCell = (s, style) => `<c t="inlineStr"${style ? ` s="${style}"` : ''}><is><t xml:space="preserve">${esc(String(s).slice(0, 32767))}</t></is></c>`;
  const cell = (k, v) => {
    if (v && typeof v === 'object') v = JSON.stringify(v); const s = v == null ? '' : String(v).trim(); if (s === '') return '<c/>';
    if (!isTextKey(k)) { if (/^-?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s) && !/^-?0\d/.test(s) && s.replace(/\D/g, '').length <= 15) return `<c><v>${Number(s)}</v></c>`; const d = excelDate(s); if (d) return `<c s="${d.time ? 3 : 2}"><v>${(Date.parse(d.iso + 'Z') - Date.UTC(1899, 11, 30)) / 86400000}</v></c>`; }
    return textCell(s);
  };
  const used = new Set();
  const sheetName = n => { const base = String(n).replace(/[\[\]:*?\/\\]/g, ' ').replace(/^'+|'+$/g, '').replace(/\s+/g, ' ').trim().slice(0, 31) || 'Sheet'; let name = base, i = 2; while (used.has(name.toLowerCase())) { const suf = ' (' + i++ + ')'; name = base.slice(0, 31 - suf.length) + suf; } used.add(name.toLowerCase()); return name; };
  const sheet = (name, rows, keys, lab) => ({ name: sheetName(name), rows, keys, lab: lab || labelFor });
  function* sheetXml({ rows, keys, lab }) {
    yield '<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
      `<sheetFormatPr defaultRowHeight="15"/><cols><col min="1" max="${Math.max(keys.length, 1)}" width="20" customWidth="1"/></cols><sheetData><row>${keys.map(k => textCell(lab(k), 1)).join('')}</row>`;
    let buf = ''; for (const r of rows) { buf += `<row>${keys.map(k => cell(k, r[k])).join('')}</row>`; if (buf.length > 1000000) { yield buf; buf = ''; } } yield buf + '</sheetData></worksheet>';
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  async function deflate(chunks) {
    const cs = new CompressionStream('deflate-raw'), w = cs.writable.getWriter(), enc = new TextEncoder(), packed = new Response(cs.readable).blob(); let crc = 0xFFFFFFFF, size = 0;
    for (const t of chunks) { const b = enc.encode(t); for (let i = 0; i < b.length; i++) crc = crcTable[(crc ^ b[i]) & 255] ^ (crc >>> 8); size += b.length; await w.ready; w.write(b); } await w.close(); return { data: await packed, crc: (crc ^ 0xFFFFFFFF) >>> 0, size };
  }
  async function zip(files) {
    const parts = [], dir = [], enc = new TextEncoder(), rec = (...f) => { const o = []; for (const [v, n] of f) for (let i = 0; i < n; i++) o.push(Math.floor(v / 256 ** i) % 256); return new Uint8Array(o); }; let offset = 0;
    for (const [path, chunks] of files) { const name = enc.encode(path), f = await deflate(chunks), common = [[20, 2], [0, 2], [8, 2], [0, 2], [33, 2], [f.crc, 4], [f.data.size, 4], [f.size, 4], [name.length, 2], [0, 2]], head = rec([0x04034b50, 4], ...common); parts.push(head, name, f.data); dir.push(rec([0x02014b50, 4], [20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]), name); offset += head.length + name.length + f.data.size; }
    const ds = dir.reduce((n, x) => n + x.length, 0); return new Blob([...parts, ...dir, rec([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [ds, 4], [offset, 4], [0, 2])], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  const book = sheets => {
    const X = '<?xml version="1.0" encoding="UTF-8"?>', NS = 'http://schemas.openxmlformats.org/', REL = NS + 'officeDocument/2006/relationships', CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml.', list = fn => sheets.map((s, i) => fn(s, i + 1)).join('');
    return zip([
      ['[Content_Types].xml', [X + `<Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${CT}sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${CT}styles+xml"/>` + list((s, i) => `<Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="${CT}worksheet+xml"/>`) + '</Types>']],
      ['_rels/.rels', [X + `<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`]],
      ['xl/workbook.xml', [X + `<workbook xmlns="${NS}spreadsheetml/2006/main" xmlns:r="${REL}"><sheets>` + list((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i}" r:id="rId${i}"/>`) + '</sheets></workbook>']],
      ['xl/_rels/workbook.xml.rels', [X + `<Relationships xmlns="${NS}package/2006/relationships">` + list((s, i) => `<Relationship Id="rId${i}" Type="${REL}/worksheet" Target="worksheets/sheet${i}.xml"/>`) + `<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`]],
      ['xl/styles.xml', [X + `<styleSheet xmlns="${NS}spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="dd\\-mm\\-yyyy"/><numFmt numFmtId="165" formatCode="dd\\-mm\\-yyyy hh:mm"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDDEBF7"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="4"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf numFmtId="164" applyNumberFormat="1"/><xf numFmtId="165" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`]],
      ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)])]);
  };
  const saved = [];
  const save = async (name, blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = String(name).replace(/[\\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180) + '.xlsx'; document.body.appendChild(a); a.click(); a.remove(); saved.push(a.download); setTimeout(() => URL.revokeObjectURL(a.href), 60000); await sleep(250); };

  // ---------- Fund Received Report: the page's own two server actions ----------
  async function received(B, offices, check) {
    const IDS = { cur: '', doc: '' }, FN = { cur: SET.actionOffice || 'getCurrentOfficeBudgetReport', doc: SET.actionConsolidated || 'getDOConsolidationBudgetReport' };
    const urls = [...new Set([...document.scripts].map(s => s.src).concat(performance.getEntriesByType('resource').map(e => e.name)).filter(u => /\/_next\/static\/chunks\/.+\.js/.test(u)))];
    await Promise.all(urls.map(async u => { try { const t = await (await fetch(u)).text(); for (const k in FN) { const m = t.match(new RegExp('createServerReference\\)\\("([0-9a-f]{20,})"[^)]*"' + FN[k].replace(/\W/g, '') + '"')); if (m) IDS[k] = m[1]; } } catch (e) {} }));
    if (!IDS.cur) IDS.cur = SET.idOffice || ''; if (!IDS.doc) IDS.doc = SET.idConsolidated || '';
    if (check) return { request: IDS.cur ? 'found' : 'not found', consolidated: IDS.doc ? 'found' : 'not found' };
    if (!IDS.cur) throw new Stop('The report request was not found on the APT page; APT may have changed. Ask the administrator to repair the tool.');
    const FY = parseInt((/\d{4}/.exec(B.fy.value) || /\d{4}/.exec(B.fy.options[B.fy.selectedIndex].textContent) || [])[0], 10); if (!FY) throw new Stop('The financial year could not be read from the APT page.');
    const act = (id, args) => tries(async () => { const r = await fetch(location.pathname, { method: 'POST', credentials: 'include', headers: { Accept: 'text/x-component', 'Next-Action': id, 'Content-Type': 'text/plain;charset=UTF-8' }, body: JSON.stringify(args) }); if (r.status === 401 || r.status === 403) throw new Stop(SIGNED_OUT); if (!r.ok) throw new Error('HTTP ' + r.status); if (!(r.headers.get('content-type') || '').includes('text/x-component')) throw new Stop(SIGNED_OUT); return decodeFlight(await r.arrayBuffer()); });
    const R = offices.map(o => ({ ...o, rows: [], doRows: [], status: '', doStatus: '' })), wantDO = o => JOB.doCons && IDS.doc && (o.type === 'PDN' || o.type === 'RDN'), jobs = []; for (const r of R) { jobs.push([r, 'rows', 'status']); if (wantDO(r)) jobs.push([r, 'doRows', 'doStatus']); }
    let done = 0; await pool(jobs, +JOB.parallel || 6, async ([r, key, sk]) => { try { const res = key === 'rows' ? await act(IDS.cur, ['current-office', FY, r.id]) : await act(IDS.doc, [FY, r.id]); if (isObj(res) && res.error) r[sk] = 'Error: ' + note(res); else { const L = extract(res); if (L.length) { r[key] = L; r[sk] = 'OK'; } else r[sk] = 'No data' + (note(res) ? ' (' + note(res) + ')' : ''); } } catch (e) { r[sk] = 'Failed: ' + e.message; if (e instanceof Stop) signedOut = true; } done++; say(done + ' of ' + jobs.length + ' reports fetched…', { at: done, of: jobs.length }); });
    if (signedOut) throw new Stop(SIGNED_OUT); return R;
  }

  // ---------- Fund Consumption Detailed Report: learns the page's request from one Submit, then asks for every office ----------
  async function consumption(B, offices, all) {
    const ids = new Set(all.map(o => o.id)), nameOf = id => (all.find(o => o.id === id) || { name: id }).name, REAL = window.__ptRealFetch || window.fetch; window.__ptRealFetch = REAL; let rec = null, seen = [];
    const snapshot = (input, init) => {
      init = init || {}; const isReq = typeof Request !== 'undefined' && input instanceof Request, url = new URL(isReq ? input.url : input == null || input === '' ? location.href : String(input), location.href);
      if (url.origin !== location.origin && !/\.indiapost\.gov\.in$/.test(url.hostname)) return null; if (/\/_next\/static\/|\.(js|css|png|jpe?g|svg|gif|woff2?|ttf|ico|map)$/i.test(url.pathname)) return null;
      const method = String(init.method || (isReq ? input.method : 'GET')).toUpperCase(), headers = {}; new Headers(init.headers || (isReq ? input.headers : undefined)).forEach((v, k) => { headers[k] = v; }); const b = init.body; let kind = 'none', body = null;
      if (typeof b === 'string') { try { body = JSON.parse(b); kind = 'json'; } catch (e) { body = b; kind = 'text'; } } else if (b instanceof FormData) { kind = 'form'; body = [...b.entries()].map(([k, v]) => { if (typeof v !== 'string') return [k, v, 'blob']; try { return [k, JSON.parse(v), 'json']; } catch (e) { return [k, v, 'str']; } }); } else if (b instanceof URLSearchParams) { kind = 'urlenc'; body = Object.fromEntries(b); } else if (b != null) return null;
      return { url: url.origin + url.pathname, query: Object.fromEntries(url.searchParams), method, headers, kind, body };
    };
    const tplOf = s => ({ q: s.query, b: s.body }), isOffice = v => (typeof v === 'string' || typeof v === 'number') && ids.has(String(v).trim());
    const paths1 = (v, pred, path = [], out = []) => { if (Array.isArray(v)) v.forEach((x, i) => paths1(x, pred, path.concat(i), out)); else if (isPlain(v)) for (const k in v) paths1(v[k], pred, path.concat(k), out); else if (pred(v)) out.push(path); return out; }, getP = (o, p) => p.reduce((x, k) => x == null ? x : x[k], o), setP = (o, p, v) => { getP(o, p.slice(0, -1))[p[p.length - 1]] = v; };
    const hook = function (input, init) { const p = REAL.apply(window, arguments); if (rec) { try { const snap = snapshot(input, init); if (snap) { const e = { snap, rows: -1, done: false, at: Date.now() }; rec.push(e); p.then(r => parse(r.clone())).then(d => { e.rows = extract(d).length; }, () => {}).finally(() => { e.done = true; }); } } catch (x) {} } return p; };
    const submit = () => { const txt = b => (b.textContent || b.value || '').replace(/\s+/g, ' ').trim(), L = [...document.querySelectorAll('button, input[type=submit], input[type=button]')].filter(b => !b.disabled && b.offsetParent !== null && !b.closest('#__pt_banner')), W = words(SET.submitText).map(x => x.toLowerCase()); return L.find(b => W.includes(txt(b).toLowerCase())) || L.find(b => /^(submit|search|get\s*(the\s*)?report|view(\s*report)?|show(\s*report)?|generate(\s*report)?|go)$/i.test(txt(b))) || L.find(b => /submit|get report|view report|search/i.test(txt(b)) && !/excel|pdf|export|download|print|reset|clear/i.test(txt(b))); };
    const wait = async ms => { let end = Date.now() + ms, n = -1, calm = Date.now(); while (Date.now() < end) { await sleep(300); if (rec.length !== n) { n = rec.length; calm = Date.now(); } const c = rec.filter(e => paths1(tplOf(e.snap), isOffice).length); if (!c.length) continue; end = Math.max(end, c[0].at + 180000); if (c.every(e => e.done) && Date.now() - calm > 1200) return c.reduce((a, b) => b.rows > a.rows ? b : a); } return null; };
    const learn = async (id, ask) => {
      if (B.office && id != null && B.office.value !== id) { put(B.office, id); await sleep(1500); } rec = [];
      try { const btn = submit(); if (btn) { say('reading the report once' + (id != null ? ' for ' + nameOf(id) : '') + '…'); btn.click(); const got = await wait(15000); if (got) return got; } tell('wait', 'Press the Submit button on the APT page once.'); banner('Postal Tools: please press the Submit button of this page once' + ask + '.'); return await wait(180000); } finally { seen = rec; rec = null; } };
    try {
      window.fetch = hook; const start = B.office && ids.has(B.office.value) ? B.office.value : offices[0].id, first = await learn(B.office ? start : null, B.office ? '' : ' (pick any one office first)');
      if (!first) { console.log('Postal Tools: requests seen after Submit', seen.map(e => e.snap.method + ' ' + e.snap.url)); throw new Stop('The report request was not seen after Submit. See whether the report opens when you press Submit yourself; if it does, ask the administrator to repair the tool.'); }
      const snap = first.snap, tpl = tplOf(snap); let P = paths1(tpl, isOffice); const found = [...new Set(P.map(p => String(getP(tpl, p)).trim()))], sample = found.length === 1 ? found[0] : B.office && found.includes(B.office.value) ? B.office.value : null; if (!sample) throw new Stop('The report request carries more than one office, so the tool cannot tell which to change. Ask the administrator to repair the tool.');
      P = P.filter(p => String(getP(tpl, p)).trim() === sample);
      if (P.length > 1 && all.length > 1) { const other = all.find(o => o.id !== sample).id, two = await learn(B.office ? other : null, B.office ? '' : ' (pick a different office first)'); if (two && two.snap.url === snap.url && (two.snap.headers['next-action'] || '') === (snap.headers['next-action'] || '')) { const t2 = tplOf(two.snap), keep = P.filter(p => { const v = getP(t2, p); return isOffice(v) && String(v).trim() !== sample; }); if (keep.length) P = keep; } }
      window.fetch = REAL;
      const build = t => { const url = new URL(snap.url); for (const [k, v] of Object.entries(t.q)) url.searchParams.set(k, v); let body; if (snap.kind === 'json') body = JSON.stringify(t.b); else if (snap.kind === 'text') body = t.b; else if (snap.kind === 'form') { body = new FormData(); for (const [k, v, ty] of t.b) body.append(k, ty === 'json' ? JSON.stringify(v) : v); } else if (snap.kind === 'urlenc') body = new URLSearchParams(t.b); const headers = { ...snap.headers }; delete headers['content-length']; if (snap.kind === 'form') delete headers['content-type']; return [url.toString(), { method: snap.method, credentials: 'include', headers, body: snap.method === 'GET' || snap.method === 'HEAD' ? undefined : body }]; };
      const R = offices.map(o => ({ ...o, rows: [], status: '' })); let done = 0;
      await pool(R, +JOB.parallel || 6, async r => { try { const res = await tries(async () => { const t = structuredClone(tpl); for (const p of P) setP(t, p, typeof getP(t, p) === 'number' ? Number(r.id) : r.id); const [u, i] = build(t), a = await REAL.call(window, u, i); if (a.status === 401 || a.status === 403) throw new Stop(SIGNED_OUT); if (!a.ok) throw new Error('HTTP ' + a.status); return parse(a); }), rows = extract(res); if (rows.length) { r.rows = rows; r.status = 'OK'; } else r.status = (isObj(res) && res.error ? 'Error: ' : 'No data') + (isObj(res) && res.error ? note(res) : note(res) ? ' (' + note(res) + ')' : ''); } catch (e) { r.status = 'Failed: ' + e.message; if (e instanceof Stop) signedOut = true; } done++; say(done + ' of ' + R.length + ' offices fetched…', { at: done, of: R.length }); });
      if (signedOut) throw new Stop(SIGNED_OUT); return R;
    } finally { if (window.fetch === hook) window.fetch = REAL; }
  }

  // ---------- the work ----------
  let keepBanner = 0;
  try {
    say('opening the ' + TITLE[KIND] + '…'); const t0 = performance.now(), isC = KIND === 'consumption';
    const B0 = await until(() => { const b = boxes(); return b.fy && officeList(b.office).length ? b : null; }, 45000) || boxes(); if (!B0.fy && !B0.selects.length) throw new Stop('The boxes of the report were not found. Sign in to APT, wait until the page is complete, and start again.');
    const all = officeList(B0.office);
    if (JOB.check) { const c = { 'Report page': 'opened', 'Financial Year box': B0.fy ? 'found' : 'not found', 'Office list': all.length ? all.length + ' offices' : 'not found' }; if (isC) { c['From Date box'] = B0.from ? 'found' : 'not found'; c['To Date box'] = B0.to ? 'found' : 'not found'; c['Submit button'] = [...document.querySelectorAll('button,input[type=submit]')].some(b => /submit|search|report|go/i.test(b.textContent || b.value || '')) ? 'found' : 'not found'; } else { const r = await received(B0, all, true); c['Report request'] = r.request; c['Consolidated request (DO + HO)'] = r.consolidated; } const bad = Object.keys(c).filter(k => c[k] === 'not found'); banner('Postal Tools: check finished. ' + (bad.length ? 'Not found: ' + bad.join(', ') + '.' : 'Everything was found.')); keepBanner = 8000; tell('checked', bad.length ? 'Not found: ' + bad.join(', ') : 'Everything was found.', { result: c }); return; }
    if (!all.length) throw new Stop('The office list is empty. Wait until the APT page is complete, or sign in again, and start once more.');
    await fill(B0, isC); const B = boxes(), offices = chosen(officeList(B.office).length ? officeList(B.office) : all), yr = B.fy ? (B.fy.options[B.fy.selectedIndex] || {}).textContent.trim() : JOB.fy, FYT = /^\d{4}$/.test(yr) ? yr + '-' + pad((+yr + 1) % 100) : yr, PERIOD = [FYT && (/^fy/i.test(FYT) ? FYT : 'FY ' + FYT), isC && B.from && B.to && `${dmy(B.from.value)} to ${dmy(B.to.value)}`].filter(Boolean).join(' ');
    say(offices.length + ' offices, ' + PERIOD + '…', { at: 0, of: offices.length });
    const R = isC ? await consumption(B, offices, all) : await received(B, offices), D = R.filter(r => r.rows.length), DO = R.filter(r => (r.doRows || []).length), failed = R.filter(r => /^(Failed|Error)/.test(r.status) || /^(Failed|Error)/.test(r.doStatus || ''));
    if (!D.length) { console.table(R.map(r => ({ office: r.name, status: r.status }))); throw new Stop('No office gave data for ' + PERIOD + (failed.length ? ' (' + failed[0].status + ')' : '') + '.'); }
    say('making the Excel files…');
    if (JOB.perOffice) { for (const r of D) { used.clear(); await save(`${TITLE[KIND]} - ${r.name} - ${PERIOD}`, await book([sheet(r.name, r.rows, keysFor(r.rows))])); } for (const r of DO) { used.clear(); await save(`DO Consolidated Report - ${r.name} - ${PERIOD}`, await book([sheet(r.name, r.doRows, keysFor(r.doRows))])); } }
    used.clear(); const total = D.reduce((n, r) => n + r.rows.length, 0), lines = function* (L, key, from, to) { let i = 0; for (const r of L) for (const x of r[key]) { if (i >= to) return; if (i++ >= from) yield isC ? { _sel_office_id: r.id, _sel_office_name: r.name, ...x } : x; } }, sheets = [], K = keysFor(lines(D, 'rows', 0, total));
    for (let f = 0; f < total; f += SHEET_ROWS) sheets.push(sheet('All Offices', { [Symbol.iterator]: () => lines(D, 'rows', f, f + SHEET_ROWS) }, K));
    if (DO.length) { const L = DO.flatMap(r => r.doRows); sheets.push(sheet('DO Consolidated', L, keysFor(L))); }
    const SL = { office_id: 'Office ID', office_name: 'Office Name', rows: 'Rows', status: 'Status', do_rows: 'DO Consolidated Rows', do_status: 'DO Consolidated Status' }; sheets.push(sheet('Status', R.map(r => ({ office_id: r.id, office_name: r.name, rows: r.rows.length, status: r.status, do_rows: (r.doRows || []).length, do_status: r.doStatus || '' })), Object.keys(SL).slice(0, isC || !DO.length ? 4 : 6), k => SL[k]));
    if (JOB.officeSheets && total <= OFFICE_SHEETS_MAX) for (const r of D) sheets.push(sheet(r.name, r.rows, keysFor(r.rows)));
    say('making the consolidated file (' + total.toLocaleString('en-IN') + ' rows). Please keep this tab open…'); await save(`${TITLE[KIND]} - Consolidated - All Offices - ${PERIOD}`, await book(sheets));
    const sum = `${TITLE[KIND]}, ${PERIOD}: ${D.length} of ${offices.length} offices had data, ${total.toLocaleString('en-IN')} rows, ${saved.length} Excel ${saved.length > 1 ? 'files' : 'file'} saved in ${Math.max(1, Math.round((performance.now() - t0) / 1000))} seconds.` + (failed.length ? ` ${failed.length} ${failed.length > 1 ? 'offices' : 'office'} could not be read; see the Status sheet.` : '');
    banner('Postal Tools: ' + sum); keepBanner = 15000; console.log(sum); tell('done', sum, { files: saved.slice(-400), offices: offices.length, withData: D.length, rows: total, failed: failed.slice(0, 40).map(r => r.name + ': ' + r.status) });
  } catch (e) {
    if (!(e instanceof Stop)) console.error(e); const t = (e && e.message) || String(e); banner('Postal Tools: ' + t); keepBanner = 15000; tell('error', t);
  } finally { window.__ptRunning = false; delete window.__ptJob; const b = document.getElementById('__pt_banner'); if (JOB.book && b) banner(b.textContent, 'Close').then(() => banner(null)); else setTimeout(() => banner(null), keepBanner); }
})();
