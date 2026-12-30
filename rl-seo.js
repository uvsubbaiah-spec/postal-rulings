/* What search engines and link previews read about a post on the blog: its own Summary as the
   description, and who published what and when as structured data. rl-forms.js loads this file on
   every post page; where the theme already prints these, nothing is changed. Each post also gets a
   link to the list of all rulings by year (one blog post, kept up to date by the backend every night). */
(function (W, D) {
  'use strict';
  if (W.RLSeo) return; W.RLSeo = 1;
  if (!/(^|\.)blogspot\.[a-z.]+$/.test(location.hostname) || !/^\/\d{4}\/\d\d\/.+\.html$/.test(location.pathname)) return;
  var HOME = location.origin + '/', LIST = 'https://postalrulings.blogspot.com/2026/12/all-rulings-by-year.html', ISLIST = /\/all-rulings-by-year\.html$/.test(location.pathname), ICON = 'https://uvsubbaiah-spec.github.io/postal-rulings/icons/icon-512.png';
  var one = function (s) { return String(s || '').replace(/[\u200b\u2060\ufeff]/g, '').replace(/[\s\u00a0]+/g, ' ').trim(); };
  var cut = function (s, n) { if (s.length <= n) return s; s = s.slice(0, n - 1); var a = s.lastIndexOf(' '); return (a > n * 0.6 ? s.slice(0, a) : s).replace(/[\s,;:.\-–(]+$/, '') + '…'; };
  function text(el) { var x = el.cloneNode(true); x.querySelectorAll('svg,button,script,style,iframe,[data-rl-formbar],[data-rl-jumpnav]').forEach(function (n) { n.remove(); }); x.querySelectorAll('br,p,div,li,td,tr').forEach(function (n) { n.appendChild(D.createTextNode(' ')); }); return one(x.textContent); }
  function meta(attr, name, val) {
    var L = D.head.querySelectorAll('meta[' + attr + '="' + name + '"]'), m = L[0];
    for (var i = 1; i < L.length; i++) L[i].remove();
    if (!m) { m = D.createElement('meta'); m.setAttribute(attr, name); D.head.appendChild(m); }
    if (val && m.getAttribute('content') !== val) m.setAttribute('content', val);
  }
  // the list page: one full-width column, its own row of years in place of the "Jump to" box
  if (ISLIST) { var st = D.createElement('style'); st.textContent = '.post-body.rl-layout{display:block!important}.post-body.rl-layout>.rl-main,.post-body.rl-layout>.rl-side{width:auto!important;max-width:none!important}.post-body .rltoc,.post-body .rlgrip,.post-body .rl-grip{display:none!important}' +
    '[data-rl-index]{font-size:16px;line-height:1.55;text-align:left}[data-rl-index] h2{font-size:20px;margin:26px 0 6px;scroll-margin-top:90px}[data-rl-index] ul{margin:0;padding-left:22px}[data-rl-index] li{display:list-item!important;width:auto!important;margin:0 0 5px!important;text-align:left!important;text-align-last:left!important}[data-rl-index] ul{display:block!important;list-style:disc outside!important}[data-rl-index] a{text-decoration:none}[data-rl-index] a:hover{text-decoration:underline}'; D.head.appendChild(st); }
  function run() {
    var post = D.querySelector('.post-body'), h1 = D.querySelector('#main h1, h1'); if (!post || !h1) return;
    var T = one(h1.textContent), can = D.querySelector('link[rel="canonical"]'), U = can ? can.href : location.href.split(/[?#]/)[0];
    var box = post.querySelector('[data-rl-sec="summary"]'), S = box ? text(box).replace(/^Summary\s*/, '').replace(/^Edited\s+/, '') : '';
    if (S.length < 40) { var doc = post.querySelector('[data-rl-sec="document"]') || post; S = text(doc).replace(/^Document text\s*/, ''); }
    if (S.length < 40) S = T + '. Order of the Department of Posts and other Government of India offices, on Postal Rulings.';
    // the link to the full list, beside the date under the title
    var row = D.querySelector('.meta'), day = row && [].filter.call(row.children, function (x) { return x.tagName === 'SPAN' && /\b\d{4}$/.test(one(x.textContent)); })[0];
    if (day && !ISLIST && !row.querySelector('[data-rl-list]')) day.insertAdjacentHTML('afterend', '<span class="dot">·</span><a data-rl-list href="' + LIST + '">All rulings by year</a>');
    var own = D.head.querySelector('meta[name="description"][data-rl]');
    if (!own) meta('name', 'description', cut(S, 158));
    meta('property', 'og:description', cut(S, 200)); meta('property', 'og:title', T); meta('property', 'og:url', U); meta('property', 'og:type', 'article'); meta('property', 'og:site_name', 'Postal Rulings'); meta('name', 'twitter:card', 'summary');
    if (D.querySelector('script[type="application/ld+json"][data-rl-post]')) return;
    // the theme's own short block about the same post gives way to the fuller one below; one canonical link is enough
    D.querySelectorAll('script[type="application/ld+json"]').forEach(function (x) { try { var j = JSON.parse(x.textContent); if (j && j['@type'] === 'Article' && !j.datePublished) x.remove(); } catch (e) {} });
    [].slice.call(D.querySelectorAll('link[rel="canonical"]'), 1).forEach(function (x) { if (x.href === U) x.remove(); });
    var when = '', M = D.querySelector('.meta'); if (M) { var d = /([A-Z][a-z]+ \d{1,2}, \d{4})/.exec(M.textContent), t = d ? new Date(d[1] + ' 12:00:00 GMT+0530') : null; if (t && !isNaN(t)) when = t.toISOString().slice(0, 10); }
    var lab = [].map.call(post.querySelectorAll('[data-rl-sec="labels"] span'), function (s) { return one(s.textContent); }).filter(function (x) { return x && !/^(?:active|superseded|repealed|amended)$/i.test(x); });
    if (!lab.length && M) lab = [].map.call(M.querySelectorAll('.pill'), function (s) { return one(s.textContent); });
    var org = { '@type': 'Organization', name: 'Postal Rulings', url: HOME, logo: { '@type': 'ImageObject', url: ICON, width: 512, height: 512 } };
    var art = { '@type': ISLIST ? 'CollectionPage' : 'Article', '@id': U + '#article', headline: cut(T, 110), description: cut(S, 300), image: [ICON], author: org, publisher: org, mainEntityOfPage: { '@type': 'WebPage', '@id': U }, inLanguage: 'en-IN', isAccessibleForFree: true };
    if (when) art.datePublished = when; if (lab.length) { art.articleSection = lab[0]; art.keywords = lab.join(', '); }
    var pdf = post.querySelector('a[href*="drive.google.com/file/d/"]'); if (pdf) art.isBasedOn = pdf.href.split('?')[0];
    var crumb = [{ '@type': 'ListItem', position: 1, name: 'Postal Rulings', item: HOME }]; if (!ISLIST) crumb.push({ '@type': 'ListItem', position: 2, name: 'All rulings by year', item: LIST });
    crumb.push({ '@type': 'ListItem', position: crumb.length + 1, name: T });
    var s = D.createElement('script'); s.type = 'application/ld+json'; s.setAttribute('data-rl-post', '1');
    s.textContent = JSON.stringify({ '@context': 'https://schema.org', '@graph': [art, { '@type': 'BreadcrumbList', itemListElement: crumb }] }); D.head.appendChild(s);
  }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', run); else run();
})(window, document);
