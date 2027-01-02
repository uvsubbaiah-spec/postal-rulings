// On the Postal Tools page: lets the page know that the add-on is there, and carries its buttons to the add-on.
(() => {
  const V = chrome.runtime.getManifest().version, mark = () => { if (document.documentElement) document.documentElement.setAttribute('data-postal-tools', V); };
  mark(); document.addEventListener('DOMContentLoaded', mark);
  const out = m => window.postMessage(Object.assign({ postalTools: 'addon' }, m), location.origin);
  chrome.runtime.onMessage.addListener(m => { if (m && m.postalTools === 'addon') out(m); });
  window.addEventListener('message', e => { const m = e.data; if (e.source !== window || e.origin !== location.origin || !m || m.postalTools !== 'site' || !/^(hello|start|continue|stop)$/.test(m.ask)) return; try { chrome.runtime.sendMessage({ ask: m.ask, reports: m.reports, opt: m.opt }).then(r => out(Object.assign({ type: 'answer', ask: m.ask }, r || {})), () => out({ type: 'gone' })); } catch (x) { out({ type: 'gone' }); } });
})();
