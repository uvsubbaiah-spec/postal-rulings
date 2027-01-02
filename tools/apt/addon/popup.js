document.getElementById('v').textContent = 'Version ' + chrome.runtime.getManifest().version;
chrome.runtime.sendMessage({ ask: 'hello' }).then(r => { if (r && r.run) document.getElementById('s').textContent = r.run.text; }).catch(() => {});
