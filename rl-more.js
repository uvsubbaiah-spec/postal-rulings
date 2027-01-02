/* Postal Rulings: posts the bulk run has put on the blog since the lists of this site (rl-blog.json, rl-onblog.json) were made.
   RLMore() answers, never failing, with { p: [post number, address, title, labels, OM date, ruling], i: { ruling: address } }.
   The answer of the server is kept in the browser for three hours. Used by rl-blog.js, rl-dept.js and rl-groups.js on the blog. */
(function (W, D) {
  'use strict';
  if (W.RLMore) return;
  var SRC = D.currentScript && D.currentScript.src, BASE = SRC ? SRC.replace(/rl-more\.js.*$/, '') : '', got = null, NONE = { p: [], i: {} };
  W.RLMore = function () {
    if (got) return got;
    try { var c = JSON.parse(localStorage.getItem('rl_more') || 'null'); if (c && Date.now() - c.at < 108e5) return got = Promise.resolve(c); } catch (e) {}
    var ask = fetch(BASE + 'config.json').then(function (r) { return r.json(); }).then(function (c) { return fetch(c.endpoint + (c.endpoint.indexOf('?') < 0 ? '?' : '&') + 'onblog=all'); }).then(function (r) { return r.json(); }).then(function (d) {
      if (!d || !d.ok || !d.p) return NONE; var k = { at: Date.now(), p: d.p, i: d.i || {} }; try { localStorage.setItem('rl_more', JSON.stringify(k)); } catch (e) {} return k;
    }).catch(function () { return NONE; });
    return got = Promise.race([ask, new Promise(function (r) { setTimeout(function () { r(NONE); }, 7000); })]);
  };
})(window, document);
