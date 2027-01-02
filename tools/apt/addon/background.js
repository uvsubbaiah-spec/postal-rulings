// Postal Tools add-on: opens the report page of APT in a tab, starts the tool there, and passes its messages back.
// It acts only when the person presses a button in Postal Tools, and only on app.indiapost.gov.in.
'use strict';
const APT = 'https://app.indiapost.gov.in', PATHS = { received: '/budget/fundreceived-report', consumption: '/budget/fund-consumption-detailed-report' };
let run = null;   // { id, todo: [report…], now, opt, tab, from, state, text, files }
const load = async () => { if (!run) run = (await chrome.storage.session.get('run')).run || null; return run; };
const keep = () => chrome.storage.session.set({ run });
const clean = s => String(s == null ? '' : s).slice(0, 300);
function pathOf(r) { const p = run && run.opt.set && run.opt.set[r + 'Path']; return /^\/[\w\/-]{3,120}$/.test(p || '') ? p : PATHS[r]; }
const tell = o => { const m = Object.assign({ postalTools: 'addon' }, o); if (run && run.from) chrome.tabs.sendMessage(run.from, m).catch(() => {}); chrome.runtime.sendMessage(m).catch(() => {}); };
function state(s, text, more) { if (!run) return; run.state = s; run.text = text; keep(); tell(Object.assign({ type: s, text, report: run.now, left: run.todo.length }, more || {})); }

async function openNext() {
  if (!run) return; run.now = run.todo.shift(); if (!run.now) { const f = run.files || []; state('finished', run.opt.check ? 'The check is finished.' : 'Finished. ' + f.length + (f.length === 1 ? ' Excel file is' : ' Excel files are') + ' in your Downloads folder.', { files: f }); run = null; keep(); return; }
  run.started = false; state('opening', 'Opening the report page of APT…'); const url = APT + pathOf(run.now);
  try { if (!run.tab) throw 0; await chrome.tabs.get(run.tab); await chrome.tabs.update(run.tab, { url, active: true }); }
  catch (e) { const t = await chrome.tabs.create({ url, active: true }); run.tab = t.id; } keep(); setTimeout(look, 2500);
}
// starts the tool as soon as the report page is there; anything else is most likely the sign-in page
async function look() {
  await load(); if (!run || !run.now || run.started) return; let t; try { t = await chrome.tabs.get(run.tab); } catch (e) { state('error', 'The APT tab was closed.'); run = null; return keep(); } if (t.status !== 'complete') return;
  let u; try { u = new URL(t.url); } catch (e) { return; }
  if (u.origin !== APT || !u.pathname.replace(/\/+$/, '').endsWith(pathOf(run.now))) { if (run.state !== 'signin') state('signin', 'Sign in to APT in the tab that was opened. Then press Continue here.'); return; }
  run.started = true; keep(); const job = Object.assign({}, run.opt, { id: run.id, report: run.now });
  try { await chrome.scripting.executeScript({ target: { tabId: run.tab }, files: ['relay.js'] }); await chrome.scripting.executeScript({ target: { tabId: run.tab }, world: 'MAIN', func: j => { window.__ptJob = j; }, args: [job] }); await chrome.scripting.executeScript({ target: { tabId: run.tab }, world: 'MAIN', files: ['apt-fund-reports.js'] }); state('progress', 'The tool is working in the APT tab…'); }
  catch (e) { run.started = false; state('error', 'The tool could not start in the APT tab: ' + clean(e && e.message)); }
}
chrome.tabs.onUpdated.addListener((id, c) => { if (c.status === 'complete') load().then(() => { if (run && run.tab === id) { if (run.started) { run.started = false; if (run.state === 'progress' || run.state === 'wait') { state('error', 'The APT page was loaded again before the work was finished. Press Continue to start this report once more.'); return; } } setTimeout(look, 900); } }); });
chrome.tabs.onRemoved.addListener(id => { load().then(() => { if (run && run.tab === id) { state('error', 'The APT tab was closed before the work was finished.'); run = null; keep(); } }); });

function begin(o, from) {
  const todo = [].concat(o.reports || []).filter(r => PATHS[r]), p = o.opt || {}, set = {}; if (!todo.length) return { ok: false, text: 'Choose a report.' };
  if (p.set && typeof p.set === 'object') for (const k of Object.keys(p.set).slice(0, 40)) { const v = p.set[k]; if (k === 'headings' && v && typeof v === 'object') { set.headings = {}; for (const h of Object.keys(v).slice(0, 80)) set.headings[clean(h)] = clean(v[h]); } else if (typeof v === 'string') set[k] = clean(v); }
  run = { id: String(Date.now()), todo, now: '', from, files: [], tab: run && run.tab, opt: { fy: clean(p.fy), from: clean(p.from), to: clean(p.to), offices: clean(p.offices), perOffice: !!p.perOffice, officeSheets: !!p.officeSheets, doCons: p.doCons !== false, parallel: Math.max(1, Math.min(8, +p.parallel || 6)), check: !!p.check, set } }; openNext(); return { ok: true };
}
chrome.runtime.onMessage.addListener((m, who, back) => {
  if (!m || who.id !== chrome.runtime.id) return; const tab = who.tab && who.tab.id, V = chrome.runtime.getManifest().version;
  load().then(() => {
    if (m.postalTools === 'page') {          // from the tool in the APT tab
      if (!run || tab !== run.tab || (m.job && m.job !== run.id)) return; const more = { at: m.at, of: m.of, rows: m.rows, result: m.result, failed: m.failed };
      if (m.type === 'done' || m.type === 'checked') { run.files = (run.files || []).concat(m.files || []); state(m.type, clean(m.text), Object.assign(more, { files: m.files })); setTimeout(openNext, 1500); } else if (m.type === 'error') { state('error', clean(m.text)); run.started = true; keep(); } else state(m.type === 'wait' ? 'wait' : 'progress', clean(m.text), more); return;
    }
    if (m.ask === 'hello') back({ version: V, run: run && { state: run.state, text: run.text, report: run.now } });
    else if (m.ask === 'start') back(begin(m, tab));
    else if (m.ask === 'continue') { if (!run) return back({ ok: false, text: 'Nothing is waiting.' }); if (tab && tab !== run.tab) run.from = tab; if (run.now) { run.todo.unshift(run.now); } openNext(); back({ ok: true }); }
    else if (m.ask === 'stop') { if (run && run.tab && run.started) chrome.tabs.reload(run.tab).catch(() => {}); if (run) { run.started = false; state('stopped', 'Stopped.'); } run = null; keep(); back({ ok: true }); }
    else back({ ok: false });
  }); return true;
});
