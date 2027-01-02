// In the APT tab: passes the tool's messages on to the add-on.
if (!window.__ptRelay) { window.__ptRelay = true; window.addEventListener('message', e => { const m = e.data; if (e.source === window && e.origin === location.origin && m && m.postalTools === 'page') chrome.runtime.sendMessage(m).catch(() => {}); }); }
