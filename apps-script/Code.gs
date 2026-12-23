// Git copy of the Apps Script project's Code.gs. Secret values and account emails are
// replaced with placeholders. The live project holds the real values.
/**
 * Rulings App — Google Drive sync backend (Google Apps Script)
 * ------------------------------------------------------------
 * Runs FREE on script.google.com as <project account>.
 * No Google Cloud project, no billing, no service-account keys.
 *
 * SETUP
 *  1. Sign in as <project account> → https://script.google.com → open your project.
 *  2. Replace Code.gs with this whole file. Save.
 *  3. IMPORTANT for speed: set ROOT_FOLDER_NAME to the folder that holds your
 *     category folders (e.g. 'Circulars'). Scanning the WHOLE Drive is what
 *     makes the page hang. Leave '' only if the Drive is small.
 *  4. Deploy → Manage deployments → edit (pencil) → New version → Deploy.
 *     Execute as: Me   |   Who has access: Anyone.
 *  5. Open the /exec URL in a browser — you should see JSON, not a blank page.
 *  6. Paste that /exec URL into the app's Drive Sync screen.
 *
 * TEXT EXTRACTION (for the in-app reader) — one-time enable:
 *  OCR must CREATE a temporary Google Doc, so the script needs Drive WRITE
 *  access. The first authorization was read-only, so we force the broad scope
 *  in the MANIFEST — this does not depend on any function showing in the Run
 *  dropdown.
 *  a. In the Apps Script editor, click Services (+) in the left sidebar,
 *     add "Drive API" (identifier: Drive). Save.
 *  b. Open Project Settings (gear icon) → tick "Show appsscript.json manifest
 *     file in editor". Open the appsscript.json tab and paste the manifest
 *     from google-apps-script/appsscript.json (it declares the full
 *     .../auth/drive scope). Save.
 *  c. Deploy → Manage deployments → edit (pencil) → New version → Deploy.
 *  d. The FIRST call after this shows a Google consent screen asking for Drive
 *     access — click Allow (choose the blogofrulings account, then "Advanced →
 *     Go to project (unsafe)" if shown, since it's your own unverified script).
 *  The app calls  <URL>?text=FILE_ID  to get a PDF/image's text via OCR.
 *
 * VISITOR LOG — one-time re-authorization:
 *  The log writes a Google Sheet (__rulings_visitors), which needs the Sheets
 *  scope. A web app already deployed under the old scopes never re-prompts,
 *  so after pasting this version:
 *    a. Update appsscript.json from google-apps-script/appsscript.json — it now
 *       declares .../auth/spreadsheets alongside Drive, external_request and
 *       send_mail.
 *    b. In the editor, run  authorizeVisitorLog  once from the Run dropdown and
 *       click Allow on the consent screen.
 *    c. Deploy → Manage deployments → edit (pencil) → New version → Deploy.
 *  Until (b) is done, Visitors answers with a permissions error and no visit
 *  rows are written.
 *
 * TROUBLESHOOTING
 *  - Blank page / keeps loading  → the scan is too big. Set ROOT_FOLDER_NAME,
 *    or set REQUIRE_LINK_SHARING = false (the per-file sharing check is the
 *    slow part). Also try  <URL>?debug=folders  to list folders instantly.
 *  - "partial": true in the output → it hit the time budget; scope it smaller.
 */

var ROOT_FOLDER_NAME     = 'DOP-Circulars'; // '' = whole Drive; scoped to your circulars folder
// Every artefact the text extraction produces (temporary converted Docs, OCR
// scratch files, the extracted-document cache) is written here instead of
// being scattered through the circulars tree, and this folder is skipped when
// the index is built so those files never show up as separate posts.
var EXTRACT_FOLDER_NAME  = 'Extracted Posts';
var REQUIRE_LINK_SHARING = false; // true = only "Anyone with the link" files; false = index all owned files
// Must match ADMIN_PIN in the app — saves without it are rejected.
var ADMIN_PIN            = 'REDACTED';
var MAX_FILES            = 4000;  // safety cap
var TIME_BUDGET_MS       = 240000; // ~4 min; return partial rather than time out

// Extracted artefacts (index/text/overrides caches, search-index.json, the
// OCR scratch/doc-cache folder) are written into THIS folder instead of the
// source Drive, so the two never compete for the same account's storage or
// listing. Create a folder in <storage account>'s Drive, share it with
// <project account> as Editor (this script keeps running as
// <project account> — no re-auth, no change to how fast the circulars
// themselves are scanned), paste its id below, then hit
// ?tidy=migrateDrive&pin=<ADMIN_PIN> once to move anything already written
// under the old location.
// Main backend (<project account>): https://script.google.com/macros/s/AKfycbzOgdHHSat3LJS7cM1HfLXtQ0ntjvMwxLLwxjOciRepbtIN66B6BwnYDYcjm4cGR_bB6w/exec
var EXTRACT_DRIVE_FOLDER_ID = '1ILobQdI0wbGd7oUsttFwnN5MDu3oaadJ';
// Drive storage counts against a file's OWNER, and a file this script creates
// is owned by <project account> even inside a shared folder. So new
// files are created by a small helper web app deployed FROM blogofrulings2
// (google-apps-script/StorageHelper.gs); they are then owned by, and counted
// against, blogofrulings2. Later edits by this script keep that owner.
var STORAGE_HELPER_URL = 'https://script.google.com/macros/s/AKfycbwZEhN9n08FWfzwQlZaFYiJYsJWflsZE6ih1A8NC_RLAkzbVwZZw6yx0v6wfICScJ-4/exec';   // blogofrulings2 helper's /exec URL
var STORAGE_HELPER_KEY = 'REDACTED';   // must match HELPER_KEY in StorageHelper.gs

function doGet(e) {
  try { return doGetInner_(e); }
  catch (err) {
    // Without this an uncaught error makes Apps Script answer with an HTML
    // error page, which the app then tries to parse as JSON.
    return json({ ok: false, error: String((err && err.message) || err) });
  }
}

// True when the id is a circular the index lists: the only files a reader without the PIN may open.
function isIndexedId_(id) {
  try {
    var its = indexPayload_(false).items || [];
    for (var i = 0; i < its.length; i++) { if (its[i] && its[i].id === id) return true; }
  } catch (e) {}
  return false;
}
function doGetInner_(e) {
  var p = (e && e.parameter) || {};
  // Diagnostics (?debug=), the tidy-up tools (?tidy=) and the model list (?rag=models)
  // are for the admin only: each needs the admin PIN. Nothing the app or the theme
  // pages call uses them.
  if ((p.debug || p.tidy || p.rag === 'models') && String(p.pin || '') !== currentPin()) {
    return json({ ok: false, error: 'Admin PIN required.' });
  }
  if (p.theme) return json({ ok: true, theme: getTheme_(), blogTheme: getBlogTheme_(), blogSet: PropertiesService.getScriptProperties().getProperty('BLOG_THEME') || '', lock: getThemeLock_(), card: getCard_(), om: p.om ? omMap_() : undefined });
  if (p.gsc) return json(gscSummary_());
  // TEST MODE for GET requests: ?tk=TEST_KEY lets admin reads run without the
  // PIN. Only the convert=file re-read (it rewrites the cache, not posts) is
  // allowed; every other PIN-gated GET still needs the real PIN.
  var tkey = props().getProperty('TEST_KEY');
  if (p.tk && tkey && String(p.tk) === tkey && p.convert === 'file') p = Object.assign({}, p, { pin: currentPin() });
  // ?text=FILE_ID → one circular's text. The app reads the circulars listed in the
  // index without a PIN. Any other Drive file, and a forced re-read (fresh), needs
  // the admin PIN, so this cannot be used to read arbitrary files.
  if (p.text) {
    var adminRead_ = String(p.pin || '') === currentPin();
    if (!adminRead_ && !isIndexedId_(String(p.text))) return json({ ok: false, error: 'Admin PIN required for this file.' });
    return json(extractText(p.text, adminRead_ && p.fresh));
  }
  // ?texts=id1,id2,… → saved copies only (no extraction), for the app to keep
  // the newest posts on the device in one request instead of one per post.
  // ?pack=B → every saved text in bucket B (40 buckets by id) as one file, so a
  // device fills itself in about 40 requests instead of one per post.
  if (p.pack !== undefined && p.pack !== '') return raw(docPack_(parseInt(p.pack, 10) || 0));
  if (p.texts) {
    var ids = String(p.texts).split(',').slice(0, 25), outD = {};
    ids.forEach(function (id) { var d = docCacheGet_(id); if (d) outD[id] = { text: d.text, html: d.html }; });
    return json({ ok: true, docs: outD });
  }
  // ?ov=FILE_ID → just the saved correction (one small file read). The app
  // calls this on every open so a fix made on another device shows up here.
  if (p.ov) return json(overrideFor_(p.ov));
  // Every saved correction in one call, so a device that hasn't individually
  // opened a given circular still picks up a title/summary/status edit made
  // on another device, in the same background refresh that updates the index.
  if (p.overrides) return json({ ok: true, overrides: getOverrides() });
  if (p.q) return json(searchAll(p.q, 60, p.cat));
  // ?summary=1 → the app's Summary table as compact rows, for the blog.
  if (p.summary) return json(summaryRows_());
  // Quick "has anything changed?" check: a few hundred bytes, so devices can
  // ask often and download the full index only when it really changed.
  if (p.stamp) {
    var sIdx = indexPayload_(false);
    return json({ ok: true, syncedAt: sIdx.syncedAt || '', total: (sIdx.items || []).length,
                  hidden: getHidden(), dupAllow: getDupAllow_(),
                  cghsAt: String(props().getProperty('CGHS_AT') || '') });
  }
  // ?latest=1 → the newest posts (a few hundred bytes), polled by the Android app to raise "new post" notifications.
  if (p.latest) {
    var lIdx = indexPayload_(false), lHid = {}, lOv = {};
    getHidden().forEach(function (x) { lHid[x] = 1; });
    try { lOv = getOverrides(); } catch (eLo) {}
    var lIts = (lIdx.items || []).filter(function (x) { return x && x.id && !lHid[x.id]; })
      .sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); }).slice(0, 10);
    return json({ ok: true, total: (lIdx.items || []).length, newest: lIts.map(function (x) {
      return { id: x.id, name: String((lOv[x.id] && lOv[x.id].title) || x.name || '').replace(/\.pdf$/i, ''), date: x.date || '' };
    }) });
  }
  if (p.export === 'index') return raw(buildSearchIndexJson(!!p.refresh, !!p.fast));
  // ?debug=textindex runs a conversion batch, so it needs the admin PIN.
  if (p.debug === 'textindex') {
    if (String(p.pin || '') !== currentPin()) return json({ ok: false, error: 'Admin PIN required.' });
    return json(buildTextIndex());
  }
  if (p.convert) return json(convertRequest_(p));
  if (p.tidy === 'extracted') {
    if (String(p.pin || '') !== currentPin()) return json({ ok: false, error: 'Admin PIN required.' });
    return json(moveExtractedPosts({ dryRun: String(p.dry || '') === '1' }));
  }
  // One file per post in the extracted-posts Drive: edited posts go to
  // "Edited Posts", every other post's extraction to "__rulings_docs".
  // Resumable; continues on its own every minute until done.
  if (p.tidy === 'helperCheck') {
    var who = helperOwner_();
    return json({ ok: !!who, helperUrl: STORAGE_HELPER_URL || '(empty)', owner: who || null, error: who ? '' : (_helperErr || 'STORAGE_HELPER_URL is empty') });
  }
  if (p.tidy === 'moveDeleted') {
    if (String(p.pin || '') !== currentPin()) return json({ ok: false, error: 'Admin PIN required.' });
    return json(moveHiddenToDeletedFolder());
  }
  if (p.tidy === 'sweepDocs') {
    if (String(p.pin || '') !== currentPin()) return json({ ok: false, error: 'Admin PIN required.' });
    return json(sweepDocs());
  }
  if (p.tidy === 'adoptStorage') {
    if (String(p.pin || '') !== currentPin()) return json({ ok: false, error: 'Admin PIN required.' });
    return json(adoptStorage());
  }
  if (p.tidy === 'backfill') {
    if (String(p.pin || '') !== currentPin()) return json({ ok: false, error: 'Admin PIN required.' });
    return json(backfillPosts());
  }
  if (p.tidy === 'tables') {
    if (String(p.pin || '') !== currentPin()) return json({ ok: false, error: 'Admin PIN required.' });
    if (p.restart) props().deleteProperty('TABLES_FIX');
    return json(tablesFixRun(true));
  }
  if (p.tidy === 'migrateDrive') {
    if (String(p.pin || '') !== currentPin()) return json({ ok: false, error: 'Admin PIN required.' });
    return json(migrateExtractToNewDrive_());
  }
  // ?tidy=clearOverride&id=FILE_ID&pin= → force-delete one file's saved
  // correction outright, no heuristics. The sure fix when a blank/bad
  // override keeps a file stuck no matter what the extractor does.
  if (p.tidy === 'clearOverride' && p.id) {
    if (String(p.pin || '') !== currentPin()) return json({ ok: false, error: 'Admin PIN required.' });
    var ovAll = getOverrides();
    var had = has_(ovAll, String(p.id));
    delete ovAll[String(p.id)];
    putOverrides(ovAll, true);
    docCacheDrop_(String(p.id));
    editedPostDrop_(String(p.id));
    return json({ ok: true, cleared: had });
  }
  // ?debug=pdfimgs&id=FILE_ID → the pictures stored in a PDF, where each is
  // drawn, and how many the extractor can rebuild.
  if (p.debug === 'pdfimgs' && p.id) {
    var rawP = DriveApp.getFileById(String(p.id)).getBlob().getDataAsString('ISO-8859-1');
    var ob = pdfObjects_(rawP), list = [], sp = [], placed = '';
    Object.keys(ob).forEach(function (k) {
      var dd = ob[k].d; if (!/\/Subtype\s*\/Image/.test(dd)) return;
      list.push({ id: k, w: pdfVal_(ob, dd, 'Width'), h: pdfVal_(ob, dd, 'Height'), bpc: pdfVal_(ob, dd, 'BitsPerComponent'),
        filter: String(pdfVal_(ob, dd, 'Filter') || ''), cs: String(pdfVal_(ob, dd, 'ColorSpace') || '').substring(0, 50),
        pred: /\/Predictor\s+1\d/.test(dd), len: ob[k].l });
    });
    try { sp = pdfImageSpots_(rawP, ob); } catch (eSp) { sp = [String(eSp)]; }
    var bud = { left: 14000000, found: 0, embedded: 0, skipped: 0 };
    try { placed = pdfPlaceImages_(DriveApp.getFileById(String(p.id)).getBlob(), '<p>x</p>', bud, 0); } catch (eT) { placed = 'ERR ' + eT; }
    return json({ ok: true, build: 'pdfimgs-5', objects: Object.keys(ob).length, images: list, spots: sp, pages: sp.pages || null, budget: bud,
      placed: (String(placed).match(/<img/g) || []).length });
  }
  // ?debug=pdflinks&id=FILE_ID → what link annotations the PDF actually carries.
  if (p.debug === 'pdflinks' && p.id) {
    var b = null;
    try { b = DriveApp.getFileById(String(p.id)).getBlob(); } catch (e) {}
    var rawTxt = '';
    try { rawTxt = b ? b.getDataAsString('ISO-8859-1') : ''; } catch (e4) {}
    var uris = b ? extractPdfUris_(b) : [];
    var htm = '';
    try { htm = attachPdfLinks_(textToHtml_('probe'), uris) || ''; } catch (e5) {}
    return json({
      id: String(p.id), readable: !!b, uris: uris, uriCount: uris.length,
      uriInRawBytes: rawTxt.indexOf('/URI') >= 0,
      compressedStreams: rawTxt.indexOf('FlateDecode') >= 0,
      anchorsAfterAttach: (htm.match(/<a /g) || []).length
    });
  }
  // ?debug=doclinks&id=FILE_ID → what the app is actually sent for a document.
  if (p.debug === 'doclinks' && p.id) {
    var r0 = extractTextRaw_(String(p.id));
    var h0 = (r0 && r0.html) || '', t0 = (r0 && r0.text) || '';
    var probe = String(p.find || '31011/4/2008');
    var at0 = h0.indexOf(probe);
    return json({
      id: String(p.id), htmlLength: h0.length, textLength: t0.length,
      anchors: (h0.match(/<a /g) || []).length,
      images: (h0.match(/<img /g) || []).length,
      imgStats: (r0 && r0.imgStats) || null,
      probe: probe, probeInText: t0.indexOf(probe) >= 0, probeInHtml: at0 >= 0,
      fromOverride: !!(r0 && r0.override),
      around: at0 >= 0 ? h0.substr(Math.max(0, at0 - 220), 500) : '',
      note: r0 && (r0.note || r0.error) || ''
    });
  }
  // ?debug=linkscan&start=0&n=25 → which indexed PDFs carry link annotations.
  // Bounded per call because reading PDF bytes is slow; page with start=.
  if (p.debug === 'linkscan') {
    var all = (indexPayload_().items || []).filter(function (x) {
      return String(x.mimeType || '').indexOf('pdf') >= 0;
    });
    var st = Math.max(0, parseInt(p.start || '0', 10) || 0);
    var lim = Math.min(40, Math.max(1, parseInt(p.n || '25', 10) || 25));
    var began = Date.now(), rows = [], i2 = st;
    for (; i2 < all.length && i2 < st + lim; i2++) {
      if (Date.now() - began > 240000) break;
      var f2 = all[i2], c2 = -1;
      try { c2 = extractPdfUris_(DriveApp.getFileById(f2.id).getBlob()).length; } catch (e6) { c2 = -1; }
      if (c2 > 0) rows.push({ name: f2.name, category: f2.category, links: c2, id: f2.id });
    }
    return json({ scanned: i2 - st, from: st, next: i2 < all.length ? i2 : null,
                  totalPdfs: all.length, withLinks: rows });
  }
  if (p.bulk) return json(bulkPublishRequest_(p));
  // ?rag=status → how much of the chatbot index is built. ?rag=build&pin= starts/continues it.
  if (p.faq) return json({ ok: true, items: faqLoad_() });
  if (p.rag === 'status') return json(ragStatus_());
  if (p.rag === 'timing') { if (String(p.pin || '') !== currentPin()) return json({ ok: false, error: 'Admin PIN required.' }); var tl = []; try { tl = JSON.parse(props().getProperty('ASK_TIMING') || '[]'); } catch (eT) {} return json({ ok: true, last: tl }); }
  // ?rag=models → which models this API key can use (for troubleshooting).
  if (p.rag === 'models') {
    var mr = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': gemKey_() }, muteHttpExceptions: true });
    var ml = []; try { ml = (JSON.parse(mr.getContentText()).models || []).filter(function (m) { return (m.supportedGenerationMethods || []).indexOf('generateContent') >= 0 || (m.supportedGenerationMethods || []).indexOf('embedContent') >= 0; }).map(function (m) { return m.name + ' [' + (m.supportedGenerationMethods || []).join(',') + ']'; }); } catch (eM) {}
    return json({ ok: mr.getResponseCode() === 200, code: mr.getResponseCode(), flash: gemFlashModels_(), working: props().getProperty('GEMINI_MODEL_OK') || '', models: ml, error: mr.getResponseCode() === 200 ? '' : mr.getContentText().slice(0, 300) });
  }
  if (p.rag === 'build') {
    if (String(p.pin || '') !== currentPin()) return json({ ok: false, error: 'Admin PIN required.' });
    return json(ragBuild());
  }
  if (p.debug === 'folders') return json(listFoldersFast());  if (p.debug === 'blogger') return json(bloggerDiag());
  // ?debug=visit → write one test row and report where it landed. Confirms the
  // Sheets authorization and the column layout without touching a browser.
  if (p.debug === 'visit') {
    var probe = logVisit_({ visitor: 'diag', session: 'diag-' + Date.now(),
      seconds: 60, name: 'Diagnostic row', mobile: '0000000000',
      email: 'diagnostic@example.com', device: 'Diagnostic', browser: 'Diagnostic',
      opened: 'debug=visit', searched: 'debug=visit' });
    var back = visitorRows_(3);
    return json({ wrote: probe, sheetUrl: back.sheetUrl || '', total: back.total || 0,
                  newest: (back.rows || [])[0] || null, error: back.error || '' });
  }
  // Cached index: the app never waits for a Drive scan. ?refresh=1 forces a rebuild.
  if (!p.refresh) {
    var cached = readIndexCache();
    if (cached) return raw(cached);
  }
  return raw(refreshIndexCache());
}

// ── Index cache ───────────────────────────────────────────────────────
// The full scan is written to a Drive JSON file and served verbatim, so a
// normal request is one file read (~1s) instead of a full folder walk.
// Set a daily time-driven trigger on refreshIndexCache() to keep it warm.
var INDEX_CACHE_FILE = '__rulings_index.json';
var INDEX_TTL_MIN    = 30;  // rebuild at least every 30 min, whatever the checks say

function indexCacheFile() {
  var root = extractDriveRoot_();
  var it = root ? root.getFilesByName(INDEX_CACHE_FILE) : DriveApp.getFilesByName(INDEX_CACHE_FILE);
  return it.hasNext() ? it.next() : null;
}
function readIndexCache() {
  try {
    var f = indexCacheFile();
    if (!f) return null;
    if ((Date.now() - f.getLastUpdated().getTime()) > INDEX_TTL_MIN * 60000) return null;
    var s = f.getBlob().getDataAsString();
    return (s && s.charAt(0) === '{') ? s : null;
  } catch (e) { return null; }
}
function writeIndexCache(str) {
  try {
    var f = indexCacheFile();
    if (f) { f.setContent(str); return; }
    var root = extractDriveRoot_();
    createOwned_(root, INDEX_CACHE_FILE, str, 'application/json');
  } catch (e) {}
}
function refreshIndexCache() {
  var str = JSON.stringify(buildIndex());
  writeIndexCache(str);
  return str;
}
// Hiding a ruling patches the cached payload instead of forcing a full rescan.
function dropFromIndexCache(id) {
  try {
    var f = indexCacheFile(); if (!f) return;
    var d = JSON.parse(f.getBlob().getDataAsString() || '{}');
    if (!d.items) return;
    var gone = null;
    d.items = d.items.filter(function (it) { if (it.id === id) { gone = it; return false; } return true; });
    if (gone && d.categories) {
      d.categories.forEach(function (c) { if (c.name === gone.category) c.files = Math.max(0, c.files - 1); });
      d.categories = d.categories.filter(function (c) { return c.files > 0; });
    }
    d.totalFiles = d.items.length;
    f.setContent(JSON.stringify(d));
  } catch (e) {}
}

// Save a user correction so the file is not re-OCR'd next time.
// Called by the app via POST with a text/plain JSON body (no CORS preflight).
function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    // TEST MODE (the app opened with ?test=live&tk=KEY). With the right key,
    // reading actions (DakSi draft/answers, OCR, PDF images, summaries, layout)
    // run for real as admin, but anything that would change data is answered
    // with a dry-run reply and nothing is saved, published or deleted.
    // Set TEST_KEY in Script properties to enable; delete it to disable.
    var testKey = props().getProperty('TEST_KEY');
    if (body.testKey && testKey && String(body.testKey) === testKey) {
      var act = String(body.action || '');
      if (/^(saveOverride|publishPost|updatePost|deletePost|hideItem|unhideItem|setDupAllow|uploadFile|setTheme|setCardStyle|restoreFromBlog|resetPin|requestOtp|daksiTeach|daksiForget|daksiDismiss|daksiFeedback|logVisit|daksiWebAdd|daksiWebDel|daksiWebRefresh|daksiWebUpload)$/.test(act)) {
        var dry = { ok: true, dryRun: true };
        if (act === 'saveOverride') dry.override = body.override || null;
        if (act === 'daksiTeach') { var dv = daksiView_(daksiLoad_()); dry.notes = [Object.assign({ at: Date.now(), matched: true }, body.note || {})].concat(dv.notes || []); dry.log = dv.log || []; }
        if (act === 'publishPost') { dry.postId = 'dry-run'; dry.url = ''; }
        if (/^daksiWeb/.test(act)) { dry.web = webView_(); if (act === 'daksiWebAdd') dry.preview = webTry_(body.urls); }
        return json(dry);
      }
      body.pin = currentPin();
      if (act === 'daksiNabhFix' || act === 'daksiNabhSetReq' || act === 'daksiNabhDates' || act === 'daksiNabhMap') return json({ ok: true, dryRun: true });
      if (/^daksiNabh/.test(act)) { try { return json(nabhAdmin_(body)); } catch (eNb) { return json({ ok: false, error: String(eNb.message || eNb) }); } }
      if (/^daksiCghs/.test(act)) { try { return json(cghsAdmin_(body, true)); } catch (eCg) { return json({ ok: false, error: String(eCg.message || eCg) }); } }
    }
    if (body.action === 'requestOtp') return json(requestOtp());
    // ── Chatbot: public. Answers from the rulings (retrieval + Gemini).
    if (body.action === 'ask') return json(ragAsk_(body));
    if (body.action === 'faqLog') return json(faqLog_(body));
    if (body.action === 'cghsPush') return json(cghsPush_(body));
    if (body.action === 'cghsList') return json(cghsList_(body));
    if (body.action === 'nabhPush') { try { return json(nabhPush_(body)); } catch (eNp) { return json({ ok: false, error: String(eNp.message || eNp) }); } }
    if (body.action === 'nabhLookup') { try { return json(nabhLookup_(body)); } catch (eNb) { return json({ ok: false, error: String(eNb.message || eNb) }); } }
    if (body.action === 'cghsRatesPush') return json(cghsRatesPush_(body));
    if (body.action === 'cghsRates') return json(cghsRates_(body));
    // ── DakSi training. Feedback is public; the rest is admin-only.
    if (body.action === 'daksiFeedback') return json(daksiFeedback_(body));
    if (/^daksi(Admin|Teach|Forget|Dismiss|FaqDel|Draft|WebList|WebAdd|WebDel|WebRefresh|WebUpload|CghsSync|CghsUpload|Nabh\w*)$/.test(String(body.action || ''))) {
      if (body.pin !== currentPin()) return json({ ok: false, error: 'unauthorized' });
      return json(daksiAdmin_(body));
    }
    // ── Extract with layout (Gemini reads the original file): admin-only.
    if (body.action === 'layoutOrig' && body.id) {
      if (body.pin !== currentPin()) return json({ ok: false, error: 'unauthorized' });
      return json(layoutOrig_(String(body.id)));
    }
    if (body.action === 'annexTables' && body.id) {
      if (body.pin !== currentPin()) return json({ ok: false, error: 'unauthorized' });
      var ar;
      try { ar = annexTablesFetch_(String(body.id)); }
      catch (eA) { ar = { ok: false, error: 'The server hit an error while reading the file: ' + String(eA && eA.message || eA) }; }
      // Kept in Drive too: Google often replaces a slow reply with its own page.
      try { layoutSave_(String(body.id), ar, 'annex'); } catch (eS) {}
      return json(ar);
    }
    // "PDF pages" in the editor: the original PDF, so the app can draw each
    // page and the admin can cut a picture out of it.
    // The app read the PDF itself (pdf.js, no AI) and sends the rebuilt document: it replaces the
    // automatic extraction (never an admin's saved correction) and the post is noted as done.
    if (body.action === 'putDoc' && body.id) {
      if (body.pin !== currentPin()) return json({ ok: false, error: 'unauthorized' });
      var pid = String(body.id), html0 = String(body.html || ''), text0 = String(body.text || '');
      if (!html0 && !body.scanned) return json({ ok: false, error: 'Nothing to save.' });
      if (html0) {
        var nm0 = ''; try { nm0 = DriveApp.getFileById(pid).getName(); } catch (eN0) {}
        var d0 = null; try { var cf0 = docCacheFolder_().getFilesByName(pid + '.json'); if (cf0.hasNext()) d0 = JSON.parse(cf0.next().getBlob().getDataAsString() || 'null'); } catch (eD0) {}
        docCachePut_(pid, { name: (d0 && d0.name) || nm0, url: (d0 && d0.url) || '', text: text0, html: html0, ocr: false });
        try { var cf1 = docCacheFolder_().getFilesByName(pid + '.json'); if (cf1.hasNext()) { var f1 = cf1.next(), d1 = JSON.parse(f1.getBlob().getDataAsString() || '{}'); d1.tblFix = TBLFIX_V; d1.src = 'pdfjs'; f1.setContent(JSON.stringify(d1)); } } catch (eM0) {}
      }
      pdfxMark_(pid, body.scanned ? 'scanned' : 'done');
      return json({ ok: true });
    }
    if (body.action === 'pdfxDone') {
      if (body.pin !== currentPin()) return json({ ok: false, error: 'unauthorized' });
      return json({ ok: true, done: pdfxLoad_() });
    }
    if (body.action === 'pdfFile' && body.id) {
      if (body.pin !== currentPin()) return json({ ok: false, error: 'unauthorized' });
      var pf = DriveApp.getFileById(String(body.id));
      if (String(pf.getMimeType()).indexOf('pdf') < 0) return json({ ok: false, error: 'This post is not a PDF file.' });
      var pb = pf.getBlob().getBytes();
      if (pb.length > 30000000) return json({ ok: false, error: 'The PDF is too large to open here (over 30 MB).' });
      return json({ ok: true, b64: Utilities.base64Encode(pb) });
    }
    // "Insert selection" on a scanned page: the box is cut from the page in the app and Gemini reads the table from the picture.
    if (body.action === 'tableImage' && body.data) {
      if (body.pin !== currentPin()) return json({ ok: false, error: 'unauthorized' });
      if (String(body.data).length > 8 * 1024 * 1024) return json({ ok: false, error: 'The selection is too large.' });
      try {
        // Cells are returned with their position and span, so merged rows and columns come out exactly as printed.
        var tsys = 'You read ONE table from a picture of a page. Reply with JSON only: {"nRows":N,"nCols":M,"headRows":H,"cells":[{"r":0,"c":0,"rs":1,"cs":2,"t":"text"}]}. ' +
          'Rows and columns are numbered from 0 and are counted from the printed ruling lines (or the alignment of the text when there are no lines). nRows and nCols are the full size of the grid. ' +
          'Every cell is listed ONCE at its top-left grid position: r = row, c = column, rs = number of rows it spans, cs = number of columns it spans (1 when it is not merged). ' +
          'A cell that is visibly merged across two columns has cs=2; one merged down two rows has rs=2; positions covered by a merged cell are not listed again. Empty cells may be left out. ' +
          'headRows is the number of heading rows at the top (0 if none). Copy the text exactly as printed, keep the language, do not correct, translate or summarise; keep numbers, brackets and punctuation. Line breaks inside one cell are written as \\n. ' +
          'List EVERY row down to the very last one at the bottom of the picture; never stop early or skip rows, even when the table is long. ' +
          'If the picture holds no table, reply {"nRows":0,"nCols":0,"headRows":0,"cells":[]}.';
        var thint = String(body.hint || '').slice(0, 6000);
        var tparts = [{ inline_data: { mime_type: String(body.mime || 'image/png'), data: String(body.data) } },
          { text: 'Read the table.' + (thint ? '\n\nThe PDF\'s own text for this area, for exact spelling and numbers (its order may not follow the table):\n' + thint : '') }];
        var tg = gemRun_({ systemInstruction: { parts: [{ text: tsys }] }, contents: [{ role: 'user', parts: tparts }],
          generationConfig: { temperature: 0, maxOutputTokens: 16384, responseMimeType: 'application/json' } }, { fast: true, maxTries: 6, budgetMs: 60000 });
        if (tg.error) return json({ ok: false, error: tg.error });
        var tm = /\{[\s\S]*\}/.exec(String(tg.text || '')), tj = {};
        try { tj = JSON.parse(tm ? tm[0] : '{}'); } catch (eT) { return json({ ok: false, error: 'Gemini answered, but not as a table.' }); }
        var tcells = (tj.cells || []).filter(function (x) { return x && x.r >= 0 && x.c >= 0; }).map(function (x) {
          return { r: x.r | 0, c: x.c | 0, rs: Math.max(1, x.rs | 0 || 1), cs: Math.max(1, x.cs | 0 || 1), t: String(x.t == null ? '' : x.t) };
        });
        var tR = Math.max(+tj.nRows || 0, 0), tC = Math.max(+tj.nCols || 0, 0);
        tcells.forEach(function (x) { tR = Math.max(tR, x.r + x.rs); tC = Math.max(tC, x.c + x.cs); });
        var trs = []; for (var ri = 0; ri < tR; ri++) { trs.push([]); for (var ci = 0; ci < tC; ci++) trs[ri].push(''); }
        tcells.forEach(function (x) { if (trs[x.r]) trs[x.r][x.c] = x.t; });
        return json({ ok: tcells.length > 0, nRows: tR, nCols: tC, headRows: Math.max(0, +tj.headRows || 0), cells: tcells, rows: trs, error: tcells.length ? '' : 'No table found in the picture.' });
      } catch (eG) { return json({ ok: false, error: String((eG && eG.message) || eG) }); }
    }
    // "Google OCR" in the editor: one page image (or a part of it) cut from the
    // PDF in the app is read by Google Drive's OCR, the same free reader
    // Google Lens uses for text. No Gemini quota is used.
    if (body.action === 'ocrImage' && body.data) {
      if (body.pin !== currentPin()) return json({ ok: false, error: 'unauthorized' });
      var ob = Utilities.newBlob(Utilities.base64Decode(String(body.data)), String(body.mime || 'image/jpeg'), 'ocr.jpg');
      ocrBlobText_.lastErr = '';
      var ot = ocrBlobText_(ob, 'app' + Date.now(), body.lang);
      return json({ ok: true, text: String(ot || '').replace(/\r/g, ''), note: ocrBlobText_.lastErr || '' });
    }
    // "PDF images" in the editor: every picture in the original PDF with its
    // position (share of the text above it). The app places them in the text
    // being edited, so the admin's saved edits are kept.
    if (body.action === 'pdfImages' && body.id) {
      if (body.pin !== currentPin()) return json({ ok: false, error: 'unauthorized' });
      var pr;
      try { pr = pdfImageList_(String(body.id)); }
      catch (eP) { pr = { ok: false, error: 'The server hit an error while reading the file: ' + String(eP && eP.message || eP) }; }
      try { layoutSave_(String(body.id), pr, 'pdfimg'); } catch (eS) {}
      return json(pr);
    }
    if (body.action === 'pdfImagesResult' && body.id) {
      if (body.pin !== currentPin()) return json({ ok: false, error: 'unauthorized' });
      return json(layoutResult_(String(body.id), +body.since || 0, 'pdfimg'));
    }
    if (body.action === 'annexResult' && body.id) {
      if (body.pin !== currentPin()) return json({ ok: false, error: 'unauthorized' });
      return json(layoutResult_(String(body.id), +body.since || 0, 'annex'));
    }
    if (body.action === 'layoutResult' && body.id) {
      if (body.pin !== currentPin()) return json({ ok: false, error: 'unauthorized' });
      return json(layoutResult_(String(body.id), +body.since || 0));
    }
    if (body.action === 'layoutExtract' && body.id) {
      if (body.pin !== currentPin()) return json({ ok: false, error: 'unauthorized' });
      var lr;
      try { lr = layoutExtract_(String(body.id)); }
      catch (eL) { lr = { ok: false, error: 'The server hit an error while reading the file: ' + String(eL && eL.message || eL) }; }
      // Kept in Drive as well, so the app can collect it if the reply is lost
      // (connection dropped, request cut off by Google).
      try { layoutSave_(String(body.id), lr); } catch (eS) {}
      return json(lr);
    }
    if (body.action === 'resetPin')  return json(resetPin(body.otp, body.newPin));
    // ── Delete (hide) a ruling: admin-only. Adds the file id to HIDDEN_IDS so
    //    buildIndex skips it, and moves the source file to the "Deleted Rulings"
    //    Drive folder (outside DOP-Circulars). Restore moves it back.
    if (body.action === 'hideItem' && body.id) {
      if (body.pin !== currentPin()) return json({ ok: false, error: 'unauthorized' });
      var hid = getHidden();
      if (hid.indexOf(body.id) < 0) hid.push(body.id);
      putHidden(hid);
      dropFromIndexCache(body.id);
      var movedDel = moveToDeleted_(body.id);
      return json({ ok: true, hidden: hid.length, moved: movedDel });
    }
    // AI summary of one post (any reader), cached per text version in Drive.
    if (body.action === 'postSummary' && body.id) return json(postSummary_(String(body.id), body.text, !!body.fresh && body.pin === currentPin()));
    // Summary built from every post that carries the same OM No. (admin).
    if (body.action === 'omSummary') {
      if (body.pin !== currentPin()) return json({ ok: false, error: 'unauthorized' });
      return json(omSummary_(body));
    }
    // Duplicates the admin re-posted: shared by every device.
    if (body.action === 'setDupAllow' && body.id) {
      if (body.pin !== currentPin()) return json({ ok: false, error: 'unauthorized' });
      var da = getDupAllow_();
      if (body.on) da[body.id] = true; else delete da[body.id];
      putDupAllow_(da);
      return json({ ok: true, dupAllow: da });
    }
    if (body.action === 'unhideItem' && body.id) {
      if (body.pin !== currentPin()) return json({ ok: false, error: 'unauthorized' });
      putHidden(getHidden().filter(function (x) { return x !== body.id; }));
      restoreFromDeleted_(body.id);
      refreshIndexCache();
      return json({ ok: true });
    }
    if (body.action === 'saveOverride' && body.id) {
      if (body.pin !== currentPin()) return json({ ok: false, error: 'unauthorized' });
      // Saves are read-modify-write on one shared file: without a lock, two
      // saves arriving together (an index save and a linked ruling's save)
      // each rewrite the file and the later one wipes the earlier change.
      var lock = LockService.getScriptLock();
      try { lock.waitLock(45000); } catch (lkErr) { return json({ ok: false, error: 'busy, try again' }); }
      try {
        var ov = getOverridesStrict_();
        if (!ov) return json({ ok: false, error: 'server copy unreadable, try again' });
        var prev = ov[body.id] || null;
        // Merged part by part: a device holding an older copy can no longer
        // overwrite text edited more recently on another device.
        var merged = mergeOv_(prev, body.override || {});
        merged.updatedAt = Date.now();   // lets other devices tell which copy is newer
        ov[body.id] = merged;
        putOverrides(ov);
      } finally { lock.releaseLock(); }
      editedPostPut_(String(body.id), merged, prev);
      return json({ ok: true, updatedAt: merged.updatedAt, override: merged });
    }
    // ── Publish a ruling to the Blogger blog: admin-only. Uses the script
    //    owner's OAuth token, so the deploying account must own the blog.
    if (body.action === 'publishPost') {
      if (body.pin !== currentPin()) return json({ ok: false, error: 'unauthorized' });
      var pubRes = publishToBlogger(body.post || {});
      // A long publish can outlive the web app's reply (Google then sends its own
      // error page instead); the outcome is kept so the app can ask for it.
      if (body.reqId) { try { CacheService.getScriptCache().put('PUBRES_' + String(body.reqId).slice(0, 60), JSON.stringify(pubRes).slice(0, 90000), 21600); } catch (ePr) {} }
      return json(pubRes);
    }
    if (body.action === 'publishResult' && body.reqId) {
      if (body.pin !== currentPin()) return json({ ok: false, error: 'unauthorized' });
      var pc = null;
      try { pc = CacheService.getScriptCache().get('PUBRES_' + String(body.reqId).slice(0, 60)); } catch (ePc) {}
      return json(pc ? { ok: true, found: true, result: JSON.parse(pc) } : { ok: true, found: false });
    }
    // ── Edit a live blog post: admin-only. Used by the blog's in-place editor.
    if (body.action === 'updatePost' && body.postId) {
      if (body.pin !== currentPin()) return json({ ok: false, error: 'unauthorized' });
      return json(updateBloggerPost(body.postId, body.html, body.title));
    }
    // ── Delete a live blog post: admin-only. Used by the blog's admin bar.
    if (body.action === 'pushPostToApp' && body.postId) {
      if (body.pin !== currentPin()) return json({ ok: false, error: 'unauthorized' });
      try { return json(pushPostToApp_(body)); } catch (ePp) { return json({ ok: false, error: String(ePp.message || ePp) }); }
    }
    if (body.action === 'pushPostToApp' && body.postId) {
      if (body.pin !== currentPin()) return json({ ok: false, error: 'unauthorized' });
      try { return json(pushPostToApp_(body)); } catch (ePp) { return json({ ok: false, error: String(ePp.message || ePp) }); }
    }
    if (body.action === 'deletePost' && body.postId) {
      if (body.pin !== currentPin()) return json({ ok: false, error: 'unauthorized' });
      return json(deleteBloggerPost(body.postId));
    }
    // ── Check a PIN without doing anything else (the blog's unlock dialog).
    if (body.action === 'setCardStyle') {
      if (body.pin !== currentPin()) return json({ ok: false, error: 'unauthorized' });
      var cs = String(body.card || '');
      if (!/^(classic|date|spot|plain)$/.test(cs)) return json({ ok: false, error: 'unknown card style' });
      PropertiesService.getScriptProperties().setProperty('APP_CARD', cs);
      return json({ ok: true, card: cs });
    }
    if (body.action === 'setTheme') {
      if (body.pin !== currentPin()) return json({ ok: false, error: 'unauthorized' });
      var TH = /^(default|navy|jewel|peacock|sunrise|festival|heritage|twilight|lagoon|spice)$/, sp = PropertiesService.getScriptProperties();
      if (body.theme != null) { var th = String(body.theme); if (!TH.test(th)) return json({ ok: false, error: 'unknown theme' }); sp.setProperty('APP_THEME', th); }
      if (body.blogTheme != null) { var bt = String(body.blogTheme); if (bt && !TH.test(bt)) return json({ ok: false, error: 'unknown theme' }); sp.setProperty('BLOG_THEME', bt); }
      if (body.lock != null) sp.setProperty('APP_THEME_LOCK', body.lock ? '1' : '0');
      return json({ ok: true, theme: getTheme_(), blogTheme: getBlogTheme_(), lock: getThemeLock_() });
    }
    if (body.action === 'checkPin') {
      return json({ ok: body.pin === currentPin() });
    }
    // ── Is this ruling already on the blog? Public: the app calls it on open so
    //    the button reads "Update blog" rather than publishing a duplicate.
    // ── Admin: bring back text corrections that the app lost but the blog still
    //    shows. Works through the posts in batches (offset/limit); apply:false
    //    only reports what would change.
    if (body.action === 'restoreFromBlog') {
      if (body.pin !== currentPin()) return json({ ok: false, error: 'unauthorized' });
      return json(restoreFromBlog_(body));
    }
    if (body.action === 'restoreEdited') {
      if (body.pin !== currentPin()) return json({ ok: false, error: 'unauthorized' });
      return json(restoreEditedPosts(!!body.apply, body.find || ''));
    }
    if (body.action === 'findPost') {
      return json(findBloggerPost(body.title, body.postId || ''));
    }
    // ── Visitor log. Public write (every reader reports its own visit),
    //    admin-only read.
    if (body.action === 'logVisit') {
      return json(logVisit_(body.visit || {}));
    }
    if (body.action === 'visitors') {
      if (body.pin !== currentPin()) return json({ ok: false, error: 'unauthorized' });
      return json(visitorRows_(body.limit || 200));
    }
    // ── Upload a new circular straight into the Drive repository: admin-only.
    //    Lets the app add a PDF/image without touching Drive by hand first.
    if (body.action === 'uploadFile' && body.name && body.dataBase64) {
      if (body.pin !== currentPin()) return json({ ok: false, error: 'unauthorized' });
      return json(uploadCircular_(body));
    }
    return json({ ok: false, error: 'unknown action' });
  } catch (err) {
    return json({ ok: false, error: String(err) });
  }
}

// ── Visitor log ──────────────────────────────────────────────────
// One Google Sheet in the script owner's Drive, one row per session. The app
// posts on arrival and again as the session progresses, keyed by a session id,
// so the same row carries the arrival time, the time spent, and what was read.
// Coordinates arrive only when the browser had already granted permission —
// the app never prompts.
var VISITOR_SHEET = '__rulings_visitors';
var VISIT_COLS = ['Arrived', 'Last seen', 'Minutes', 'Name', 'Mobile', 'Email',
  'Place', 'Latitude', 'Longitude', 'Accuracy (m)', 'IP', 'Network', 'Device',
  'Browser', 'Screen', 'Rulings opened', 'Searched for', 'Admin', 'Referrer',
  'Time zone', 'Visitor id', 'Session id'];
function vcol_(name) { return VISIT_COLS.indexOf(name); }

// Run this once from the editor's Run dropdown after updating the manifest:
// it touches the Sheet and the geocoder so Google's consent screen asks for
// the Sheets and external-request scopes the visitor log needs.
function authorizeVisitorLog() {
  var sh = visitorSheet_();
  var url = sh.getParent().getUrl();
  var place = '';
  try { place = placeName_(28.6139, 77.2090); } catch (e) {}
  return { ok: true, sheet: url, rows: Math.max(0, sh.getLastRow() - 1), geocoder: place ? 'ok' : 'unavailable' };
}

function visitorSheet_() {
  var ss = null, it = DriveApp.getFilesByName(VISITOR_SHEET);
  if (it.hasNext()) ss = SpreadsheetApp.open(it.next());
  if (!ss) ss = SpreadsheetApp.create(VISITOR_SHEET);
  var sh = ss.getSheets()[0];
  if (sh.getLastRow() < 1) {
    sh.appendRow(VISIT_COLS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, VISIT_COLS.length).setFontWeight('bold');
    return sh;
  }
  // A sheet written by an earlier version has fewer columns. Rewrite the header
  // so every column is named — rows keep their positions, and the session-id
  // lookup below reads the header rather than a fixed index.
  var width = Math.max(sh.getLastColumn(), VISIT_COLS.length);
  var head = sh.getRange(1, 1, 1, width).getValues()[0];
  var same = true;
  for (var i = 0; i < VISIT_COLS.length; i++) if (String(head[i] || '') !== VISIT_COLS[i]) { same = false; break; }
  if (!same) {
    sh.getRange(1, 1, 1, VISIT_COLS.length).setValues([VISIT_COLS]).setFontWeight('bold');
    try { sh.setFrozenRows(1); } catch (e) {}
  }
  // Mobile numbers are text, not quantities — without this a leading zero is
  // silently dropped and "0000000000" becomes 0.
  try { sh.getRange(2, vcol_('Mobile') + 1, sh.getMaxRows() - 1, 1).setNumberFormat('@'); } catch (e) {}
  return sh;
}
function visitorSheetUrl_() {
  try { return visitorSheet_().getParent().getUrl(); } catch (e) { return ''; }
}

// Reverse geocode, cached by 3-decimal cell (~100 m) so repeat visits from one
// place cost nothing.
function placeName_(lat, lng) {
  var key = 'geo_' + Number(lat).toFixed(3) + ',' + Number(lng).toFixed(3);
  var cache = CacheService.getScriptCache();
  var hit = cache.get(key);
  if (hit) return hit;
  var name = '';
  try {
    var r = Maps.newGeocoder().reverseGeocode(Number(lat), Number(lng));
    if (r && r.results && r.results.length) name = r.results[0].formatted_address || '';
  } catch (e) { name = ''; }
  if (name) { try { cache.put(key, name, 21600); } catch (e2) {} }
  return name;
}

function visitRowFor_(sh, sid) {
  if (!sid) return 0;
  var last = sh.getLastRow();
  if (last < 2) return 0;
  var sidCol = vcol_('Session id') + 1;
  var col = sh.getRange(2, sidCol, last - 1, 1).getValues();
  for (var i = col.length - 1; i >= 0; i--) {
    if (String(col[i][0]) === sid) return i + 2;
  }
  return 0;
}

function logVisit_(v) {
  try {
    var lock = LockService.getScriptLock();
    try { lock.waitLock(8000); } catch (e0) {}
    var sh = visitorSheet_();
    var now = new Date();
    var sid = String(v.session || '');
    var row = visitRowFor_(sh, sid);
    var mins = Math.round((Number(v.seconds || 0) / 60) * 10) / 10;
    var place = '';
    var placeCol = vcol_('Place') + 1;
    var had0 = row ? String(sh.getRange(row, placeCol).getValue() || '') : '';
    if (v.lat && v.lng) {
      // Only geocode once per session — the first ping that carries coordinates.
      place = (had0 && had0.indexOf('(approx') < 0) ? had0 : placeName_(v.lat, v.lng);
    }
    // No permission granted: the network's own location, which needs no prompt.
    if (!place && v.ipPlace) place = String(v.ipPlace) + ' (approx, from network)';
    if (!place) place = had0;
    var vals = [
      row ? sh.getRange(row, 1).getValue() || now : now,
      now, mins,
      String(v.name || ''), String(v.mobile || ''), String(v.email || ''),
      place, v.lat || '', v.lng || '', v.acc || '',
      String(v.ip || ''), String(v.net || ''),
      String(v.device || ''), String(v.browser || ''), String(v.screen || ''),
      String(v.opened || ''), String(v.searched || ''), v.admin ? 'Yes' : '',
      String(v.ref || ''), String(v.tz || ''),
      String(v.visitor || ''), sid
    ];
    // Never blank out details an earlier ping in this session already carried
    // — a beacon sent as the tab closes can arrive without the profile.
    if (row) {
      var had = sh.getRange(row, 1, 1, VISIT_COLS.length).getValues()[0];
      ['Name', 'Mobile', 'Email', 'IP', 'Network', 'Rulings opened', 'Searched for']
        .forEach(function (n) { var i = vcol_(n); if (!vals[i] && had[i]) vals[i] = had[i]; });
    }
    if (row) sh.getRange(row, 1, 1, VISIT_COLS.length).setValues([vals]);
    else sh.appendRow(vals);
    try { lock.releaseLock(); } catch (e1) {}
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

// Newest first, for the admin's Visitors screen.
function visitorRows_(limit) {
  try {
    var sh = visitorSheet_();
    var last = sh.getLastRow();
    var n = Math.min(Math.max(1, parseInt(limit, 10) || 200), 1000);
    var out = [];
    if (last > 1) {
      var from = Math.max(2, last - n + 1);
      var data = sh.getRange(from, 1, last - from + 1, VISIT_COLS.length).getValues();
      var tz = Session.getScriptTimeZone();
      var str = function (v) { return (v == null) ? '' : String(v); };
      var at_ = function (r, n) { return r[vcol_(n)]; };
      for (var i = data.length - 1; i >= 0; i--) {
        var r = data[i];
        var when = r[0] instanceof Date ? Utilities.formatDate(r[0], tz, 'dd MMM yyyy, hh:mm a') : str(r[0]);
        out.push({
          arrived: when, minutes: at_(r, 'Minutes'),
          name: str(at_(r, 'Name')), mobile: str(at_(r, 'Mobile')), email: str(at_(r, 'Email')),
          place: str(at_(r, 'Place')), lat: at_(r, 'Latitude'), lng: at_(r, 'Longitude'),
          ip: str(at_(r, 'IP')), net: str(at_(r, 'Network')),
          device: str(at_(r, 'Device')), browser: str(at_(r, 'Browser')), screen: str(at_(r, 'Screen')),
          opened: str(at_(r, 'Rulings opened')), searched: str(at_(r, 'Searched for')),
          admin: !!at_(r, 'Admin'), visitor: str(at_(r, 'Visitor id'))
        });
      }
    }
    return { ok: true, rows: out, total: Math.max(0, last - 1), sheetUrl: visitorSheetUrl_() };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

// ── Admin PIN + email OTP reset ────────────────────────────────────────
var ADMIN_EMAIL = '<project account>'; // where reset codes are sent
function props() { return PropertiesService.getScriptProperties(); }
function currentPin() { return props().getProperty('ADMIN_PIN') || ADMIN_PIN; }

// Generate a 6-digit code, store it (10-min expiry) and email it to the admin.
function requestOtp() {
  var code = ('' + Math.floor(100000 + Math.random() * 900000));
  props().setProperty('OTP', code);
  props().setProperty('OTP_EXP', '' + (Date.now() + 10 * 60 * 1000));
  MailApp.sendEmail(ADMIN_EMAIL, 'Postal Rulings — admin PIN reset code',
    'Your PIN reset code is ' + code + '.\nIt is valid for 10 minutes.\nIf you did not request this, ignore this email.');
  return { ok: true };
}
// Verify the code and set a new PIN.
function resetPin(otp, newPin) {
  var code = props().getProperty('OTP');
  var exp = parseInt(props().getProperty('OTP_EXP') || '0', 10);
  if (!code || !otp || ('' + otp) !== code) return { ok: false, error: 'invalid' };
  if (Date.now() > exp) return { ok: false, error: 'expired' };
  if (!newPin || ('' + newPin).length < 4) return { ok: false, error: 'weak' };
  props().setProperty('ADMIN_PIN', '' + newPin);
  props().deleteProperty('OTP');
  props().deleteProperty('OTP_EXP');
  return { ok: true };
}

// ── Deleted / hidden rulings ───────────────────────────────────────────
// Stored as a JSON array of Drive file ids in the script property HIDDEN_IDS.
// TO DELETE OR RESTORE MANUALLY: Apps Script editor → Project Settings →
// Script properties → HIDDEN_IDS. Paste ids as ["id1","id2"] to hide them,
// or remove an id from the array to bring that ruling back.
function getHidden() {
  try { return JSON.parse(props().getProperty('HIDDEN_IDS') || '[]'); } catch (e) { return []; }
}
function putHidden(arr) {
  props().setProperty('HIDDEN_IDS', JSON.stringify(arr || []));
}

// ── Source files of deleted rulings ────────────────────────────────────
// A deleted ruling's file is moved to "Deleted Rulings" in My Drive, outside
// DOP-Circulars (override the folder with script property DELETED_FOLDER_ID).
// The folder it came from is noted in the file's description so a restore can
// put it back. A move keeps the file id, so links and saved edits still work.
var DELETED_FOLDER_NAME = 'Deleted Rulings';
function deletedFolder_() {
  var pid = props().getProperty('DELETED_FOLDER_ID');
  if (pid) { try { return DriveApp.getFolderById(pid); } catch (e) {} }
  var it = DriveApp.getRootFolder().getFoldersByName(DELETED_FOLDER_NAME);
  var f = it.hasNext() ? it.next() : DriveApp.createFolder(DELETED_FOLDER_NAME);
  props().setProperty('DELETED_FOLDER_ID', f.getId());
  return f;
}
function moveFile_(f, dest, fromId) {
  try { f.moveTo(dest); return true; } catch (e) {}
  try { dest.addFile(f); if (fromId) DriveApp.getFolderById(fromId).removeFile(f); return true; } catch (e2) {}
  return false;
}
function moveToDeleted_(id) {
  try {
    var f = DriveApp.getFileById(id), dest = deletedFolder_(), pid = '';
    var ps = f.getParents();
    if (ps.hasNext()) pid = ps.next().getId();
    if (pid === dest.getId()) return true;
    if (pid && !/^origin:/.test(String(f.getDescription() || ''))) { try { f.setDescription('origin:' + pid); } catch (eD) {} }
    return moveFile_(f, dest, pid);
  } catch (e) { return false; }
}
function restoreFromDeleted_(id) {
  try {
    var f = DriveApp.getFileById(id), dest = null;
    var m = /^origin:([\w-]+)/.exec(String(f.getDescription() || ''));
    if (m) { try { dest = DriveApp.getFolderById(m[1]); } catch (e) {} }
    if (!dest) dest = rootFolder();
    var ps = f.getParents(), pid = ps.hasNext() ? ps.next().getId() : '';
    if (pid === dest.getId()) return true;
    return moveFile_(f, dest, pid);
  } catch (e2) { return false; }
}
// Run once from the editor: moves the source file of every ruling already
// deleted into the Deleted Rulings folder. Safe to run again if it stops early.
function moveHiddenToDeletedFolder() {
  var ids = getHidden(), start = Date.now(), moved = 0, failed = 0, dfo = deletedFolder_();
  for (var i = 0; i < ids.length; i++) {
    if (Date.now() - start > 300000) { Logger.log('Time budget reached — run again to continue.'); break; }
    if (moveToDeleted_(ids[i])) moved++; else failed++;
  }
  var who = ''; try { who = Session.getEffectiveUser().getEmail(); } catch (eW) {}
  var out = { ok: true, deleted: ids.length, moved: moved, failed: failed, folder: dfo.getName(), folderUrl: dfo.getUrl(), inDriveOf: who };
  Logger.log(JSON.stringify(out));
  return out;
}
function getDupAllow_() {
  try { return JSON.parse(props().getProperty('DUP_ALLOW') || '{}') || {}; } catch (e) { return {}; }
}
function putDupAllow_(o) {
  props().setProperty('DUP_ALLOW', JSON.stringify(o || {}));
}

var OVERRIDES_FILE = '__rulings_overrides.json';
function overridesFile() {
  var root = extractDriveRoot_();
  var it = root ? root.getFilesByName(OVERRIDES_FILE) : DriveApp.getFilesByName(OVERRIDES_FILE);
  if (it.hasNext()) return it.next();
  return createOwned_(root, OVERRIDES_FILE, '{}', 'application/json');
}
function overrideFor_(id) {
  var all = getOverrides();
  return { ok: true, id: String(id), override: all[String(id)] || null };
}
function getOverrides() {
  try { return JSON.parse(overridesFile().getBlob().getDataAsString() || '{}'); } catch (e) { return {}; }
}
// Used before a save: a read that fails must stop the save, never look like
// an empty file (the save would then rewrite every post's edits from scratch).
function getOverridesStrict_() {
  var s;
  try { s = overridesFile().getBlob().getDataAsString(); } catch (e) { return null; }
  if (!s || !s.trim()) return {};
  try { return JSON.parse(s); } catch (e2) { return null; }
}
// Never writes a copy that has fewer posts than the saved one (that is how edits vanish),
// and keeps one dated backup per day (last 14) next to the file.
function ovBackup_(cur) {
  try {
    var day = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd'), root = extractDriveRoot_();
    if (props().getProperty('OV_BAK_DAY') === day) return;
    createOwned_(root, '__rulings_overrides_bak_' + day + '.json', JSON.stringify(cur), 'application/json');
    props().setProperty('OV_BAK_DAY', day);
    var it = (root || DriveApp.getRootFolder()).searchFiles("title contains '__rulings_overrides_bak_' and trashed = false"), fs = [];
    while (it.hasNext()) fs.push(it.next());
    fs.sort(function (a, b) { return String(b.getName()).localeCompare(String(a.getName())); });
    fs.slice(14).forEach(function (f) { try { f.setTrashed(true); } catch (e) {} });
  } catch (e) {}
}
// Safety net: any saved post found in one of the last 14 daily backups but missing from the live file is put back
// from the newest backup that holds it. Run it by hand, or add a daily time-driven trigger on guardOverrides.
function guardOverrides() {
  var cur = getOverridesStrict_(); if (!cur) { Logger.log('Server copy unreadable.'); return { ok: false }; }
  var root = extractDriveRoot_(), it = (root || DriveApp.getRootFolder()).searchFiles("title contains '__rulings_overrides_bak_' and trashed = false"), fs = [];
  while (it.hasNext()) fs.push(it.next());
  fs.sort(function (a, b) { return String(b.getName()).localeCompare(String(a.getName())); });
  var back = {};
  fs.slice(0, 14).forEach(function (f) {
    var o; try { o = JSON.parse(f.getBlob().getDataAsString() || '{}'); } catch (e) { return; }
    Object.keys(o).forEach(function (id) { if (!cur[id] && !back[id] && o[id]) back[id] = o[id]; });
  });
  var ids = Object.keys(back);
  if (!ids.length) { Logger.log('Nothing missing: all saved posts in the backups are present.'); return { ok: true, restored: 0 }; }
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var now = getOverridesStrict_(); if (!now) return { ok: false };
    ids.forEach(function (id) { if (!now[id]) { now[id] = back[id]; now[id].updatedAt = Date.now(); } });
    putOverrides(now);
  } finally { lock.releaseLock(); }
  ids.forEach(function (id) { Logger.log('RESTORED ' + id + ' | ' + (back[id].title || '')); });
  try { MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Rulings: ' + ids.length + ' saved post(s) were missing and restored', ids.map(function (id) { return (back[id].title || id); }).join('\n')); } catch (eM) {}
  return { ok: true, restored: ids.length };
}
function putOverrides(obj, allowShrink) {
  var cur = getOverridesStrict_();
  if (cur) {
    if (!allowShrink && Object.keys(cur).length > Object.keys(obj || {}).length) throw new Error('Refused to save: it would drop ' + (Object.keys(cur).length - Object.keys(obj || {}).length) + ' saved post(s).');
    if (Object.keys(cur).length) ovBackup_(cur);
  }
  overridesFile().setContent(JSON.stringify(obj));
  // Saved answers and the answering copy of the edits start fresh.
  try { props().setProperty('ANS_VER', String(Date.now())); CacheService.getScriptCache().remove('ask_ov_n'); } catch (eV) {}
}

// Extract text from ONE file via Google OCR. Lazy: called per file.
// Hardened: tries text-blob read, then OCR via Advanced Drive (v2 insert /
// v3 create), and always returns a JSON message instead of throwing.
// Public entry: serve the cached extraction when there is one, otherwise
// extract, then remember both the text (for search) and the full markup (so
// the next reader — on any device — gets the document in about a second
// instead of waiting for a Drive conversion or an OCR pass).
function extractText(id, fresh) {
  if (!fresh) {
    var c = docCacheGet_(id);
    if (c) return { id: id, name: c.name, url: c.url, text: c.text,
                    html: c.html, ocr: !!c.ocr, cached: true };
  }
  // One conversion per post at a time: a retry (or a second reader) waits for
  // the running one instead of starting another that slows both down.
  var sc = CacheService.getScriptCache(), mk = 'ext_' + id;
  try {
    var run = +(sc.get(mk) || 0);
    if (run && Date.now() - run < 150000) {
      for (var w = 0; w < 14; w++) {
        Utilities.sleep(3000);
        var c2 = docCacheGet_(id);
        if (c2) return { id: id, name: c2.name, url: c2.url, text: c2.text, html: c2.html, ocr: !!c2.ocr, cached: true };
        if (!sc.get(mk)) break;
      }
      var c3 = docCacheGet_(id);
      if (c3) return { id: id, name: c3.name, url: c3.url, text: c3.text, html: c3.html, ocr: !!c3.ocr, cached: true };
      return { id: id, text: '', pending: true, note: 'This document is still being prepared. Open it again in a minute.' };
    }
    sc.put(mk, String(Date.now()), 150);
  } catch (eM) {}
  var r = extractTextRaw_(id);
  try { sc.remove(mk); } catch (eR) {}
  try {
    if (r && r.text && r.text.trim()) {
      cacheText_(id, r.text);
      if (!r.override) docCachePut_(id, r);   // corrections are served live
    }
  } catch (e) {}
  return r;
}

// ── Extracted-document cache ──────────────────────────────────────────
// One small JSON per file in a hidden Drive folder: text + HTML as extracted.
// Keyed by file id and versioned, so an extraction-logic change invalidates
// every stored copy at once. Bump DOC_CACHE_V when extraction changes.
var DOC_CACHE_FOLDER = '__rulings_docs';
var DOC_CACHE_V      = 7; // bumped: short header/address lines no longer get prose spacing

// Create a file in the extracted-posts Drive, owned by blogofrulings2 when the
// helper is set up; falls back to creating it directly.
function helperCall_(payload) {
  if (!STORAGE_HELPER_URL) return null;
  try {
    payload.key = STORAGE_HELPER_KEY;
    var res = UrlFetchApp.fetch(STORAGE_HELPER_URL, { method: 'post', contentType: 'text/plain;charset=utf-8',
      payload: JSON.stringify(payload), muteHttpExceptions: true, followRedirects: true });
    var txt = res.getContentText() || '';
    var d = null; try { d = JSON.parse(txt); } catch (eP) {}
    if (!(d && d.ok)) _helperErr = 'HTTP ' + res.getResponseCode() + ': ' + ((d && d.error) || txt.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200));
    return (d && d.ok) ? d : null;
  } catch (e) { _helperErr = String(e); return null; }
}
var _helperErr = '';
function createOwned_(folder, name, content, mime) {
  var ext = extractDriveRoot_();
  if (!folder) folder = ext;
  if (folder && ext) {
    var d = helperCall_({ action: 'create', folderId: folder.getId(), name: name, content: String(content), mime: mime || 'application/json' });
    if (d && d.id) { try { return DriveApp.getFileById(d.id); } catch (e) {} }
  }
  return folder ? folder.createFile(name, content, mime) : DriveApp.createFile(name, content, mime);
}
function deleteForever_(f) {
  try { if (Drive.Files.remove) { Drive.Files.remove(f.getId()); return; } } catch (e) {}
  try { f.setTrashed(true); } catch (e2) {}
}
// Reachable = the helper answered ok. Its email may be blank on personal
// accounts, so ownership is then confirmed from a test file it creates.
function helperOwner_() {
  var d = helperCall_({ action: 'whoami' });
  if (!d) return '';
  var em = String(d.email || '').toLowerCase();
  if (em) return em;
  var root = extractDriveRoot_();
  if (!root) return 'helper (owner unknown)';
  var t = helperCall_({ action: 'create', folderId: root.getId(), name: '__helper_check__.txt', content: 'ok', mime: 'text/plain' });
  if (!t || !t.id) return '';
  try {
    var f = DriveApp.getFileById(t.id);
    em = String(f.getOwner().getEmail() || '').toLowerCase();
    try { f.setTrashed(true); } catch (e1) {}
  } catch (e2) {}
  return em || 'helper (owner unknown)';
}
// One-time: every file in the extracted-posts folder still owned by this
// account is re-created by blogofrulings2 (same name, same folder) and the
// original is deleted permanently, so its storage is released here.
// Time-budgeted; continues on its own every minute until done.
function adoptStorage() {
  var root = extractDriveRoot_();
  if (!root) return { ok: false, error: 'EXTRACT_DRIVE_FOLDER_ID is not set.' };
  var owner2 = helperOwner_();
  if (!owner2) return { ok: false, error: STORAGE_HELPER_URL ? 'Storage helper did not answer — ' + _helperErr : 'STORAGE_HELPER_URL is empty in Code.gs. Paste the helper\'s /exec URL there and deploy a new version.' };
  var me = String(Session.getEffectiveUser().getEmail() || '').toLowerCase();
  // Stops well inside the 6-minute limit; only files this account owns are
  // listed (a Drive query), so finished files cost nothing on later runs.
  var start = Date.now(), budget = 200000, moved = 0, failed = 0, left = false;
  var over = function () { if (Date.now() - start > budget) { left = true; return true; } return false; };
  var q = "'" + me + "' in owners and trashed = false";
  var folders = [root];
  while (folders.length && !over()) {
    var folder = folders.shift();
    var fi = folder.searchFiles(q);
    while (fi.hasNext() && !over()) {
      var f = fi.next(), d = null, mime = f.getMimeType();
      try {
        if (/json|text|xml|javascript/i.test(mime)) {
          d = helperCall_({ action: 'create', folderId: folder.getId(), name: f.getName(), content: f.getBlob().getDataAsString(), mime: mime });
        } else {
          d = helperCall_({ action: 'copy', fileId: f.getId(), folderId: folder.getId(), name: f.getName() });
        }
      } catch (eF) { d = null; }
      if (d && d.id) { deleteForever_(f); moved++; } else failed++;
    }
    var sf = folder.getFolders();
    while (sf.hasNext()) folders.push(sf.next());
  }
  _extractFolder = null;
  try {
    ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'adoptStorage') ScriptApp.deleteTrigger(t); });
    if (left) ScriptApp.newTrigger('adoptStorage').timeBased().after(60 * 1000).create();
  } catch (eT) {}
  return { ok: true, owner: owner2, movedThisRun: moved, failed: failed, continuing: left,
           note: left ? 'Still moving; it continues by itself every minute. Open this link again later to check.' : 'All files are now owned by ' + owner2 + '.' };
}

// Leftover "__rulings_docs" folders anywhere in this account's Drive (from
// before the move) are handed to blogofrulings2's document cache; originals
// are deleted permanently and the empty folder is removed. Time-budgeted;
// continues by itself every minute until done.
function sweepDocs() {
  var root = extractDriveRoot_();
  if (!root) return { ok: false, error: 'EXTRACT_DRIVE_FOLDER_ID is not set.' };
  if (!helperOwner_()) return { ok: false, error: 'Storage helper not reachable - ' + _helperErr };
  var dest = docCacheFolder_(), destId = dest.getId();
  var have = {};
  var di = dest.getFiles();
  while (di.hasNext()) have[di.next().getName()] = 1;
  var start = Date.now(), moved = 0, dup = 0, failed = 0, left = false, folders = 0;
  var fit = DriveApp.getFoldersByName(DOC_CACHE_FOLDER);
  while (fit.hasNext() && !left) {
    var fo = fit.next();
    if (fo.getId() === destId) continue;
    folders++;
    var fi = fo.getFiles();
    while (fi.hasNext()) {
      if (Date.now() - start > 200000) { left = true; break; }
      var f = fi.next(), nm = f.getName();
      if (have[nm]) { deleteForever_(f); dup++; continue; }
      var d = helperCall_({ action: 'create', folderId: destId, name: nm, content: f.getBlob().getDataAsString(), mime: 'application/json' });
      if (d && d.id) { have[nm] = 1; deleteForever_(f); moved++; } else failed++;
    }
    if (!left && !fo.getFiles().hasNext() && !fo.getFolders().hasNext()) { try { fo.setTrashed(true); } catch (eT) {} }
  }
  try {
    ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'sweepDocs') ScriptApp.deleteTrigger(t); });
    if (left) ScriptApp.newTrigger('sweepDocs').timeBased().after(60 * 1000).create();
  } catch (eT2) {}
  return { ok: true, leftoverFolders: folders, movedThisRun: moved, alreadyThere: dup, failed: failed, continuing: left,
           note: left ? 'Still moving; it continues by itself every minute.' : (folders ? 'Leftover document cache moved to blogofrulings2.' : 'No leftover document cache found.') };
}

// Folder in the second Drive (blogofrulings2), reached purely by sharing — the
// script keeps running as <project account>.
function extractDriveRoot_() {
  if (!EXTRACT_DRIVE_FOLDER_ID) return null;
  try { return DriveApp.getFolderById(EXTRACT_DRIVE_FOLDER_ID); } catch (e) { return null; }
}
function extractFolder_() {
  if (_extractFolder) return _extractFolder;
  var ext = extractDriveRoot_();
  if (ext) { _extractFolder = ext; return _extractFolder; }
  var parent = null;
  try { parent = rootFolder(); } catch (e) { parent = null; }
  try {
    var it = parent ? parent.getFoldersByName(EXTRACT_FOLDER_NAME) : DriveApp.getFoldersByName(EXTRACT_FOLDER_NAME);
    _extractFolder = it.hasNext() ? it.next()
      : (parent ? parent.createFolder(EXTRACT_FOLDER_NAME) : DriveApp.createFolder(EXTRACT_FOLDER_NAME));
  } catch (e2) {
    _extractFolder = DriveApp.getRootFolder();
  }
  return _extractFolder;
}
var _extractFolder = null;
// Move a file the extraction created into the extracted-posts folder, so it is
// never left loose in a circulars folder.
function stashExtract_(fileOrId) {
  try {
    var f = (typeof fileOrId === 'string') ? DriveApp.getFileById(fileOrId) : fileOrId;
    if (!f) return f;
    var target = extractFolder_();
    target.addFile(f);
    var ps = f.getParents();
    while (ps.hasNext()) { var p = ps.next(); if (p.getId() !== target.getId()) { try { p.removeFile(f); } catch (e1) {} } }
    return f;
  } catch (e) { return null; }
}
function docCacheFolder_() {
  var parent = extractFolder_();
  var it = parent.getFoldersByName(DOC_CACHE_FOLDER);
  return it.hasNext() ? it.next() : parent.createFolder(DOC_CACHE_FOLDER);
}
var DOC_BUCKETS = 40;
function docBucket_(id) { var x = 5381; id = String(id); for (var i = 0; i < id.length; i++) x = ((x * 33) ^ id.charCodeAt(i)) >>> 0; return x % DOC_BUCKETS; }
// One Drive file per bucket, rebuilt when older than a day or when posts in it
// have no copy yet. Served as-is (a single file read).
function docPack_(b) {
  b = Math.max(0, Math.min(DOC_BUCKETS - 1, b));
  var name = '__pack_' + b + '.json', fo = docCacheFolder_(), file = null, cur = null;
  try { var it = fo.getFilesByName(name); if (it.hasNext()) { file = it.next(); } } catch (e0) {}
  var raw0 = null;
  if (file) { try { raw0 = file.getBlob().getDataAsString(); cur = JSON.parse(raw0 || 'null'); } catch (e1) { cur = null; } }
  var age = cur && cur.at ? Date.now() - cur.at : 1e12;
  if (cur && cur.done && age < 24 * 3600 * 1000 && cur.v === DOC_CACHE_V) return raw0;
  if (!softLock_('pack' + b, 120)) return raw0 || JSON.stringify({ ok: true, docs: {}, busy: true });
  var items = (indexPayload_().items || []).filter(function (it) { return docBucket_(it.id) === b; });
  var docs = (cur && cur.v === DOC_CACHE_V && age < 24 * 3600 * 1000 && cur.docs) ? cur.docs : {}, t0 = Date.now(), done = true;
  items.forEach(function (it) {
    if (docs[it.id]) return;
    if (Date.now() - t0 > 60000) { done = false; return; }
    var d = docCacheGet_(it.id); if (d && d.text) docs[it.id] = { text: d.text, html: d.html || '' };
  });
  var live = {}; items.forEach(function (it) { live[it.id] = 1; });
  Object.keys(docs).forEach(function (id) { if (!live[id]) delete docs[id]; });
  var out = JSON.stringify({ ok: true, v: DOC_CACHE_V, at: Date.now(), done: done, docs: docs });
  try { if (file) file.setContent(out); else createOwned_(fo, name, out, 'application/json'); } catch (e2) {}
  softUnlock_('pack' + b);
  return out;
}
// A named "busy" flag for background jobs. They must not take the script lock:
// it is the one saves wait on, and a job holding it for minutes made saves
// fail with "busy, try again".
function softLock_(name, ttlSec) { var c = CacheService.getScriptCache(), k = 'SL_' + name; if (c.get(k)) return false; c.put(k, '1', ttlSec); return true; }
function softUnlock_(name) { try { CacheService.getScriptCache().remove('SL_' + name); } catch (e) {} }
function docCacheGet_(id) {
  try {
    var o = askCached_('ov', 300, function () { return getOverrides(); })[id];
    if (o && (o.text || o.html)) return null;  // a saved correction outranks it
    // Kept in the script cache for 6 hours too: a Drive read takes seconds.
    var hot = bigCacheGet_('doc_' + id);
    if (hot) { try { var dh = JSON.parse(hot); if (dh && dh.v === DOC_CACHE_V && dh.text) return dh; } catch (eH) {} }
    var it = docCacheFolder_().getFilesByName(id + '.json');
    if (!it.hasNext()) return null;
    var raw = it.next().getBlob().getDataAsString() || 'null';
    var d = JSON.parse(raw);
    if (!d || d.v !== DOC_CACHE_V || !d.text) return null;
    if (raw.length < 400000) bigCachePut_('doc_' + id, raw, 21600);
    return d;
  } catch (e) { return null; }
}
// ── Table repair for posts already converted. Goes through every post's
// saved copy; where Drive flattened a table into loose lines (and the admin
// has not corrected the text), Gemini reads the PDF for its tables and the
// saved copy is updated. Runs in 5-minute batches, continuing on its own.
// Start: <exec-url>?tidy=tables&pin=<ADMIN_PIN>  (add &restart=1 to start over)
// Admin "AI tables" on one post: Gemini reads the PDF for every table and
// they replace the loose lines in the current text (the saved correction when
// there is one, else the extraction). Returns the new html/text; the saved
// copy of an uncorrected post is updated here, a correction is saved by the app.
function aiTablesFile_(id) {
  if (!id) return { ok: false, error: 'No file.' };
  var ov = getOverrides()[id], hasOv = !!(ov && ((ov.html || '').replace(/<[^>]+>/g, '').trim() || (ov.text || '').trim()));
  var base = hasOv ? { html: ov.html || textToHtml_(ov.text || ''), text: ov.text || '' } : extractText(id, false);
  if (!base || !base.html) return { ok: false, error: 'The post has no text yet. Re-convert it first.' };
  var r = annexTablesFetch_(id, true);
  if (!r.ok) return { ok: false, error: r.error || 'No tables found in the PDF.' };
  var before = (base.html.match(/<table\b/gi) || []).length;
  var html = mergeAnnexTables_(base.html, r.tables), added = (html.match(/<table\b/gi) || []).length - before;
  var text = String(html).replace(/<(br|\/p|\/div|\/li|\/tr|\/h\d)\b[^>]*>/gi, '\n').replace(/<\/t[dh]>/gi, '\t').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/[ ]+/g, ' ').replace(/\n\s*\n+/g, '\n\n').trim();
  if (!hasOv && added > 0) {
    try { var d0 = docCacheGet_(id) || {}; docCachePut_(id, { name: d0.name || base.name || '', url: d0.url || base.url || '', text: base.text || text, html: html, ocr: !!d0.ocr }); } catch (eP) {}
  }
  return { ok: true, html: html, text: base.text || text, tablesFound: r.tables.length, added: added, correction: hasOv };
}
var PDFX_FILE = '__rulings_pdfx.json';
function pdfxLoad_() { try { var it = docCacheFolder_().getFilesByName(PDFX_FILE); return it.hasNext() ? (JSON.parse(it.next().getBlob().getDataAsString() || '{}') || {}) : {}; } catch (e) { return {}; } }
function pdfxMark_(id, how) {
  var lock = LockService.getScriptLock(); try { lock.waitLock(20000); } catch (e) {}
  try {
    var m = pdfxLoad_(); m[id] = how + ':' + Date.now();
    var fo = docCacheFolder_(), it = fo.getFilesByName(PDFX_FILE), body = JSON.stringify(m);
    if (it.hasNext()) it.next().setContent(body); else fo.createFile(PDFX_FILE, body, 'application/json');
  } finally { try { lock.releaseLock(); } catch (e2) {} }
}
var _gemLastErr = '';
var TBLFIX_V = 2; // bumped: one-cell-per-line tables are now found too, so every post is checked again
// The work runs only in the background (a time trigger every minute), never inside the web request,
// so opening the link can no longer hit Apps Script's time limit. Progress is saved after every post,
// and a post is counted as done before Gemini is asked, so one very large PDF can never stall the run.
function tablesFixState_() { try { return JSON.parse(props().getProperty('TABLES_FIX') || 'null'); } catch (e) { return null; } }
function tablesFixSchedule_() {
  var have = ScriptApp.getProjectTriggers().filter(function (t) { return t.getHandlerFunction() === 'tablesFixRun'; });
  if (have.length > 1) have.slice(1).forEach(function (t) { ScriptApp.deleteTrigger(t); });
  if (!have.length) ScriptApp.newTrigger('tablesFixRun').timeBased().after(60 * 1000).create();
}
function tablesFixReport_(st, of) {
  st = st || { i: 0, checked: 0, fixed: 0, names: [] };
  return { ok: true, done: !!st.done, checked: st.checked || 0, of: of || st.of || 0, fixed: st.fixed || 0,
    names: (st.names || []).slice(-30), lastRun: st.lastRun ? new Date(st.lastRun).toISOString() : '', error: st.lastError || '',
    pausedUntil: st.pausedUntil && st.pausedUntil > Date.now() ? new Date(st.pausedUntil).toISOString() : '',
    note: st.done ? 'Finished.' : (st.pausedUntil && st.pausedUntil > Date.now() ? 'Paused for Gemini\'s free-tier limit; it carries on by itself.' : 'Working in the background every minute. Open this link again to see progress.') };
}
function tablesFixRun(fromWeb) {
  var pr = props(), st = tablesFixState_();
  if (!st) { st = { i: 0, fixed: 0, checked: 0, skipped: 0, started: Date.now(), names: [] }; pr.setProperty('TABLES_FIX', JSON.stringify(st)); }
  if (fromWeb === true) {                       // the web link only reports and makes sure the run is scheduled
    if (!st.done) tablesFixSchedule_();
    return tablesFixReport_(st);
  }
  if (st.done) return tablesFixReport_(st);
  // Schedule the next run first: even if this one is stopped by the time limit, the work goes on.
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'tablesFixRun') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('tablesFixRun').timeBased().after(60 * 1000).create();
  if (st.pausedUntil && Date.now() < st.pausedUntil) return tablesFixReport_(st);
  if (!softLock_('tablesfix', 330)) return tablesFixReport_(st);
  var t0 = Date.now(), BUDGET = 270000, GEM_MS = 150000;   // stop well inside the 6-minute limit
  try {
    var items = (indexPayload_().items || []), ov = getOverrides(), fo = docCacheFolder_();
    st.of = items.length;
    while (st.i < items.length && Date.now() - t0 < BUDGET) {
      var it = items[st.i], id = it.id, o = ov[id];
      st.i++; st.checked++; st.lastRun = Date.now();
      pr.setProperty('TABLES_FIX', JSON.stringify(st));
      if (o && (o.text || o.html)) { st.skipped++; continue; }
      var fi = fo.getFilesByName(id + '.json'); if (!fi.hasNext()) continue;
      var file = fi.next(), d = null;
      try { d = JSON.parse(file.getBlob().getDataAsString() || 'null'); } catch (eJ) {}
      if (!d || !d.html || (+d.tblFix || 0) >= TBLFIX_V || d.src === 'pdfjs') continue;
      // Gemini can take a couple of minutes on one PDF: start it only with enough time left.
      if (Date.now() - t0 > BUDGET - GEM_MS && looseTables_(d.html)) { st.i--; st.checked--; break; }
      d.tblFix = TBLFIX_V;
      try { file.setContent(JSON.stringify(d)); } catch (eM) {}   // marked first: a PDF that times out is not retried for ever
      var before = (d.html.match(/<table\b/gi) || []).length, html2 = d.html;
      _gemLastErr = '';
      try { html2 = annexTables_(id, d.html, d.text); } catch (eA) { st.lastError = String((eA && eA.message) || eA).slice(0, 200); }
      // Gemini's free-tier limit: this post is not done; pick it up again in 30 minutes.
      if (/busy|limit|quota|429|overloaded/i.test(_gemLastErr)) {
        d.tblFix = 0; try { file.setContent(JSON.stringify(d)); } catch (eM2) {}
        st.i--; st.checked--; st.lastError = 'Gemini limit reached; paused for 30 minutes. ' + _gemLastErr.slice(0, 120);
        st.pausedUntil = Date.now() + 30 * 60 * 1000;
        pr.setProperty('TABLES_FIX', JSON.stringify(st));
        ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'tablesFixRun') ScriptApp.deleteTrigger(t); });
        ScriptApp.newTrigger('tablesFixRun').timeBased().after(30 * 60 * 1000 + 30000).create();
        break;
      }
      if ((html2.match(/<table\b/gi) || []).length > before) {
        d.html = html2; d.at = Date.now(); st.fixed++; st.names.push(String(d.name || id).slice(0, 80)); if (st.names.length > 200) st.names.shift();
        var sd = JSON.stringify(d); file.setContent(sd);
        try { if (sd.length < 400000) bigCachePut_('doc_' + id, sd, 21600); } catch (eH2) {}
      }
      pr.setProperty('TABLES_FIX', JSON.stringify(st));
    }
    st.done = st.i >= items.length;
    pr.setProperty('TABLES_FIX', JSON.stringify(st));
  } finally { softUnlock_('tablesfix'); }
  if (st.done) {
    ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'tablesFixRun') ScriptApp.deleteTrigger(t); });
    try { pr.setProperty('ANS_VER', String(Date.now())); } catch (eV) {}
  }
  return tablesFixReport_(st);
}
function docCachePut_(id, r) {
  try {
    var body = JSON.stringify({ v: DOC_CACHE_V, id: id, name: r.name || '',
      url: r.url || '', text: r.text || '', html: r.html || '',
      ocr: !!r.ocr, at: Date.now() });
    var fo = docCacheFolder_();
    var it = fo.getFilesByName(id + '.json');
    try { if (body.length < 400000) bigCachePut_('doc_' + id, body, 21600); } catch (eH) {}
    if (it.hasNext()) it.next().setContent(body);
    else createOwned_(fo, id + '.json', body, 'application/json');
  } catch (e) {}
}
function docCacheDrop_(id) {
  try {
    var it = docCacheFolder_().getFilesByName(id + '.json');
    while (it.hasNext()) it.next().setTrashed(true);
  } catch (e) {}
}

function extractTextRaw_(id, opts) {
  var name = '', url = '', mime = '';
  // Background search pass: only the plain text is needed, so the display work (links,
  // pictures, tables, HTML) is skipped. That work is what made some files take minutes.
  var textOnly = !!(opts && opts.textOnly);
  try {
    var file = DriveApp.getFileById(id);
    name = file.getName();
    mime = file.getMimeType();
    url = file.getUrl();

    // 0. A saved user correction wins — return it and skip OCR entirely. It
    //    stores plain text only, so for a PDF the link annotations are read and
    //    applied to the corrected text; otherwise the correction would silently
    //    strip every hyperlink from the document.
    // A blank saved "correction" (text and html both empty) is not a real
    // edit — most likely a failed extraction that got written to overrides
    // at some point — and it was permanently blocking every later attempt to
    // extract this file, including the admin's own Re-convert button.
    // A blank saved "correction" (text and html both empty of real content)
    // is not a real edit — most likely a failed extraction that got written
    // to overrides at some point — and it was permanently blocking every
    // later attempt to extract this file, including the admin's own
    // Re-convert button. html is stripped of tags/&nbsp; before the check,
    // since an empty paragraph shell ("<p>&nbsp;</p>") reads as non-blank by
    // a plain truthiness/trim test.
    // Re-convert asks for the file itself, so the saved copy is skipped there.
    var saved = (opts && opts.ignoreSaved) ? null : getOverrides()[id];
    if (saved) {
      var sTextEmpty = !(saved.text && saved.text.trim());
      var sHtmlEmpty = !(saved.html && saved.html.replace(/<[^>]*>/g, '').replace(/&nbsp;/gi, ' ').trim());
      if (sTextEmpty && sHtmlEmpty) saved = null;
    }
    if (saved) {
      var oHtml = saved.html || '';
      if (mime.indexOf('pdf') >= 0) {
        if (!oHtml && saved.text) oHtml = textToHtml_(saved.text);
        try {
          var oUris = extractPdfUris_(file.getBlob());
          if (oUris.length && oHtml) oHtml = attachPdfLinks_(oHtml, oUris);
        } catch (e0) {}
      }
      return { id: id, name: name, url: url, text: saved.text || '', html: oHtml, override: saved };
    }

    // 1. Native Google Doc — read directly, no write access needed. A Doc whose
    //    filename still ends in .docx must not fall through to the import
    //    branch below: Drive refuses to OCR a file that is already a Doc.
    if (mime === 'application/vnd.google-apps.document') {
      var gdoc = DocumentApp.openById(id);
      var gHtml = '';
      if (!textOnly) { try { gHtml = docToHtml_(gdoc); } catch (eG) { gHtml = ''; } }
      var gText = '';
      try { gText = gdoc.getBody().getText(); } catch (eG2) { gText = ''; }
      if (!gText.trim() && !gHtml) {
        return { id: id, name: name, url: url, text: '',
          note: 'This Google Doc has no readable text. Use "Open in Drive" to view it.' };
      }
      return { id: id, name: name, url: url, text: gText, html: gHtml };
    }
    // Any other native Google file (Sheet, Slide, Form, Drawing) cannot be
    // imported or OCR'd — say so rather than failing on a Drive API error.
    if (mime.indexOf('application/vnd.google-apps') === 0) {
      return { id: id, name: name, url: url, text: '',
        note: 'Text preview is not available for this Google file type. Use "Open in Drive" to view it.' };
    }
    // 2. Plain-text family — read the blob straight, no OCR.
    if (mime.indexOf('text/') === 0 || mime.indexOf('json') >= 0 || mime.indexOf('csv') >= 0) {
      return { id: id, name: name, url: url, text: file.getBlob().getDataAsString() };
    }
    // 2b. Modern .docx is a zip of its own XML — read it directly instead of
    // asking Drive to convert it to a Google Doc first. That conversion step
    // is where fidelity (fonts, some images, highlight colours) was being
    // lost; the file's own markup has all of it already.
    if (isModernDocx_(mime, name)) {
      var dr = null;
      try { dr = extractDocx_(file.getBlob()); } catch (eDx) { dr = null; }
      if (dr && ((dr.text && dr.text.trim()) || (dr.html && dr.html.indexOf('<img') >= 0))) {
        return { id: id, name: name, url: url, text: dr.text || '', html: dr.html || '', imgStats: dr.imgStats };
      }
      // Fell through: an unreadable or unusual .docx falls back to the
      // normal Drive-conversion path below rather than reporting nothing.
    }
    // 3. PDFs, images and word-processor files (Word, RTF, ODT) can be read.
    //    Word files convert straight to a Google Doc, so their fonts, tables
    //    and alignment survive without any OCR guessing.
    var isOffice = /wordprocessingml|msword|rtf|opendocument\.text|application\/vnd\.ms-word/i.test(mime) ||
                   (/\.(docx?|rtf|odt)$/i.test(name) && mime.indexOf('application/vnd.google-apps') < 0);
    if (mime.indexOf('pdf') < 0 && mime.indexOf('image') < 0 && !isOffice) {
      return { id: id, name: name, url: url, text: '',
        note: 'Text preview is available for PDF, image and Word files. Use "Open in Drive" to view this file type.' };
    }

    // TWO-PASS EXTRACTION.
    //  Pass 1 — CONVERT: import the PDF as a Google Doc with NO ocr flag. For a
    //   PDF that already carries a text layer (all digitally-issued OMs do),
    //   Drive converts EVERY page and keeps table structure. No page limit.
    //  Pass 2 — OCR (ocr:true) only if pass 1 found no text, i.e. a scanned PDF
    //   or an image. Drive's OCR pass reads the FIRST PAGE ONLY; that limit is
    //   Google's, not ours, and cannot be raised through this API.
    var blob = file.getBlob();
    try { if (mime) blob.setContentType(mime); } catch (eCT) {}   // a blob with a lost
    // content type makes Drive reject the OCR request outright
    var isPdf = mime.indexOf('pdf') >= 0;
    // Read the link annotations BEFORE the blob is handed to the Drive
    // conversion below: that call consumes the blob's stream, and every later
    // read of it comes back empty.
    var pdfUris = [];
    if (isPdf && !textOnly) { try { pdfUris = extractPdfUris_(blob); } catch (eU) { pdfUris = []; } }
    var text = '', html = '', ocrErr = null, usedOcr = false, restErr = null, imgStats = null;

    if (!Drive.Files || (typeof Drive.Files.insert !== 'function' && typeof Drive.Files.create !== 'function')) {
      return { id: id, name: name, url: url, text: '',
        error: 'Drive advanced service is not enabled. In the editor: Services (+) → add "Drive API" (identifier: Drive), Save, then Deploy a new version.' };
    }

    function importAs_(opts, tag) {
      var title = '__tmp_' + tag + '_' + id;
      // Scratch conversions are created straight inside Extracted Posts, so a
      // run that is cut off midway never leaves them loose in My Drive.
      var tmpPar = ''; try { tmpPar = extractFolder_().getId(); } catch (eTp) {}
      try {
        if (typeof Drive.Files.insert === 'function') {
          var m2 = { title: title, mimeType: 'application/vnd.google-apps.document' };
          if (tmpPar) m2.parents = [{ id: tmpPar }];
          return Drive.Files.insert(m2, blob, opts);      // Advanced Drive v2
        }
        var m3 = { name: title, mimeType: 'application/vnd.google-apps.document' };
        if (tmpPar) m3.parents = [tmpPar];
        return Drive.Files.create(m3, blob, opts);        // Advanced Drive v3
      } catch (e) {
        // Drive v3 rejects the OCR flag on a Docs-format target. The v2 REST
        // endpoint still accepts convert+ocr, so it is tried directly before
        // giving up.
        var viaRest = restImport_(title, opts);
        if (viaRest) return viaRest;
        ocrErr = e; return null;
      }
    }

    function restImport_(title, opts) {
      var attempts = [];
      var wantOcr = !!(opts && opts.ocr);
      // v2 upload (convert + ocr), then v3 upload (ocr), then a plain upload
      // followed by a Docs-format copy \u2014 whichever the account's Drive accepts.
      attempts.push({ v: 2, url: 'https://www.googleapis.com/upload/drive/v2/files?uploadType=multipart&convert=true'
        + (wantOcr ? '&ocr=true&ocrLanguage=' + (opts.ocrLanguage || 'en') : ''),
        meta: { title: title, mimeType: 'application/vnd.google-apps.document' } });
      attempts.push({ v: 3, url: 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart'
        + (wantOcr ? '&ocr=true&ocrLanguage=' + (opts.ocrLanguage || 'en') : ''),
        meta: { name: title, mimeType: 'application/vnd.google-apps.document' } });
      for (var a = 0; a < attempts.length; a++) {
        try {
          var at = attempts[a];
          var boundary = 'rlbnd' + Date.now() + a;
          var pre = Utilities.newBlob('--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n').getBytes();
          var meta = Utilities.newBlob(JSON.stringify(at.meta)).getBytes();
          var mid = Utilities.newBlob('\r\n--' + boundary + '\r\nContent-Type: ' + (mime || 'application/octet-stream') + '\r\n\r\n').getBytes();
          var post = Utilities.newBlob('\r\n--' + boundary + '--\r\n').getBytes();
          var payload = Utilities.newBlob([].concat(pre, meta, mid, blob.getBytes(), post)).getBytes();
          var res = UrlFetchApp.fetch(at.url, { method: 'post',
            contentType: 'multipart/related; boundary=' + boundary,
            payload: payload, muteHttpExceptions: true,
            headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } });
          var body = res.getContentText() || '';
          var out = {};
          try { out = JSON.parse(body); } catch (eP) {}
          if (out && out.id) return out;
          restErr = 'Drive v' + at.v + ': ' + body.substring(0, 300);
        } catch (eR) { restErr = String(eR).substring(0, 300); }
      }
      // Last resort: upload the scan untouched, then ask Drive to copy it into
      // Docs format with OCR \u2014 the path the Drive web app itself uses.
      try {
        var raw = DriveApp.createFile(blob.setName(title + '_raw'));
        stashExtract_(raw);
        var cp = UrlFetchApp.fetch('https://www.googleapis.com/drive/v2/files/' + raw.getId()
          + '/copy?convert=true' + (wantOcr ? '&ocr=true&ocrLanguage=' + (opts.ocrLanguage || 'en') : ''),
          { method: 'post', contentType: 'application/json',
            payload: JSON.stringify({ title: title, mimeType: 'application/vnd.google-apps.document' }),
            muteHttpExceptions: true,
            headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } });
        var cbody = cp.getContentText() || '';
        try { raw.setTrashed(true); } catch (eT) {}
        var cout = {};
        try { cout = JSON.parse(cbody); } catch (eP2) {}
        if (cout && cout.id) return cout;
        restErr = 'Drive copy: ' + cbody.substring(0, 300);
      } catch (eC) { restErr = String(eC).substring(0, 300); }
      return null;
    }

    function readAndTrash_(doc) {
      if (!doc) return;
      if (doc.id) stashExtract_(doc.id);
      try {
        var tmp = DocumentApp.openById(doc.id);
        text = tmp.getBody().getText();
        imgStats = { left: 7000000, found: 0, embedded: 0, skipped: 0 };
        if (!textOnly) html = docToHtml_(tmp, imgStats);   // keeps tables the conversion recognised
      } catch (e2) {}
      try { DriveApp.getFileById(doc.id).setTrashed(true); } catch (e3) {}
    }

    if (isPdf || isOffice) readAndTrash_(importAs_({ convert: true }, 'conv'));   // all pages
    // A scanned circular often carries a few stray characters of real text (a
    // stamp, a page number), which used to count as success and skip OCR
    // entirely. Anything this thin is treated as no text at all.
    var thin = !text || text.replace(/\s+/g, ' ').trim().length < 250;
    if (thin) {
      var firstText = text, firstHtml = html;
      text = ''; html = '';
      usedOcr = true;
      readAndTrash_(importAs_({ ocr: true, ocrLanguage: 'en', convert: true }, 'ocr'));
      // Drive's OCR reads only the FIRST page of a PDF, and it refuses some
      // scanned PDFs outright (a one-page honorarium scan failed that way). A
      // scanned circular stores each page as one embedded JPEG, so those page
      // images are pulled out of the PDF and OCR'd one by one, whether the
      // scan has one page or many.
      if (isPdf) {
        var pages = pdfPageImages_(file.getBlob());
        if (pages.length > 0) {
          var parts = [];
          for (var pi = 0; pi < pages.length && pi < 8; pi++) {
            var pTxt = ocrBlobText_(pages[pi], id + '_p' + pi);
            if (pTxt && pTxt.replace(/\s+/g, ' ').trim().length > 20) parts.push(pTxt);
          }
          var joined = parts.join('\n\n');
          if (joined.replace(/\s+/g, ' ').trim().length > (text || '').replace(/\s+/g, ' ').trim().length) {
            text = joined; html = '';
          }
        }
      }
      // Keep whichever pass actually read more of the document.
      if ((text || '').replace(/\s+/g, ' ').trim().length < (firstText || '').replace(/\s+/g, ' ').trim().length) {
        text = firstText; html = firstHtml; usedOcr = false;
      }
    }

    if ((!text || !text.trim()) && (ocrErr || restErr)) {
      return { id: id, name: name, url: url, text: '',
        error: 'Text extraction failed (' + mime + '). ' + (restErr || String(ocrErr)) };
    }

    if (!text || !text.trim()) {
      return { id: id, name: name, url: url, text: '',
        note: 'No machine-readable text was found (the document may be a scanned image with no recognisable text). Use "Open in Drive" to view it.' };
    }
    // A PDF whose only links are /Annots objects converts to a Doc with no link
    // runs and often no table, so docToHtml_ returns nothing — and the anchors
    // would have no markup to attach to. Build HTML from the plain text in that
    // case so every hyperlink that was clickable in the PDF stays clickable.
    if (isPdf && (!html || !html.trim()) && pdfUris.length) html = textToHtml_(text);
    // An OCR'd scan carries no styling at all, so its layout is reconstructed.
    if (usedOcr && !textOnly) { var lay = ocrLayoutHtml_(text); if (lay) html = lay; }
    // Drive's conversion often leaves out some or all screenshots; the PDF's
    // own pictures are used whenever it has more than Drive kept.
    if (isPdf && !usedOcr && !textOnly) {
      try {
        if (!html || !html.trim()) html = textToHtml_(text);
        var keptImgs = (imgStats && imgStats.embedded) || 0;
        var pBudget = { left: 14000000, found: 0, embedded: 0, skipped: 0 };
        html = pdfPlaceImages_(file.getBlob(), html, pBudget, keptImgs);
        if (pBudget.embedded > keptImgs) imgStats = pBudget;
      } catch (ePI) {}
    }
    if (!textOnly) { try { html = annexTables_(id, html, text); } catch (eAx) {} }
    if (!textOnly) html = attachPdfLinks_(html, pdfUris);
    return { id: id, name: name, url: url, text: text, html: html, ocr: usedOcr, imgStats: imgStats };
  } catch (err) {
    return { id: id, name: name, url: url, text: '', error: 'Could not extract text: ' + err };
  }
}

// ── PDF link annotations ──────────────────────────────────────────────
// Drive's PDF → Google Doc conversion discards /Annots link objects, so a
// hyperlink that was clickable in the PDF arrives as ordinary text. These read
// the URIs straight out of the PDF bytes and put them back into the HTML.

// ── Deflate support ───────────────────────────────────────────────────
// Apps Script exposes no raw inflate, but Utilities.unzip will decompress a
// deflate stream if it is handed a syntactically valid ZIP container. This
// wraps the raw stream in one. Best effort: any failure returns ''.
function u16_(n) { return [n & 255, (n >> 8) & 255]; }
function u32_(n) { return [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255]; }

function inflateRaw_(bytes) {
  try {
    var n = bytes.length;
    if (!n || n > 4000000) return '';
    var guess = Math.min(n * 12 + 4096, 40000000);   // unzip only needs it plausible
    var nm = [0x61];                                  // file name "a"
    var lh = [0x50, 0x4B, 3, 4].concat(u16_(20), u16_(0), u16_(8), u16_(0), u16_(0),
      u32_(0), u32_(n), u32_(guess), u16_(1), u16_(0), nm);
    var cd = [0x50, 0x4B, 1, 2].concat(u16_(20), u16_(20), u16_(0), u16_(8), u16_(0), u16_(0),
      u32_(0), u32_(n), u32_(guess), u16_(1), u16_(0), u16_(0), u16_(0), u16_(0), u32_(0), u32_(0), nm);
    var eo = [0x50, 0x4B, 5, 6].concat(u16_(0), u16_(0), u16_(1), u16_(1),
      u32_(cd.length), u32_(lh.length + n), u16_(0));
    var all = lh.concat(bytes, cd, eo);
    for (var i = 0; i < all.length; i++) if (all[i] > 127) all[i] -= 256;
    var files = Utilities.unzip(Utilities.newBlob(all, 'application/zip', 'a.zip'));
    return files && files.length ? files[0].getDataAsString('ISO-8859-1') : '';
  } catch (e) { return ''; }
}

// Modern PDFs pack their annotation dictionaries into compressed object
// streams, so the /URI values are not present in the raw bytes at all. Inflate
// every Flate stream in the file and return the concatenated result.
function inflatedPdfObjects_(raw) {
  var chunks = [], scanned = 0;
  var re = /<<([\s\S]{0,900}?)>>\s*stream\r?\n/g, m;
  while ((m = re.exec(raw)) !== null && scanned < 120) {
    if (m[1].indexOf('FlateDecode') < 0) continue;
    var start = m.index + m[0].length;
    var end = raw.indexOf('endstream', start);
    if (end < 0) continue;
    var len = end - start;
    if (len < 8 || len > 2000000) continue;
    scanned++;
    var bytes = new Array(len);
    for (var i = 0; i < len; i++) bytes[i] = raw.charCodeAt(start + i) & 255;
    // Skip the 2-byte zlib header when present — the ZIP container expects raw deflate.
    if ((bytes[0] & 0x0F) === 8 && ((bytes[0] << 8) + bytes[1]) % 31 === 0) bytes = bytes.slice(2);
    var txt = inflateRaw_(bytes);
    if (txt && txt.indexOf('/URI') >= 0) chunks.push(txt);
    if (chunks.length >= 20) break;
  }
  return chunks.join('\n');
}

// Every /URI value in the file, in document order, de-duplicated.
function extractPdfUris_(blob) {
  var out = [], seen = {};
  var raw;
  try { raw = blob.getDataAsString('ISO-8859-1'); } catch (e) {
    try { raw = blob.getDataAsString(); } catch (e2) { return out; }
  }
  if (raw.indexOf('/URI') < 0) {
    var more = inflatedPdfObjects_(raw);
    if (more) raw += '\n' + more;
  }
  // /URI (http://x)  and  /URI <FEFF00680074...>
  var re = /\/URI\s*(\(([^)\\]|\\.)*\)|<[0-9A-Fa-f\s]+>)/g, m;
  while ((m = re.exec(raw)) !== null) {
    var tok = m[1], u = '';
    if (tok.charAt(0) === '(') {
      u = tok.slice(1, -1).replace(/\\([()\\])/g, '$1').replace(/\\[rn]/g, '');
    } else {
      var hex = tok.slice(1, -1).replace(/\s+/g, '');
      if (hex.slice(0, 4).toUpperCase() === 'FEFF') {       // UTF-16BE
        for (var i = 4; i + 3 < hex.length + 1; i += 4) {
          var c = parseInt(hex.substr(i, 4), 16);
          if (c) u += String.fromCharCode(c);
        }
      } else {
        for (var j = 0; j + 1 < hex.length + 1; j += 2) {
          var c2 = parseInt(hex.substr(j, 2), 16);
          if (c2) u += String.fromCharCode(c2);
        }
      }
    }
    u = u.replace(/\s+/g, '').trim();
    if (!u || !/^(https?:\/\/|mailto:)/i.test(u)) continue;
    if (seen[u]) continue;
    seen[u] = 1; out.push(u);
    if (out.length >= 60) break;
  }
  return out;
}

// Punctuation-blind key: "31011/4/2008-Estt.(A)" and "31011_4_2008-Estt.(A).pdf"
// both reduce to "3101142008estta", which is what lets a citation printed in the
// text be matched to the file name the link points at.
function normRef_(s) {
  return String(s || '').toLowerCase().replace(/\.pdf$/, '').replace(/[^a-z0-9]/g, '');
}

// Wrap the visible text that belongs to a URL in an anchor. A PDF link sits
// over either the URL itself or an order citation ("O.M. No. 31011/4/2008").
function linkAnchorInHtml_(html, uri) {
  var bare = uri.replace(/^https?:\/\//i, '').replace(/^mailto:/i, '').replace(/\/$/, '');
  var cands = [uri, bare];
  for (var i = 0; i < cands.length; i++) {
    var needle = escHtml_(cands[i]);
    if (!needle) continue;
    var at = html.indexOf(needle);
    while (at >= 0) {
      var before = html.lastIndexOf('<a ', at), closed = html.lastIndexOf('</a>', at);
      if (before < 0 || closed > before) {
        return html.slice(0, at) + '<a href="' + uri + '" target="_blank" rel="noopener">' +
               needle + '</a>' + html.slice(at + needle.length);
      }
      at = html.indexOf(needle, at + needle.length);
    }
  }
  return null;
}

// Second pass: link order citations in the text to the PDF whose file name
// carries the same number. Runs only over text outside tags and outside any
// existing anchor, so markup is never corrupted.
function linkCitations_(html, uris, used) {
  var map = {}, keys = [];
  uris.forEach(function (u) {
    if (used[u]) return;
    var tail = '';
    try { tail = decodeURIComponent((u.split(/[?#]/)[0].split('/').pop() || '')); } catch (e) { tail = ''; }
    var k = normRef_(tail);
    if (k.length < 8) return;
    if (!map[k]) { map[k] = u; keys.push(k); }
  });
  if (!keys.length) return html;

  var parts = html.split(/(<[^>]*>)/), depth = 0;
  var TOKEN = /[0-9][0-9A-Za-z().\/_\-]{5,60}/g;
  for (var i = 0; i < parts.length; i++) {
    var p = parts[i];
    if (p.charAt(0) === '<') {
      if (/^<a[\s>]/i.test(p)) depth++;
      else if (/^<\/a>/i.test(p)) depth = Math.max(0, depth - 1);
      continue;
    }
    if (depth > 0 || !p || !/[0-9]/.test(p)) continue;
    parts[i] = p.replace(TOKEN, function (tok) {
      var n = normRef_(tok.replace(/[.,;:)\]]+$/, ''));
      if (n.length < 8) return tok;
      for (var k = 0; k < keys.length; k++) {
        var key = keys[k];
        if (n === key || key.indexOf(n) === 0 || n.indexOf(key) === 0) {
          var u = map[key];
          used[u] = 1;
          return '<a href="' + u + '" target="_blank" rel="noopener">' + tok + '</a>';
        }
      }
      return tok;
    });
  }
  return parts.join('');
}

// Plain extracted text → simple paragraph HTML, so link annotations have
// markup to be attached to.
function textToHtml_(text) {
  var lines = String(text || '').split(/\r?\n/);
  var out = [];
  for (var i = 0; i < lines.length; i++) {
    var ln = lines[i].trim();
    if (!ln) continue;
    out.push('<p style="margin:0 0 12px;line-height:1.85">' + linkify_(escHtml_(ln)) + '</p>');
  }
  return out.join('');
}

// Drive's OCR returns plain text with no fonts or alignment, so a scan's
// layout is rebuilt from the shape of a departmental letter: centred
// letterhead, left address block, bold underlined subject, justified numbered
// paragraphs, right-aligned signature.
function ocrLayoutHtml_(text) {
  var lines = String(text || '').split(/\r?\n/);
  var out = [], stage = 'head', para = [];
  function flush(align, extra) {
    if (!para.length) return;
    var body = linkify_(escHtml_(para.join(' ')));
    out.push('<p style="margin:0 0 11px;line-height:1.85;text-align:' + align + ';' + (extra || '') + '">' + body + '</p>');
    para = [];
  }
  for (var i = 0; i < lines.length; i++) {
    var ln = lines[i].replace(/\s+/g, ' ').trim();
    if (!ln) { flush(stage === 'body' ? 'justify' : 'left'); continue; }

    if (stage === 'head') {
      if (/^to\b/i.test(ln)) { flush('center'); stage = 'addr'; out.push('<p style="margin:14px 0 2px;line-height:1.6">To</p>'); continue; }
      // Letterhead lines stand alone and centred.
      out.push('<p style="margin:0 0 3px;line-height:1.55;text-align:center">' + linkify_(escHtml_(ln)) + '</p>');
      continue;
    }
    if (stage === 'addr') {
      if (/^(sub|subject|reg)\b[:.\-]/i.test(ln)) {
        out.push('<p style="margin:16px 0 12px;line-height:1.7;font-weight:700;text-decoration:underline">' + linkify_(escHtml_(ln)) + '</p>');
        stage = 'body'; continue;
      }
      out.push('<p style="margin:0 0 2px;line-height:1.6">' + linkify_(escHtml_(ln)) + '</p>');
      continue;
    }
    // Body.
    if (/^(sir|madam|sir\/madam|respected)\b/i.test(ln)) { flush('justify'); out.push('<p style="margin:0 0 12px;line-height:1.7">' + escHtml_(ln) + '</p>'); continue; }
    if (/^(yours faithfully|yours sincerely|\u092d\u0935\u0926\u0940\u092f)/i.test(ln) || /yours faithfully/i.test(ln)) {
      flush('justify');
      out.push('<p style="margin:20px 0 4px;line-height:1.6;text-align:right">' + escHtml_(ln) + '</p>');
      stage = 'sign'; continue;
    }
    if (/^this issues with the approval/i.test(ln)) { flush('justify'); out.push('<p style="margin:16px 0 12px;line-height:1.7">' + escHtml_(ln) + '</p>'); continue; }
    if (stage === 'sign') { out.push('<p style="margin:0 0 3px;line-height:1.6;text-align:right">' + escHtml_(ln) + '</p>'); continue; }
    // A new numbered clause starts its own justified paragraph.
    if (/^([0-9]{1,2}[.)]|\([ivxa-z0-9]+\))\s/.test(ln) && para.length) flush('justify');
    para.push(ln);
  }
  flush(stage === 'body' ? 'justify' : 'left');
  return out.join('');
}

// ── Multi-page scans ─────────────────────────────────────────────────
// Drive's OCR stops after page 1. In a scanned PDF each page is stored as one
// embedded JPEG (a /DCTDecode stream), so the page images are carved out of the
// raw bytes here and OCR'd individually. Returns a blob per page image found.
function pdfPageImages_(blob) {
  var out = [];
  try {
    var b = blob.getBytes();
    var n = b.length, i = 0;
    while (i < n - 3) {
      // JPEG start of image: FF D8 FF
      if (b[i] === -1 && b[i + 1] === -40 && b[i + 2] === -1) {
        var j = i + 2;
        while (j < n - 1 && !(b[j] === -1 && b[j + 1] === -39)) j++;   // FF D9
        if (j >= n - 1) break;
        var end = j + 2, len = end - i;
        if (len > 20000) {            // a page scan, not a thumbnail or logo
          out.push(Utilities.newBlob(b.slice(i, end), 'image/jpeg', 'page' + (out.length + 1) + '.jpg'));
        }
        i = end; continue;
      }
      // PNG signature: 89 50 4E 47 0D 0A 1A 0A ... IEND
      if ((b[i] & 255) === 0x89 && b[i + 1] === 0x50 && b[i + 2] === 0x4E && b[i + 3] === 0x47) {
        var k = i + 8;
        var iend = -1;
        for (var s = k; s < n - 7; s++) {
          if (b[s] === 0x49 && b[s + 1] === 0x45 && b[s + 2] === 0x4E && b[s + 3] === 0x44) { iend = s + 8; break; }
        }
        if (iend < 0) { i++; continue; }
        var plen = iend - i;
        if (plen > 20000) out.push(Utilities.newBlob(b.slice(i, iend), 'image/png', 'page' + (out.length + 1) + '.png'));
        i = iend; continue;
      }
      i++;
    }
  } catch (e) {}
  return out;
}

// ── Pictures inside a text PDF ────────────────────────────────────────
// Drive's PDF-to-Doc conversion often drops screenshots and diagrams (user
// guides, SOPs). When it returns none, the image objects are read from the
// PDF itself (JPEGs as they are, compressed bitmaps rebuilt as PNG) and put
// back where they stood: each page's drawing instructions are read to find
// how much of the document's text comes before the picture, and the picture
// is inserted after the paragraph at that same point in the post.
function pdfImageList_(id) {
  var f = DriveApp.getFileById(id);
  if (String(f.getMimeType()).indexOf('pdf') < 0) return { ok: false, error: 'This post is not a PDF file.' };
  var items = [];
  // placeAtFraction_ is given markers instead of a document, so each picture
  // comes back with its position.
  pdfPlaceImages_(f.getBlob(), '', { left: 14000000 }, 0, items);
  return { ok: true, images: items };
}
function pdfPlaceImages_(blob, html, budget, kept, collect) {
  var raw = blob.getDataAsString('ISO-8859-1'), began = Date.now();
  var objs = pdfObjects_(raw);
  // Transparency masks are stored as separate pictures; they are not content.
  var smask = {}, sm, smRe = /\/SMask\s+(\d+)\s+\d+\s+R/g;
  while ((sm = smRe.exec(raw)) !== null) smask[sm[1]] = 1;
  // Where each picture is drawn. Repeated logos are already left out here,
  // so only the pictures that belong to the text are rebuilt.
  var spots = [];
  try { spots = pdfImageSpots_(raw, objs); } catch (eS) { spots = []; }
  var order = [], seenId = {};
  spots.forEach(function (sp) { if (!seenId[sp.id]) { seenId[sp.id] = 1; order.push(sp.id); } });
  if (!spots.length) order = Object.keys(objs);
  var tags = {}, n = 0;
  order.forEach(function (id) {
    var o = objs[id], d = o.d;
    if (n >= 60 || !o || o.s == null || smask[id] || Date.now() - began > 120000) return;
    if (!/\/Subtype\s*\/Image/.test(d) || /\/ImageMask\s+true/.test(d)) return;
    var w = +pdfVal_(objs, d, 'Width') || 0, h = +pdfVal_(objs, d, 'Height') || 0, bpc = +pdfVal_(objs, d, 'BitsPerComponent') || 8;
    if (w < 60 || h < 40 || w * h < 40000) return;           // icons, logos, bullets, rules
    // A whole scanned page (portrait, A4/Letter proportions, scanner-size)
    // is the page itself, whose text is already in the post.
    if (w >= 1000 && h / w > 1.25 && h / w < 1.5) return;
    try {
      var bytes = pdfRawBytes_(raw, o), filt = String(pdfVal_(objs, d, 'Filter') || ''), tag = null;
      if (/DCTDecode/.test(filt) && !/Flate/.test(filt)) tag = imgTag_(bytes, 'image/jpeg', w, h, budget);
      else if (/^\/FlateDecode$|^\[\s*\/FlateDecode\s*\]$/.test(filt)) {
        var cs = String(pdfVal_(objs, d, 'ColorSpace') || ''), pred = /\/Predictor\s+1\d/.test(d), pal = null, c = 0;
        if (/\/Indexed/.test(cs)) { pal = pdfPalette_(raw, objs, cs); c = pal ? 1 : 0; }
        else c = pdfComps_(objs, cs);
        // PNG-predicted rows are already what a PNG holds: the compressed
        // bytes are reused as they are, with no decoding (fast).
        if (c && pred && c !== 4) tag = imgTag_(pngWrap_(bytes, w, h, bpc, pal ? 3 : c === 1 ? 0 : 2, pal), 'image/png', w, h, budget);
        else {
          var px = inflate_(bytes, 2);
          if (!c) c = [1, 3, 4].filter(function (cc) { var rb = Math.ceil(w * cc * bpc / 8); return px.length >= rb * h && px.length < (rb + 1) * h + rb; })[0] || 0;
          if (c) tag = imgTag_(pngFrom_(px, w, h, c, pred, bpc, pal), 'image/png', w, h, budget);
        }
      }
      if (tag) { tags[id] = tag; n++; }
    } catch (eI) {}
  });
  var ids = Object.keys(tags);
  // Drive kept every picture already: its own placement is exact, so keep it.
  if (!ids.length || ids.length <= (kept || 0)) return html;
  // Drive kept only some: use the full set from the PDF instead, so none is
  // missing and none appears twice.
  if (kept) html = String(html).replace(/<img\b[^>]*src="data:[^"]*"[^>]*>/g, '').replace(/<p\b[^>]*>\s*<\/p>/g, '');
  var items = [], used = {};
  spots.forEach(function (sp) { if (tags[sp.id] && !used[sp.id]) { used[sp.id] = 1; items.push({ f: sp.f, tag: tags[sp.id] }); } });
  ids.forEach(function (id) { if (!used[id]) items.push({ f: 2, tag: tags[id] }); });   // position unknown: at the end
  if (collect) { items.forEach(function (it) { collect.push(it); }); return html; }
  return placeAtFraction_(html, items);
}

function pdfObjects_(raw) {
  var objs = {}, re = /(\d+)\s+\d+\s+obj\b/g, m;
  while ((m = re.exec(raw)) !== null) {
    var at = re.lastIndex, head = raw.substr(at, 6000);
    var eo = head.indexOf('endobj'), st = /\bstream\r?\n/.exec(head);
    var o = {};
    if (st && (eo < 0 || st.index < eo)) {
      o.d = head.substring(0, st.index); o.s = at + st.index + st[0].length;
      var L = /\/Length\s+(\d+)(?!\s+\d+\s+R)/.exec(o.d), end = -1;
      if (L && raw.substr(o.s + +L[1], 30).indexOf('endstream') >= 0) end = o.s + +L[1];
      else end = raw.indexOf('endstream', o.s);
      if (end < 0) break;
      o.l = end - o.s; re.lastIndex = end + 9;
    } else {
      var e2 = raw.indexOf('endobj', at); if (e2 < 0) break;
      o.d = raw.substring(at, e2); re.lastIndex = e2 + 6;
    }
    objs[m[1]] = o;
  }
  // PDF 1.5+ keeps page and resource dictionaries packed in object streams.
  Object.keys(objs).forEach(function (id) {
    var o = objs[id];
    if (o.s == null || !/\/Type\s*\/ObjStm/.test(o.d)) return;
    try {
      var txt = bytesToStr_(pdfStreamBytes_(raw, o)), first = +(/\/First\s+(\d+)/.exec(o.d) || [0, 0])[1];
      var hd = txt.substring(0, first).trim().split(/\s+/).map(Number);
      for (var k = 0; k + 1 < hd.length; k += 2) {
        var from = first + hd[k + 1], to = k + 3 < hd.length ? first + hd[k + 3] : txt.length;
        if (!objs[hd[k]]) objs[hd[k]] = { d: txt.substring(from, to) };
      }
    } catch (eO) {}
  });
  return objs;
}
function pdfRawBytes_(raw, o) { var b = new Array(o.l); for (var i = 0; i < o.l; i++) b[i] = raw.charCodeAt(o.s + i) & 255; return b; }
function pdfStreamBytes_(raw, o) { var b = pdfRawBytes_(raw, o); return /FlateDecode/.test(o.d) ? inflate_(b, 2) : b; }
function bytesToStr_(b) { var out = []; for (var i = 0; i < b.length; i += 8192) out.push(String.fromCharCode.apply(null, b.slice(i, i + 8192))); return out.join(''); }
// The value stored under /key in a dictionary (references followed).
function pdfVal_(objs, d, key) {
  var m = new RegExp('/' + key + '(?![A-Za-z0-9])\\s*').exec(d || ''); if (!m) return null;
  var p = m.index + m[0].length, c = d.charAt(p), v;
  if (d.substr(p, 2) === '<<' || c === '[') {
    var open = c === '[' ? '[' : '<<', close = c === '[' ? ']' : '>>', depth = 0, q = p;
    while (q < d.length) {
      if (d.substr(q, open.length) === open) { depth++; q += open.length; continue; }
      if (d.substr(q, close.length) === close) { depth--; q += close.length; if (!depth) break; continue; }
      q++;
    }
    v = d.substring(p, q);
  } else v = ((/^(\d+\s+\d+\s+R|\/[^\s\/\[\]<>()]+|[\d.+\-]+|true|false)/.exec(d.substring(p)) || [0, ''])[1]);
  return pdfDeref_(objs, v);
}
function pdfDeref_(objs, v) {
  for (var g = 0; g < 5; g++) { var r = /^(\d+)\s+\d+\s+R$/.exec(String(v || '').trim()); if (!r) break; v = objs[r[1]] ? String(objs[r[1]].d).trim() : ''; }
  return v;
}
function pdfRefs_(v) { var out = [], r, re = /(\d+)\s+\d+\s+R/g; while ((r = re.exec(v || '')) !== null) out.push(r[1]); return out; }
function pdfNames_(d) { var out = {}, r, re = /\/([^\s\/\[\]<>()]+)\s+(\d+)\s+\d+\s+R/g; while ((r = re.exec(d || '')) !== null) out[r[1]] = r[2]; return out; }

// Walks the pages in order and reads where text and pictures are drawn on
// each (height on the page). A picture's spot is the share of the document's
// text that sits above it, so it lands under the paragraph it follows.
// Pictures repeated on three or more pages (a logo, a header band) are left out.
function pdfImageSpots_(raw, objs) {
  var root = (raw.match(/\/Root\s+(\d+)\s+\d+\s+R/g) || []).pop();
  var rootId = root && /(\d+)/.exec(root)[1];
  var cat = rootId && objs[rootId] ? objs[rootId].d : '';
  var pagesRef = pdfRefs_((/\/Pages\s+\d+\s+\d+\s+R/.exec(cat) || [''])[0])[0];
  var pages = [];
  (function walk(id, res, depth) {
    var o = objs[id]; if (!o || depth > 20 || pages.length > 500) return;
    var r = pdfVal_(objs, o.d, 'Resources') || res;
    if (/\/Type\s*\/Pages/.test(o.d)) pdfRefs_(pdfVal_(objs, o.d, 'Kids')).forEach(function (k) { walk(k, r, depth + 1); });
    else pages.push({ id: id, res: r });
  })(pagesRef, '', 0);
  var mul = function (m, n) { return [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3], m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]]; };
  var TOK = /\((?:\\[\s\S]|[^\\)])*\)|<[0-9A-Fa-f\s]*>|\/[^\s\/\[\]<>()]+|[-+]?(?:\d+\.?\d*|\.\d+)|[A-Za-z'"*]+|\[|\]/g;
  function run(content, res, ctm0, depth, runs, imgs) {
    var xo = pdfNames_(pdfVal_(objs, res, 'XObject')), fonts = pdfNames_(pdfVal_(objs, res, 'Font'));
    var ctm = ctm0.slice(), stack = [], tm = [1, 0, 0, 1, 0, 0], tlm = tm.slice(), TL = 0, wide = false, ops = [], t;
    TOK.lastIndex = 0;
    var count = function (list) {
      var n = 0;
      list.forEach(function (x) {
        if (x.charAt(0) === '(') n += x.slice(1, -1).replace(/\\(\d{1,3}|[\s\S])/g, 'x').length / (wide ? 2 : 1);
        else if (x.charAt(0) === '<') n += x.replace(/[<>\s]/g, '').length / (wide ? 4 : 2);
      });
      if (n) runs.push({ y: tm[4] * ctm[1] + tm[5] * ctm[3] + ctm[5], n: n });
    };
    var td = function (tx, ty) { tlm = mul([1, 0, 0, 1, tx, ty], tlm); tm = tlm.slice(); };
    var re = new RegExp(TOK.source, 'g');
    while ((t = re.exec(content)) !== null) {
      var k = t[0], c0 = k.charAt(0);
      if (c0 === '(' || c0 === '<' || c0 === '/' || c0 === '[' || c0 === ']' || /^[-+.\d]/.test(k)) { ops.push(k); continue; }
      var nums = ops.filter(function (x) { return /^[-+.\d]/.test(x); }).map(Number);
      switch (k) {
        case 'q': stack.push(ctm.slice()); break;
        case 'Q': if (stack.length) ctm = stack.pop(); break;
        case 'cm': if (nums.length >= 6) ctm = mul(nums.slice(-6), ctm); break;
        case 'BT': tm = [1, 0, 0, 1, 0, 0]; tlm = tm.slice(); break;
        case 'Tm': if (nums.length >= 6) { tm = nums.slice(-6); tlm = tm.slice(); } break;
        case 'Td': td(nums[0] || 0, nums[1] || 0); break;
        case 'TD': TL = -(nums[1] || 0); td(nums[0] || 0, nums[1] || 0); break;
        case 'TL': TL = nums[0] || 0; break;
        case 'T*': td(0, -TL); break;
        case 'Tf': var fn = (ops.filter(function (x) { return x.charAt(0) === '/'; })[0] || '').slice(1), fo = fonts[fn] && objs[fonts[fn]]; wide = !!(fo && /\/Subtype\s*\/Type0/.test(fo.d)); break;
        case 'Tj': case 'TJ': count(ops); break;
        case "'": case '"': td(0, -TL); count(ops); break;
        case 'Do':
          var nm = (ops.filter(function (x) { return x.charAt(0) === '/'; }).pop() || '').slice(1), xid = xo[nm], x = xid && objs[xid];
          if (!x) break;
          if (/\/Subtype\s*\/Image/.test(x.d)) imgs.push({ id: xid, top: Math.max(ctm[5], ctm[5] + ctm[3]) });
          else if (/\/Subtype\s*\/Form/.test(x.d) && depth < 3 && x.s != null) {
            try { run(bytesToStr_(pdfStreamBytes_(raw, x)), pdfVal_(objs, x.d, 'Resources') || res, ctm, depth + 1, runs, imgs); } catch (eF) {}
          }
          break;
      }
      ops = [];
    }
  }
  var perPage = [], onPages = {}, total = 0;
  pages.forEach(function (pg) {
    var po = objs[pg.id], cv = (po.d.match(/\/Contents\s*(\[[^\]]*\]|\d+\s+\d+\s+R)/) || [0, ''])[1];
    var parts = pdfRefs_(cv).map(function (cid) { var c = objs[cid]; try { return c && c.s != null ? bytesToStr_(pdfStreamBytes_(raw, c)) : ''; } catch (e) { return ''; } });
    var runs = [], imgs = [];
    try { run(parts.join('\n'), pg.res, [1, 0, 0, 1, 0, 0], 0, runs, imgs); } catch (eR) {}
    var pageChars = runs.reduce(function (a, r) { return a + r.n; }, 0);
    imgs.forEach(function (im) { (onPages[im.id] = onPages[im.id] || {})[perPage.length] = 1; });
    var mb = String(pdfVal_(objs, po.d, 'MediaBox') || '').match(/-?[\d.]+/g) || [];
    var ph = mb.length >= 4 ? Math.abs(+mb[3] - +mb[1]) : 792;
    perPage.push({ start: total, runs: runs, imgs: imgs, h: ph || 792, chars: pageChars, len: parts.join('').length });
    total += pageChars;
  });
  var spots = [], np = perPage.length || 1;
  perPage.forEach(function (pp, pi) {
    pp.imgs.sort(function (a, b) { return b.top - a.top; });
    pp.imgs.forEach(function (im) {
      if (Object.keys(onPages[im.id]).length >= 3) return;
      var f;
      if (total) {
        var above = pp.runs.reduce(function (a, r) { return a + (r.y > im.top + 1 ? r.n : 0); }, 0);
        f = (pp.start + above) / total;
      } else {
        // No readable text in the PDF's drawing instructions: place by page
        // number and height on the page instead.
        var fromTop = Math.min(1, Math.max(0, 1 - im.top / pp.h));
        f = (pi + fromTop) / np;
      }
      spots.push({ id: im.id, f: f });
    });
  });
  spots.pages = perPage.map(function (pp) { return { chars: Math.round(pp.chars), runs: pp.runs.length, imgs: pp.imgs.length, h: pp.h, len: pp.len }; });
  return spots;
}

// Inserts each picture after the first paragraph, heading, list item or
// table that ends at or past its share of the post's text. Never inside a table.
function placeAtFraction_(html, items) {
  items.sort(function (a, b) { return a.f - b.f; });
  var text = String(html || '').replace(/<[^>]*>/g, '').replace(/&[a-z#0-9]+;/gi, 'x');
  var total = text.length || 1, k = 0, seen = 0, depth = 0, out = [];
  var lead = [];
  while (k < items.length && items[k].f < 0.003) lead.push(items[k++].tag);   // a letterhead or logo: at the top
  var re = /<[^>]*>|[^<]+/g, t, first = true;
  while ((t = re.exec(html)) !== null) {
    var tok = t[0];
    if (first && lead.length) { if (/^<div\b/i.test(tok) && t.index === 0) { out.push(tok); out.push(lead.join('')); first = false; continue; } out.push(lead.join('')); first = false; }
    first = false;
    out.push(tok);
    if (tok.charAt(0) !== '<') { seen += tok.replace(/&[a-z#0-9]+;/gi, 'x').length; continue; }
    if (/^<table\b/i.test(tok)) depth++;
    else if (/^<\/table>/i.test(tok)) depth = Math.max(0, depth - 1);
    if (depth || !/^<\/(p|h\d|li|table)>/i.test(tok)) continue;
    while (k < items.length && items[k].f <= 1 && seen / total >= items[k].f) out.push(items[k++].tag);
  }
  if (first && lead.length) out.push(lead.join(''));
  while (k < items.length) out.push(items[k++].tag);
  return out.join('');
}
function imgTag_(bytes, mime, w, h, budget) {
  if (budget) {
    budget.found = (budget.found || 0) + 1;
    if (budget.left <= bytes.length) { budget.skipped = (budget.skipped || 0) + 1; return null; }
    budget.left -= bytes.length; budget.embedded = (budget.embedded || 0) + 1;
  }
  var s = bytes.map(function (v) { return v > 127 ? v - 256 : v; });
  return '<img src="data:' + mime + ';base64,' + Utilities.base64Encode(s) + '" width="' + w + '" height="' + h +
         '" style="max-width:100%;height:auto;display:block;margin:10px auto" />';
}
// Rows from a PDF bitmap → PNG file bytes. With a PNG predictor the rows
// already carry their filter byte; otherwise filter 0 is added. CMYK becomes RGB.
function pngFrom_(px, w, h, c, pred, bpc, pal) {
  bpc = bpc || 8;
  var rows, ct = pal ? 3 : c === 1 ? 0 : 2;
  if (c === 4) {
    if (pred || bpc !== 8) return [];                       // filtered CMYK: not handled
    rows = new Array(h * (w * 3 + 1)); var o = 0, ip = 0;
    for (var y = 0; y < h; y++) {
      rows[o++] = 0;
      for (var x = 0; x < w; x++, ip += 4) { var K = px[ip + 3]; rows[o++] = 255 - Math.min(255, px[ip] + K); rows[o++] = 255 - Math.min(255, px[ip + 1] + K); rows[o++] = 255 - Math.min(255, px[ip + 2] + K); }
    }
  } else if (pred) rows = px;
  else {
    var rb = Math.ceil(w * c * bpc / 8), q = 0; rows = new Array(h * (rb + 1));
    for (var yy = 0; yy < h; yy++) { rows[q++] = 0; for (var k = 0; k < rb; k++) rows[q++] = px[yy * rb + k] || 0; }
  }
  var gz = Utilities.gzip(Utilities.newBlob(rows.map(function (v) { return v > 127 ? v - 256 : v; }))).getBytes().map(function (v) { return v & 255; });
  var p = 10, fl = gz[3];
  if (fl & 4) p += 2 + (gz[10] | gz[11] << 8);
  if (fl & 8) { while (gz[p]) p++; p++; }
  if (fl & 16) { while (gz[p]) p++; p++; }
  if (fl & 2) p += 2;
  var a = 1, b = 0;
  for (var i = 0; i < rows.length; i++) { a = (a + rows[i]) % 65521; b = (b + a) % 65521; }
  var z = [0x78, 0x9C].concat(gz.slice(p, gz.length - 8), [b >>> 8 & 255, b & 255, a >>> 8 & 255, a & 255]);
  return pngWrap_(z, w, h, c === 4 ? 8 : bpc, ct, pal);
}
// A PNG file around an already-compressed (zlib) IDAT stream.
function pngWrap_(z, w, h, bpc, ct, pal) {
  var be = function (n) { return [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255]; };
  var chunk = function (t, data) {
    var td = [t.charCodeAt(0), t.charCodeAt(1), t.charCodeAt(2), t.charCodeAt(3)].concat(data);
    return be(data.length).concat(td, be(crc32_(td)));
  };
  var out = [137, 80, 78, 71, 13, 10, 26, 10].concat(chunk('IHDR', be(w).concat(be(h), [bpc || 8, ct, 0, 0, 0])));
  if (pal) out = out.concat(chunk('PLTE', pal));
  return out.concat(chunk('IDAT', z), chunk('IEND', []));
}
// Colour components of a colour space: Gray 1, RGB 3, CMYK 4; 0 if unknown.
function pdfComps_(objs, cs) {
  cs = pdfDeref_(objs, cs);
  if (/DeviceGray|CalGray|\/G\b/.test(cs)) return 1;
  if (/DeviceCMYK/.test(cs)) return 4;
  if (/DeviceRGB|CalRGB|\/RGB\b/.test(cs)) return 3;
  if (/ICCBased/.test(cs)) { var r = pdfRefs_(cs)[0], o = r && objs[r]; return o ? (+pdfVal_(objs, o.d, 'N') || 0) : 0; }
  return 0;
}
// [/Indexed base hival lookup] → RGB palette bytes for a PNG PLTE chunk.
function pdfPalette_(raw, objs, cs) {
  var m = /\/Indexed\s*(\/\w+|\[[^\]]*\]|\d+\s+\d+\s+R)\s*(\d+)\s*([\s\S]*)\]\s*$/.exec(String(cs).trim());
  if (!m) return null;
  var n = +m[2] + 1, comps = pdfComps_(objs, m[1]) || 3, lk = m[3].trim(), bytes = null;
  if (lk.charAt(0) === '<') bytes = (lk.replace(/[<>\s]/g, '').match(/../g) || []).map(function (x) { return parseInt(x, 16); });
  else if (lk.charAt(0) === '(') {
    var str = lk.substring(1, lk.lastIndexOf(')')).replace(/\\([0-7]{1,3}|[\s\S])/g, function (_, e) {
      return /^[0-7]+$/.test(e) ? String.fromCharCode(parseInt(e, 8)) : ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' }[e] || e); });
    bytes = []; for (var i = 0; i < str.length; i++) bytes.push(str.charCodeAt(i) & 255);
  } else {
    var lr = pdfRefs_(lk)[0], lo = lr && objs[lr];
    if (lo && lo.s != null) bytes = pdfStreamBytes_(raw, lo);
  }
  if (!bytes) return null;
  var out = [];
  for (var k = 0; k < n; k++) {
    if (comps === 1) { var g = bytes[k] || 0; out.push(g, g, g); }
    else if (comps === 4) { var K = bytes[k * 4 + 3] || 0; out.push(255 - Math.min(255, (bytes[k * 4] || 0) + K), 255 - Math.min(255, (bytes[k * 4 + 1] || 0) + K), 255 - Math.min(255, (bytes[k * 4 + 2] || 0) + K)); }
    else out.push(bytes[k * 3] || 0, bytes[k * 3 + 1] || 0, bytes[k * 3 + 2] || 0);
  }
  return out;
}
var CRC_T_ = null;
function crc32_(arr) {
  if (!CRC_T_) { CRC_T_ = []; for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC_T_[n] = c >>> 0; } }
  var crc = 0xFFFFFFFF;
  for (var i = 0; i < arr.length; i++) crc = CRC_T_[(crc ^ arr[i]) & 255] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}
// Minimal zlib/deflate decoder (stored, fixed and dynamic Huffman blocks).
function inflate_(src, pos) {
  var out = [], bit = 0, cnt = 0;
  var LB = [3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258],
      LE = [0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0],
      DB = [1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577],
      DE = [0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
  function gb() { if (!cnt) { bit = src[pos++]; cnt = 8; } var b = bit & 1; bit >>>= 1; cnt--; return b; }
  function bits(n) { var v = 0; for (var i = 0; i < n; i++) v |= gb() << i; return v; }
  function build(L, n) {
    var c = [], o = [], s = [], i;
    for (i = 0; i < 16; i++) c[i] = 0;
    for (i = 0; i < n; i++) c[L[i] || 0]++;
    c[0] = 0; o[1] = 0;
    for (i = 1; i < 15; i++) o[i + 1] = o[i] + c[i];
    for (i = 0; i < n; i++) if (L[i]) s[o[L[i]]++] = i;
    return { c: c, s: s };
  }
  function dec(t) {
    var code = 0, first = 0, idx = 0;
    for (var l = 1; l < 16; l++) {
      code |= gb(); var c = t.c[l];
      if (code - c < first) return t.s[idx + code - first];
      idx += c; first = (first + c) << 1; code <<= 1;
    }
    throw new Error('inflate');
  }
  var last;
  do {
    last = gb(); var type = bits(2);
    if (type === 0) { cnt = 0; var n = src[pos] | src[pos + 1] << 8; pos += 4; for (var q = 0; q < n; q++) out.push(src[pos++]); continue; }
    var lt, dt, L = [], i;
    if (type === 1) {
      for (i = 0; i < 288; i++) L[i] = i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8;
      lt = build(L, 288); L = []; for (i = 0; i < 30; i++) L[i] = 5; dt = build(L, 30);
    } else if (type === 2) {
      var hl = bits(5) + 257, hd = bits(5) + 1, hc = bits(4) + 4, ORD = [16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15], CL = [];
      for (i = 0; i < 19; i++) CL[i] = 0;
      for (i = 0; i < hc; i++) CL[ORD[i]] = bits(3);
      var ct = build(CL, 19), ln = [];
      while (ln.length < hl + hd) {
        var sy = dec(ct);
        if (sy < 16) ln.push(sy);
        else if (sy === 16) { var pv = ln[ln.length - 1], r = 3 + bits(2); while (r--) ln.push(pv); }
        else { var z = sy === 17 ? 3 + bits(3) : 11 + bits(7); while (z--) ln.push(0); }
      }
      lt = build(ln.slice(0, hl), hl); dt = build(ln.slice(hl), hd);
    } else throw new Error('inflate');
    for (;;) {
      var s = dec(lt);
      if (s < 256) out.push(s);
      else if (s === 256) break;
      else {
        s -= 257;
        var len = LB[s] + bits(LE[s]), ds = dec(dt), dist = DB[ds] + bits(DE[ds]), st = out.length - dist;
        for (var k = 0; k < len; k++) out.push(out[st + k]);
      }
    }
  } while (!last);
  return out;
}

// OCR one image blob and return its text (the temporary Doc is trashed).
function ocrBlobText_(imgBlob, tag, lang) {
  lang = /^(en|hi)$/.test(String(lang || '')) ? lang : 'en';
  var meta = { title: '__tmp_ocr_' + tag, mimeType: 'application/vnd.google-apps.document' };
  var mime = imgBlob.getContentType() || 'image/jpeg';
  var readDoc = function (id) {
    var t = '';
    if (!id) return t;
    try { stashExtract_(id); } catch (eS) {}
    try { t = DocumentApp.openById(id).getBody().getText() || ''; } catch (e2) {}
    try { DriveApp.getFileById(id).setTrashed(true); } catch (e3) {}
    return t;
  };
  var txt = '';
  // 1. Advanced Drive service. With Drive v3 this can make a Doc that holds
  //    only the picture and no text, so an empty result falls through to 2.
  try {
    var res = (typeof Drive.Files.insert === 'function')
      ? Drive.Files.insert(meta, imgBlob, { ocr: true, ocrLanguage: lang, convert: true })
      : Drive.Files.create({ name: meta.title, mimeType: meta.mimeType }, imgBlob, { ocr: true, ocrLanguage: lang });
    txt = readDoc(res && res.id);
  } catch (e1) {}
  // 2. Drive v2 upload with convert + ocr, the path that reliably runs OCR.
  if (!String(txt).replace(/\s+/g, '')) {
    try {
      var boundary = 'rlpg' + Date.now();
      var pre = Utilities.newBlob('--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n').getBytes();
      var mb = Utilities.newBlob(JSON.stringify({ title: meta.title, mimeType: meta.mimeType })).getBytes();
      var mid = Utilities.newBlob('\r\n--' + boundary + '\r\nContent-Type: ' + mime + '\r\n\r\n').getBytes();
      var post = Utilities.newBlob('\r\n--' + boundary + '--\r\n').getBytes();
      var payload = [].concat(pre, mb, mid, imgBlob.getBytes(), post);
      var r = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v2/files?uploadType=multipart&convert=true&ocr=true&ocrLanguage=' + lang,
        { method: 'post', contentType: 'multipart/related; boundary=' + boundary, payload: payload,
          muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } });
      var j = null; try { j = JSON.parse(r.getContentText() || '{}'); } catch (eP) {}
      txt = readDoc(j && j.id);
      if (!j || !j.id) ocrBlobText_.lastErr = 'Drive ' + r.getResponseCode() + ': ' + String(r.getContentText()).slice(0, 200);
    } catch (eR) { ocrBlobText_.lastErr = String(eR); }
  }
  // 3. Plain upload, then a Docs-format copy with OCR.
  if (!String(txt).replace(/\s+/g, '')) {
    try {
      var raw = DriveApp.createFile(imgBlob.setName(meta.title + '.jpg'));
      try { stashExtract_(raw.getId()); } catch (eS2) {}
      var cp = UrlFetchApp.fetch('https://www.googleapis.com/drive/v2/files/' + raw.getId() + '/copy?convert=true&ocr=true&ocrLanguage=' + lang,
        { method: 'post', contentType: 'application/json', payload: JSON.stringify({ title: meta.title, mimeType: meta.mimeType }),
          muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } });
      var jc = null; try { jc = JSON.parse(cp.getContentText() || '{}'); } catch (eP2) {}
      txt = readDoc(jc && jc.id);
      try { raw.setTrashed(true); } catch (eT) {}
    } catch (eC) { ocrBlobText_.lastErr = String(eC); }
  }
  return txt;
}

// Annexure tables. Drive's PDF conversion often turns an annexure's table
// into loose lines. When the document has an Annexure heading with no table
// after it, Gemini reads the PDF for just those tables and each one replaces
// the run of lines made of its words.
var ANNEX_PROMPT = 'Return ONLY the tables printed in this document\'s annexures (Annexure I, Annexure II, Annex-A, Appendix, Schedule, Proforma, Form …), in order, as HTML <table> elements, nothing else — no headings, no paragraphs, no markdown. Read scanned and landscape pages too. Copy every cell exactly as printed. First row of column headings as <th>; every cell its own <td>; one row per <tr>; empty cells as <td></td>; merged cells with colspan/rowspan. A form or proforma laid out in rows and columns (with or without ruling lines, including blank rows to be filled in) is a table. Text in a cell may use <b> and <br>. Before each table put an HTML comment naming its annexure exactly as printed, e.g. <!--Annexure I-->.';
// Gemini reads the PDF for its annexure tables only. Returns
// { ok, tables: [{ label, html }] } with each table already styled.
var ALL_TABLES_PROMPT = 'Return ONLY the tables printed anywhere in this document (in the body and in any annexure), in order, as HTML <table> elements, nothing else — no headings, no paragraphs, no markdown. Anything printed in rows and columns is a table, with or without ruling lines: rate charts, entitlement / ceiling tables by level or grade, schedules, statements, proformas. Read scanned and landscape pages too. Copy every cell exactly as printed. First row of column headings as <th>; every cell its own <td>; one row per <tr>; empty cells as <td></td>; merged cells with colspan/rowspan. Text in a cell may use <b> and <br>. Before each table put an HTML comment naming it (its annexure or the heading above it), e.g. <!--Annexure I--> or <!--Entitlement-->.';
function annexTablesFetch_(id, allTables) {
  try { gemKey_(); } catch (eK) { return { ok: false, error: 'GEMINI_API_KEY is not set in Script properties.' }; }
  var f; try { f = DriveApp.getFileById(id); } catch (eF) { return { ok: false, error: 'File not found in Drive.' }; }
  var mime = f.getMimeType(), blob;
  try {
    if (mime === MimeType.GOOGLE_DOCS) blob = f.getAs(MimeType.PDF);
    else if (/pdf|image\//.test(mime)) blob = f.getBlob();
    else return { ok: false, error: 'Only PDF, image or Google Doc files can be read this way.' };
  } catch (eB) { return { ok: false, error: 'Could not read the file: ' + eB }; }
  var bytes = blob.getBytes();
  if (bytes.length > 18 * 1024 * 1024) return { ok: false, error: 'The file is too large (over 18 MB).' };
  var payload = { contents: [{ role: 'user', parts: [
    { inline_data: { mime_type: blob.getContentType() || mime, data: Utilities.base64Encode(bytes) } },
    { text: allTables ? ALL_TABLES_PROMPT : ANNEX_PROMPT } ] }],
    generationConfig: { temperature: 0, maxOutputTokens: 24000 } };
  var g = gemRun_(payload, { maxTries: 2, budgetMs: 120000 });
  _gemLastErr = g.error || '';
  if (g.error) return { ok: false, error: g.error };
  var out = String(g.text || '').replace(/^\s*```(?:html)?\s*/i, '').replace(/\s*```\s*$/, '')
    .replace(/<(script|style|iframe|object)[\s\S]*?<\/\1>/gi, '').replace(/\son\w+="[^"]*"/gi, '');
  var CELL = 'border:1px solid #d9d2c8;padding:7px 9px;vertical-align:top;line-height:1.5;';
  var tables = [], re = /(?:<!--\s*([\s\S]*?)\s*-->\s*)?(<table\b[\s\S]*?<\/table>)/gi, m;
  while ((m = re.exec(out)) !== null) {
    var tb = m[2]
      .replace(/<table\b[^>]*>/i, '<table style="border-collapse:collapse;width:max-content;min-width:100%;margin:0 0 12px;">')
      .replace(/<td\b((?:(?!style=)[^>])*)>/gi, '<td$1 style="' + CELL + '">')
      .replace(/<th\b((?:(?!style=)[^>])*)>/gi, '<th$1 style="' + CELL + 'font-weight:700;background:#FFFBEB;">');
    tables.push({ label: String(m[1] || '').slice(0, 80), html: '<div style="overflow-x:auto;max-width:100%;-webkit-overflow-scrolling:touch;">' + tb + '</div>' });
  }
  if (!tables.length) return { ok: false, error: 'Gemini found no annexure tables in the file.' + (g.finish === 'MAX_TOKENS' ? ' (reply cut off)' : '') };
  return { ok: true, tables: tables, model: g.model };
}
// Annexure tables. Drive's PDF conversion often turns an annexure's table
// into loose lines, or drops a scanned annexure page altogether. When the
// document mentions an annexure and has fewer tables than annexures, the
// tables Gemini reads replace the lines made of their words; any that match
// nothing are added at the end under their annexure name.
// A table in the body that Drive flattened into loose lines: several short
// lines in a row, most holding figures (Rs., amounts, levels, serial numbers),
// under a column-heading-like line (S.No / Level / Rate / Amount / Ceiling …).
function looksTabular_(text) {
  var lines = String(text || '').split(/\n+/).map(function (l) { return l.trim(); }).filter(String);
  var run = 0, best = 0, head = /\b(s\.?\s*no|sl\.?\s*no|level|grade|pay\s*level|category|rate|amount|ceiling|entitlement|limit|per\s*month|rs\.?|₹|designation|particulars)\b/i;
  var hasHead = lines.some(function (l) { return l.length < 80 && head.test(l) && (l.match(head) || []).length >= 1 && /\s{2,}|\t|\|/.test(l) || (l.length < 60 && /(s\.?\s*no|sl\.?\s*no)/i.test(l)); });
  lines.forEach(function (l) {
    var short = l.length <= 70, fig = /\d/.test(l) && (/rs\.?|₹|\/-|\d{3,}|level|^\(?[ivx\d]+[.)]/i.test(l));
    if (short && fig) { run++; if (run > best) best = run; } else if (!short) run = 0;
  });
  return best >= 4 && (hasHead || best >= 6);
}
// Loose-text tables left in the body (outside every real <table>): three shapes.
// 1) short figure lines under a column heading (looksTabular_), 2) one cell per line (many very short lines, mostly
// figures), 3) rows whose columns are separated by tabs, pipes or wide gaps.
// 4) one cell per line: Drive's conversion writes each cell as its own short line with its own indent
// (<p style="margin-left:Xpt;line-height:1.4">cell</p>). A run of such lines whose indents keep coming
// back to the same few positions is a flattened table.
function cellLineTables_(html) {
  var re = /<p\b[^>]*style="([^"]*)"[^>]*>([\s\S]*?)<\/p>/gi, m, run = [], found = false;
  var check = function () {
    if (run.length >= 9) {
      var xs = {}, back = 0, prev = null;
      run.forEach(function (x) { var k = Math.round(x / 6); xs[k] = (xs[k] || 0) + 1; if (prev !== null && x < prev - 8) back++; prev = x; });
      var cols = Object.keys(xs).filter(function (k) { return xs[k] >= 3; }).length;
      if (cols >= 2 && back >= 3) found = true;
    }
    run = [];
  };
  while ((m = re.exec(String(html || ''))) !== null && !found) {
    var st = m[1], t = m[2].replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
    if (/line-height:\s*1\.4\b/.test(st) && !/text-align:\s*center/.test(st) && t && t.length <= 110) {
      var mx = /margin-left:\s*(-?[\d.]+)pt/.exec(st); run.push(mx ? parseFloat(mx[1]) : 0);
    } else if (t) check();
  }
  check();
  return found;
}
function looseTables_(html) {
  if (cellLineTables_(html)) return true;
  var h = String(html || '').replace(/<table\b[\s\S]*?<\/table>/gi, ' ');
  var lines = h.replace(/<(br|\/p|\/div|\/li|\/h\d|\/tr)\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .split(/\n+/).map(function (l) { return l.replace(/\s+$/, '').replace(/^\s+/, ''); }).filter(String);
  if (lines.length < 4) return false;
  if (looksTabular_(lines.join('\n'))) return true;
  var run = 0, figs = 0, pure = 0, gap = 0, i;
  for (i = 0; i < lines.length; i++) {
    var l = lines[i];
    if (l.length <= 24) { run++; if (/\d/.test(l)) figs++; if (/^[\d.,\s\-–\/%₹()]+$|^(rs\.?|nil|n\.?a\.?)\s*[\d.,\-]*$/i.test(l)) pure++; if (run >= 10 && figs >= run * 0.6 && pure >= 4) return true; }
    else { run = 0; figs = 0; pure = 0; }
    if ((l.match(/\S(?=(?:\t+| {3,}|\s*\|\s*)\S)/g) || []).length >= 2) { if (++gap >= 3) return true; } else gap = 0;
  }
  return false;
}
function annexTables_(id, html, text) {
  var all = String(text || '') + ' ' + String(html || '').replace(/<[^>]+>/g, ' ');
  if (!html) return html;
  var loose = looseTables_(html);
  // No annexure, but a flattened table in the body (also beside real tables): read every table.
  if (!/annex/i.test(all)) {
    if (!loose) return html;
    var r0 = annexTablesFetch_(id, true);
    return r0.ok ? mergeAnnexTables_(html, r0.tables) : html;
  }
  var labels = {}; (all.match(/annex(?:ure)?[\s\-–:.]*[ivxlc]{1,5}\b|annex(?:ure)?[\s\-–:.]*[0-9a-z]\b/gi) || []).forEach(function (l) { labels[l.toLowerCase().replace(/[^a-z0-9]/g, '')] = 1; });
  var need = Math.max(1, Object.keys(labels).length);
  if ((html.match(/<table\b/gi) || []).length >= need + 1 && !loose) return html;
  var r = annexTablesFetch_(id, loose);
  if (!r.ok) return html;
  return mergeAnnexTables_(html, r.tables);
}
function mergeAnnexTables_(html, tables) {
  var words = function (s) { return String(s || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&amp;/g, ' ').toLowerCase().match(/[a-z0-9\u0900-\u0dff]+/g) || []; };
  var have = (html.match(/<table\b[\s\S]*?<\/table>/gi) || []).map(function (t) { return words(t).join(' '); });
  tables.forEach(function (t) {
    var W = words(t.html); if (W.length < 4) return;
    var key = W.join(' ');
    if (have.some(function (h) { return h === key || (h.length > 40 && key.indexOf(h) >= 0) || (key.length > 40 && h.indexOf(key) >= 0); })) return;
    var bag = {}; W.forEach(function (w) { bag[w] = (bag[w] || 0) + 1; });
    var pRe = /<p\b[^>]*>[\s\S]*?<\/p>/gi, ps = [], pm;
    while ((pm = pRe.exec(html)) !== null) ps.push({ s: pm.index, e: pm.index + pm[0].length, w: words(pm[0]) });
    var best = null;
    for (var i = 0; i < ps.length; i++) {
      if (!ps[i].w.length) continue;
      var left = {}; for (var k in bag) left[k] = bag[k];
      var used = 0, j = i, last = i;
      for (; j < ps.length; j++) {
        var pw = ps[j].w; if (!pw.length) continue;
        var fit = pw.filter(function (w) { if (left[w] > 0) { left[w]--; return true; } return false; }).length;
        if (fit < pw.length * 0.75) break;
        used += fit; last = j;
      }
      if (used >= W.length * 0.6 && (!best || used > best.used)) best = { i: i, last: last, used: used };
    }
    if (best) html = html.slice(0, ps[best.i].s) + t.html + html.slice(ps[best.last].e);
    else html += (t.label ? '<p style="text-align:center"><b><u>' + t.label.replace(/[<>&]/g, '') + '</u></b></p>' : '') + t.html;
    have.push(key);
  });
  return html;
}

function attachPdfLinks_(html, uris) {
  uris = uris || [];
  if (!uris.length) return html;
  var out = String(html || ''), used = {};
  uris.forEach(function (u) {
    if (out.indexOf('href="' + u + '"') >= 0) { used[u] = 1; return; }
    var next = linkAnchorInHtml_(out, u);
    if (next) { out = next; used[u] = 1; }
  });
  out = linkCitations_(out, uris, used);
  var leftover = uris.filter(function (u) { return !used[u]; });
  if (!out || !out.trim()) return '';   // nothing to hang a link list on
  // A link whose anchor text cannot be located (an icon, or "click here" drawn
  // as an image) is still listed, so no destination in the PDF is lost.
  if (leftover.length) {
    out += '<div style="margin:14px 0 0;padding:11px 13px;background:#FDF6F6;border:1px solid #F0DADA;border-radius:10px">' +
      '<div style="font-size:11px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:#8A6A6A;margin-bottom:6px">Links in this document</div>' +
      leftover.map(function (u) {
        var t = '';
        try { t = decodeURIComponent((u.split(/[?#]/)[0].split('/').pop() || u)); } catch (e) { t = u; }
        return '<div style="margin:0 0 4px"><a href="' + u + '" target="_blank" rel="noopener">' + escHtml_(t || u) + '</a></div>';
      }).join('') + '</div>';
  }
  return out;
}

// ── Full-text index + search ──────────────────────────────────────────
// Every extraction is written to a Drive JSON cache (id to flattened text), so
// searching matches document CONTENT and never re-OCRs. Run buildTextIndex()
// once (or on a daily trigger) to fill the cache for files nobody has opened.
var TEXT_CACHE_FILE = '__rulings_text.json';
var TEXT_CACHE_MAX  = 24000; // chars kept per file

function textCacheFile() {
  var root = extractDriveRoot_();
  var it = root ? root.getFilesByName(TEXT_CACHE_FILE) : DriveApp.getFilesByName(TEXT_CACHE_FILE);
  if (it.hasNext()) return it.next();
  return createOwned_(root, TEXT_CACHE_FILE, '{}', 'application/json');
}
function getTextCache() {
  try { return JSON.parse(textCacheFile().getBlob().getDataAsString() || '{}'); } catch (e) { return {}; }
}
function putTextCache(o) {
  try { textCacheFile().setContent(JSON.stringify(o || {})); } catch (e) {}
}
function flatten_(t) {
  return String(t || '').replace(/\s+/g, ' ').trim().slice(0, TEXT_CACHE_MAX);
}
function cacheText_(id, text) {
  var c = getTextCache();
  c[id] = flatten_(text);
  putTextCache(c);
}
function has_(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

// A single Drive query answers "has anything been uploaded since the cached
// file list was written?" — cheap enough to run on every request, so a new
// circular shows up at once instead of waiting for the nightly rebuild.
function driveHasNewer_(sinceMs) {
  // Uploads often keep the file's original "modified" date, so the newest
  // files by date ADDED to Drive are checked first.
  // Only a real circular counts: the app's own writes (caches, logs, saved
  // posts, blog images, OCR scratch copies and converted Google Docs/Sheets)
  // used to count too, so the list was rebuilt on nearly every request —
  // ~30 s per check, and a new stamp each time, so phones re-downloaded the
  // whole index and often gave up before new posts arrived.
  var skip = function (nm, mime) {
    nm = String(nm || ''); mime = String(mime || '');
    return /\.json$/i.test(nm) || /^__/.test(nm) || /_raw$/.test(nm) || /^post_img_/.test(nm) ||
      mime.indexOf('application/vnd.google-apps.') === 0;
  };
  try {
    var list = null;
    try { list = Drive.Files.list({ q: 'trashed = false', orderBy: 'createdTime desc', pageSize: 30, fields: 'files(name,mimeType,createdTime)' }); } catch (e3) {}
    if (list && list.files) {
      for (var i = 0; i < list.files.length; i++) {
        var f3 = list.files[i];
        if (skip(f3.name, f3.mimeType)) continue;
        if (new Date(f3.createdTime).getTime() > sinceMs - 60000) return true;
        break;
      }
    } else {
      try { list = Drive.Files.list({ q: 'trashed = false', orderBy: 'createdDate desc', maxResults: 30 }); } catch (e2) {}
      if (list && list.items) {
        for (var j = 0; j < list.items.length; j++) {
          var f2 = list.items[j];
          if (skip(f2.title, f2.mimeType)) continue;
          if (new Date(f2.createdDate).getTime() > sinceMs - 60000) return true;
          break;
        }
      }
    }
  } catch (eC) {}
  try {
    var iso = Utilities.formatDate(new Date(sinceMs - 60000), 'UTC', "yyyy-MM-dd'T'HH:mm:ss");
    var q = 'trashed = false and modifiedDate > "' + iso + '"';
    var it = DriveApp.searchFiles(q), n = 0;
    while (it.hasNext() && n < 60) {
      n++;
      var fx = it.next(), mx = '';
      try { mx = fx.getMimeType(); } catch (eM) {}
      if (skip(fx.getName(), mx)) continue;
      return true;
    }
  } catch (e) {}
  return false;
}

function indexPayload_(force) {
  var idx = null, f = null;
  if (!force) {
    try { idx = JSON.parse(readIndexCache() || 'null'); } catch (e) {}
    // A saved list with no posts is a failed scan, never a real answer.
    if (idx && !(idx.items && idx.items.length)) idx = null;
    try { f = indexCacheFile(); } catch (e) {}
    // A fresh upload invalidates the cached list even while it is still in TTL.
    if (idx && f && driveHasNewer_(f.getLastUpdated().getTime())) idx = null;
  }
  if (idx) return idx;
  var built = buildIndex();
  // The stamp changes only when the list itself changed, so the 30-minute
  // rebuild no longer makes every device download the full index again.
  try {
    var pf = f || indexCacheFile(), prev = null;
    if (pf && !built.partial) prev = JSON.parse(pf.getBlob().getDataAsString() || 'null');
    var sig = function (x) { return (x.items || []).map(function (i) { return i.id + '|' + i.name + '|' + i.date + '|' + i.category; }).join('\n'); };
    if (prev && prev.syncedAt && !prev.partial && sig(prev) === sig(built)) built.syncedAt = prev.syncedAt;
  } catch (eS) {}
  // A scan that found nothing (timeout, Drive hiccup) must not overwrite the
  // saved list or sit in the cache as 'zero posts'.
  if (built && built.items && built.items.length) { try { writeIndexCache(JSON.stringify(built)); } catch (e) {} }
  return built;
}

// ── Conversion control (admin) ────────────────────────────────────────
// ?convert=status            → how many circulars still have no text
// ?convert=run&pin=          → convert one batch; repeat until remaining = 0
// ?convert=file&id=ID&pin=   → force a fresh conversion of one file
// ?convert=reset&pin=        → forget all extracted text and start over
// ── One-time tidy-up: sweep existing extraction artefacts ────────────────
// Everything the extraction ever produced and left behind — converted Google
// Docs, OCR scratch documents, "_raw" uploads and the document cache — is
// moved into DOP-Circulars / Extracted Posts. A Drive move keeps the file id,
// so every saved bookmark, correction and shared link in the app still
// resolves; the files simply stop being indexed as separate posts.
// Run from the editor, or call ?tidy=extracted&pin=  (add &dry=1 to preview).
function moveExtractedPosts(opts) {
  opts = opts || {};
  var target = extractFolder_();
  var targetId = target.getId();
  var moved = [], skipped = 0, scanned = 0;
  var DOC_MIME = 'application/vnd.google-apps.folder';

  function looksExtracted_(name, mime) {
    var n = String(name || '');
    if (/^__tmp_/.test(n)) return true;
    if (/^__rulings/.test(n)) return true;
    if (/_raw$/.test(n)) return true;
    if (/^__auth_check__/.test(n)) return true;
    // A native Google Doc inside the circulars tree is always a conversion
    // artefact: the repository itself holds PDFs, images and Office files.
    if (String(mime || '') === 'application/vnd.google-apps.document') return true;
    return false;
  }

  function sweep_(folder) {
    if (folder.getId() === targetId) return;
    var fi = folder.getFiles();
    while (fi.hasNext()) {
      var f = fi.next();
      scanned++;
      var mime = '';
      try { mime = f.getMimeType(); } catch (eM) {}
      if (!looksExtracted_(f.getName(), mime)) { skipped++; continue; }
      moved.push({ id: f.getId(), name: f.getName(), from: folder.getName() });
      if (!opts.dryRun) {
        try {
          target.addFile(f);
          folder.removeFile(f);
        } catch (eMv) {}
      }
    }
    var sub = folder.getFolders();
    while (sub.hasNext()) {
      var s = sub.next();
      if (s.getId() === targetId) continue;
      // The old document cache folder belongs inside Extracted Posts.
      if (String(s.getName()).toLowerCase() === String(DOC_CACHE_FOLDER).toLowerCase()) {
        if (!opts.dryRun) {
          try { target.addFolder(s); folder.removeFolder(s); } catch (eF) {}
        }
        moved.push({ id: s.getId(), name: s.getName(), from: folder.getName(), folder: true });
        continue;
      }
      sweep_(s);
    }
  }

  try { sweep_(rootFolder()); } catch (e1) {}
  // Loose artefacts that landed in My Drive rather than in the circulars tree.
  try {
    var rootDrive = DriveApp.getRootFolder();
    if (rootDrive.getId() !== targetId) {
      var rf = rootDrive.getFiles();
      while (rf.hasNext()) {
        var g = rf.next();
        scanned++;
        var gm = '';
        try { gm = g.getMimeType(); } catch (eM2) {}
        var nm = g.getName();
        // In My Drive only the unmistakable scratch names are swept, so a
        // document the administrator keeps there is never touched.
        if (!/^__tmp_|_raw$|^__auth_check__/.test(nm)) { skipped++; continue; }
        moved.push({ id: g.getId(), name: nm, from: 'My Drive' });
        if (!opts.dryRun) {
          try { target.addFile(g); rootDrive.removeFile(g); } catch (eMv2) {}
        }
      }
    }
  } catch (e2) {}

  // The repository index no longer lists them, so refresh what the app reads.
  if (!opts.dryRun && moved.length) { try { refreshIndexCache(); } catch (e3) {} }

  return {
    ok: true,
    dryRun: !!opts.dryRun,
    folder: EXTRACT_FOLDER_NAME,
    scanned: scanned,
    movedCount: moved.length,
    keptInPlace: skipped,
    moved: moved.slice(0, 120)
  };
}

function convertRequest_(p) {
  try { return convertRequestInner_(p); }
  catch (err) { return { ok: false, error: 'Conversion failed: ' + String((err && err.message) || err) }; }
}
function convertRequestInner_(p) {
  var what = String(p.convert || '');
  if (what === 'status') return convertStatus();
  if (String(p.pin || '') !== currentPin()) return { ok: false, error: 'Admin PIN required.' };
  if (what === 'file') return reconvertFile(p.id);
  if (what === 'tables') return aiTablesFile_(p.id);
  if (what === 'reset') return resetConversions();
  if (what === 'run' || what === 'all') {
    var r = buildTextIndex();
    r.ok = true;
    // Keep going on its own until every file is done, so the admin does not
    // have to sit and press the button repeatedly.
    if (r.remaining > 0) scheduleConvertResume_();
    else { try { writeSearchIndexFile(); } catch (e) {} }
    return r;
  }
  return { ok: false, error: 'Unknown convert action.' };
}

function convertStatus() {
  var items = indexPayload_().items || [];
  var cache = getTextCache();
  var pending = 0, withText = 0, empty = 0;
  items.forEach(function (it) {
    if (!has_(cache, it.id)) pending++;
    else if (cache[it.id]) withText++;
    else empty++;
  });
  return { ok: true, total: items.length, converted: withText,
           pending: pending, noText: empty };
}

// Drop one file's cached text (and any stale saved extraction) and read it
// again from Drive — the admin's fix for a bad or truncated conversion.
function reconvertFile(id) {
  id = String(id || '');
  if (!id) return { ok: false, error: 'Missing file id.' };
  var t0 = Date.now();
  docCacheDrop_(id);
  var r = extractTextRaw_(id, { ignoreSaved: true });
  var text = flatten_(r && r.text);
  // Large books (CCS Leave Rules etc.) can use most of the time limit on the
  // extraction; the search-cache update is then left to the hourly pass so
  // the request finishes instead of being cut off with an HTML error page.
  if (Date.now() - t0 < 200000) { try { var cache = getTextCache(); cache[id] = text; putTextCache(cache); } catch (eC) {} }
  try { if (r && r.text && r.text.trim() && !r.override) docCachePut_(id, r); } catch (eD) {}
  return { ok: true, id: id, chars: text.length, name: (r && r.name) || '',
           html: (r && r.html) || '', text: (r && r.text) || '',
           error: (r && r.error) || '' };
}

function resetConversions() {
  putTextCache({});
  var r = buildTextIndex();
  if (r.remaining > 0) scheduleConvertResume_();
  return { ok: true, reset: true, added: r.added, remaining: r.remaining, total: r.total };
}

// A one-shot trigger a minute out picks up where the time budget stopped.
function scheduleConvertResume_() {
  try {
    ScriptApp.getProjectTriggers().forEach(function (t) {
      if (t.getHandlerFunction() === 'resumeConvert') ScriptApp.deleteTrigger(t);
    });
    ScriptApp.newTrigger('resumeConvert').timeBased().after(60 * 1000).create();
  } catch (e) {}
}
function resumeConvert() {
  var r = buildTextIndex();
  if (r.remaining > 0) scheduleConvertResume_();
  else { cancelConvertResume_(); try { writeSearchIndexFile(); } catch (e) {} }
  return r;
}
function cancelConvertResume_() {
  try {
    ScriptApp.getProjectTriggers().forEach(function (t) {
      if (t.getHandlerFunction() === 'resumeConvert') ScriptApp.deleteTrigger(t);
    });
  } catch (e) {}
}

// Runs on an hourly trigger: converts anything newly uploaded to the folder
// without waiting for the nightly pass. No-op when everything is already done.
function hourlyConvert() {
  var s = convertStatus();
  if (!s.pending) return s;
  refreshIndexCache();
  return resumeConvert();
}

// Extract and cache the text of every indexed file that has not been read yet.
// Time-budgeted and resumable: re-run until "remaining" reaches 0.
// Apps Script kills a run at 6 minutes and keeps nothing from it, so:
//  - a run stops starting files once it is past 150 s, or the slowest file so far
//    would take it past 300 s;
//  - the cache is saved at least once a minute, so a cut-off run keeps its work;
//  - a run marks the file it is reading; a later run that finds the mark from a
//    run that died skips that file (it cannot finish in time);
//  - a run that starts while another is still going (under 6 minutes old) does
//    nothing, so two runs never overwrite each other's saves.
function buildTextIndex() {
  var start = Date.now(), pr = props();
  var running = +(pr.getProperty('CONVERT_RUNNING') || 0);
  if (running && Date.now() - running < 360000) {
    return { total: 0, cached: 0, withText: 0, added: 0, remaining: 1, busy: true,
             note: 'Another conversion run is still going. It will be checked again in a minute.' };
  }
  pr.setProperty('CONVERT_RUNNING', String(Date.now()));
  // A follow-up is booked before any work starts. If this run is cut off by the
  // 6-minute limit, the next run still comes a minute later (resumeConvert cancels it when done).
  try { scheduleConvertResume_(); } catch (eSch) {}
  var items = indexPayload_().items || [];
  var cache = getTextCache(), added = 0, remaining = 0;
  // A file whose run was cut off by the 6-minute limit is tried again once. Only a second
  // cut-off marks it as having no text, so one slow file is not lost for good.
  var stuck = pr.getProperty('CONVERT_CUR');
  if (stuck) {
    pr.deleteProperty('CONVERT_CUR');
    var kills = {};
    try { kills = JSON.parse(pr.getProperty('CONVERT_KILLS') || '{}') || {}; } catch (eKi) { kills = {}; }
    kills[stuck] = (kills[stuck] || 0) + 1;
    if (kills[stuck] >= 2 && !has_(cache, stuck)) cache[stuck] = '';
    pr.setProperty('CONVERT_KILLS', JSON.stringify(kills));
  }
  var lastSave = Date.now(), slowest = 0;
  try {
    // First, the posts that already have a saved copy in the extracted-posts folder.
    // Each takes about a second, so they are done before any slow conversion, which
    // can use up the whole run. Listing the folder once is quicker than asking for
    // each post's copy by name.
    var savedIds = {};
    try {
      var sfl = docCacheFolder_().getFiles();
      while (sfl.hasNext()) savedIds[sfl.next().getName().replace(/\.json$/, '')] = 1;
    } catch (eL) { savedIds = {}; }
    for (var k = 0; k < items.length; k++) {
      if (Date.now() - start > 240000) break;
      var ik = items[k];
      if ((has_(cache, ik.id) && cache[ik.id]) || !savedIds[ik.id]) continue;
      var sk = docCacheGet_(ik.id);
      if (sk && sk.text) cache[ik.id] = flatten_(sk.text);
      if (Date.now() - lastSave > 60000) { putTextCache(cache); lastSave = Date.now(); }
    }
    // Smaller files first. A very large scan can take longer than one run allows, so
    // the big ones (over 5 MB) go to the end and start only in the first minute of a run.
    var bigOf_ = function (x) { return (+x.sizeKB || 0) > 5000 ? 1 : 0; };
    var order = items.slice().sort(function (a, b) { return bigOf_(a) - bigOf_(b); });
    for (var i = 0; i < order.length; i++) {
      var it = order[i];
      if (has_(cache, it.id)) continue;
      var m = it.mimeType || '';
      var readable = m.indexOf('pdf') >= 0 || m.indexOf('image') >= 0 ||
                     m.indexOf('text/') === 0 || m.indexOf('google-apps.document') >= 0;
      if (!readable) {
        // Word files are not converted here, but a copy saved when the post was opened is used.
        var sv = docCacheGet_(it.id);
        cache[it.id] = (sv && sv.text) ? flatten_(sv.text) : '';
        continue;
      }
      var used = Date.now() - start;
      if (used > 150000 || used + slowest > 300000 || (bigOf_(it) && used > 60000)) { remaining++; continue; }
      pr.setProperty('CONVERT_CUR', it.id);
      var t1 = Date.now();
      // A post that was read before already has its full copy in the extracted-posts
      // folder: use that rather than converting it again. Without this, a saved post
      // stays out of the answers until this loop reaches it.
      var saved = docCacheGet_(it.id), fromSaved = !!(saved && saved.text);
      // A slow conversion can run out of time and end the run; what is done so far is saved first.
      if (!fromSaved) putTextCache(cache);
      var r = fromSaved ? saved : extractTextRaw_(it.id, { textOnly: true });
      cache[it.id] = flatten_(r && r.text);   // '' is remembered, so failures are not retried
      // Only the text is kept here. The full copy (links, pictures, tables) is made the
      // first time a reader opens the post, as it always was.
      // Timed and marked until the cache write is done too, so a run cut off while
      // writing counts that file as the one that stalled (it is not retried forever).
      slowest = Math.max(slowest, Date.now() - t1);
      pr.deleteProperty('CONVERT_CUR');
      if (cache[it.id]) added++;
      if (Date.now() - lastSave > 60000) { putTextCache(cache); lastSave = Date.now(); }
    }
  } finally {
    putTextCache(cache);
    pr.deleteProperty('CONVERT_RUNNING');
  }
  var withText = 0;
  Object.keys(cache).forEach(function (k) { if (cache[k]) withText++; });
  return { total: items.length, cached: Object.keys(cache).length, withText: withText,
           added: added, remaining: remaining };
}

// Words a question wraps around its real subject ("what is...", "how do I
// find...") — stripped so a query typed as a question still matches a
// document that only carries the meaningful words. Case-insensitive by
// construction (query and haystack are both lowercased below).
var SEARCH_STOPWORDS_ = {};
['what','when','where','why','how','who','whom','whose','which',
 'is','are','was','were','be','been','being','am','do','does','did','doing',
 'a','an','the','of','for','to','in','on','at','by','as','and','or','but','with',
 'about','regarding','can','could','should','would','will','shall','may','might',
 'you','me','i','we','my','our','please','tell','give','show','find','list',
 'need','want','know','there','any','related','this','that','these','those',
 'it','its','if','so','get','us'].forEach(function (w) { SEARCH_STOPWORDS_[w] = 1; });

function tokenize_(s) {
  // Keep digit groups joined by dots together ("09.11.2017" stays one token)
  // instead of splitting into three separate numbers.
  return String(s || '').toLowerCase().match(/[a-z0-9]+(?:\.[a-z0-9]+)+|[a-z0-9]+/g) || [];
}
// Whole-word matching: a query word like "fare" must not match inside
// "welfare" — the character immediately before/after a match (if any) must
// not itself be a letter/digit.
function isWordChar_(c) { return !!c && /[a-z0-9]/i.test(c); }
function wordIndexOf_(low, needle, from) {
  var i = low.indexOf(needle, from || 0);
  while (i >= 0) {
    var before = i > 0 ? low.charAt(i - 1) : '';
    var after = i + needle.length < low.length ? low.charAt(i + needle.length) : '';
    if (!isWordChar_(before) && !isWordChar_(after)) return i;
    i = low.indexOf(needle, i + 1);
  }
  return -1;
}
function wordCount_(low, needle) {
  var n = 0, i = wordIndexOf_(low, needle, 0);
  while (i >= 0) { n++; i = wordIndexOf_(low, needle, i + needle.length); }
  return n;
}
// A search word should also catch its plural/singular counterpart ("fare"
// finds "fares" too) without a full stemmer — just the common English
// pluralisation patterns.
function tokenVariants_(tok) {
  var out = [tok];
  if (tok.length > 3) {
    if (/ies$/.test(tok)) out.push(tok.slice(0, -3) + 'y');
    else if (/(?:[sxz]|[cs]h)es$/.test(tok)) out.push(tok.slice(0, -2));
    else if (/s$/.test(tok) && !/ss$/.test(tok)) out.push(tok.slice(0, -1));
    else out.push(tok + 's');
  } else {
    out.push(tok + 's');
  }
  return out;
}
function nextTokenMatch_(low, tok, from) {
  var variants = tokenVariants_(tok), best = null;
  for (var vi = 0; vi < variants.length; vi++) {
    var v = variants[vi];
    var idx = wordIndexOf_(low, v, from);
    if (idx >= 0 && (!best || idx < best.index)) best = { index: idx, length: v.length };
  }
  return best;
}
function tokenCountAny_(low, tok) {
  var n = 0, from = 0, m;
  while ((m = nextTokenMatch_(low, tok, from))) { n++; from = m.index + m.length; }
  return n;
}
// Used when scoring answers: short words ("da", "ta", "63") match whole words only, so
// "da" is not found inside "dak" or "dated". Longer words still match inside compounds
// ("rickshaw" finds "autorickshaw").
function termAt_(low, tok, from) {
  if (tok.length <= 3) return nextTokenMatch_(low, tok, from || 0);
  var i = low.indexOf(tok, from || 0);
  return i >= 0 ? { index: i, length: tok.length } : null;
}
function termCount_(low, tok) {
  var n = 0, from = 0, m;
  while ((m = termAt_(low, tok, from))) { n++; from = m.index + m.length; }
  return n;
}
// The words that actually carry meaning in the query — a question keeps only
// its subject, so "what is the TA rate for group C" reduces to the same
// tokens as "TA rate group C".
function meaningfulTokens_(q) {
  var toks = tokenize_(q);
  var kept = toks.filter(function (t) { return t.length > 1 && !SEARCH_STOPWORDS_[t]; });
  if (!kept.length) kept = toks;
  // "DA" is the short form of Dearness Allowance, which the rulings usually spell out.
  if (kept.indexOf('da') >= 0 && kept.indexOf('dearness') < 0) kept.push('dearness');
  return kept;
}

// Search names, categories, order numbers AND the cached document text.
// A saved correction (override) is preferred over the raw extraction.
// Every meaningful word of the query must appear somewhere in the file (in
// any order, anywhere in name/category/order-no/body) — so "pay commission
// group c" and "what is the pay commission for group c employees" both match
// the same documents, and matching is case-insensitive throughout.
function searchAll(query, limit, cat) {
  var q = String(query || '').trim().toLowerCase();
  if (q.length < 2) return { q: q, hits: [] };
  var tokens = meaningfulTokens_(q);
  var items = indexPayload_().items || [];
  // Scoping to the chosen department(s) up front — the common case, since the
  // app's department chips already narrow the view — means the scan and the
  // token search below only touch those departments' files instead of the
  // whole repository. Several departments arrive "|"-joined from a multi-select.
  var cats = cat ? String(cat).split('|').filter(function (c) { return c; }) : [];
  if (cats.length) items = items.filter(function (it) { return cats.indexOf(it.category) >= 0; });
  var cache = getTextCache(), ov = getOverrides();
  var lim = limit || 60, hits = [];
  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    var text = (ov[it.id] && ov[it.id].text) ? ov[it.id].text : (cache[it.id] || '');
    var meta = (it.name + ' ' + it.category + ' ' + (it.orderNo || '') + ' ' +
                ((ov[it.id] && ov[it.id].title) || '') + ' ' +
                ((ov[it.id] && ov[it.id].summary) || '')).toLowerCase();
    var low = String(text).toLowerCase();
    var hay = meta + ' ' + low;
    var matched = 0, count = 0, firstAt = -1, firstAtMeta = -1;
    for (var ti = 0; ti < tokens.length; ti++) {
      var tok = tokens[ti];
      var m0 = nextTokenMatch_(hay, tok, 0);
      if (!m0) continue;
      matched++;
      count += tokenCountAny_(hay, tok);
      if (firstAt < 0) { var mBody = nextTokenMatch_(low, tok, 0); if (mBody) firstAt = mBody.index; }
      // A match that only lands in the file name/category/order-no (not the
      // body) has nowhere in the body to build a snippet from — falling
      // through with an empty snippet left that result with no highlight
      // anywhere in the card, looking like it hadn't matched at all.
      if (firstAtMeta < 0 && nextTokenMatch_(meta, tok, 0)) firstAtMeta = 0;
    }
    // At least one meaningful word of the query must appear — requiring every
    // word made a multi-word question ("daily allowance during 7th CPC") miss
    // documents that used different phrasing for one of the words. Documents
    // matching more of the query's words are simply ranked higher, below.
    if (!matched) continue;
    var snippet = '';
    if (firstAt >= 0) {
      var from = Math.max(0, firstAt - 70);
      snippet = (from > 0 ? '\u2026' : '') + String(text).substr(from, 210).trim() + '\u2026';
    } else if (firstAtMeta >= 0) {
      // No body snippet to show — surface the metadata itself (department,
      // order number, file name) as the "snippet" so the match is visible.
      snippet = (it.name || '') + (it.category ? '  ·  ' + it.category : '') + (it.orderNo ? '  ·  ' + it.orderNo : '');
    }
    // The query's words appearing together, in order, as typed ("daily
    // allowance") outranks a document that only has them scattered apart —
    // and within that tier, density (how much of the document is really
    // about it) outranks a big compendium that only mentions it once.
    // The query typed as-is ("09.11.2017") is checked first — tokenising
    // strips the dots, so a space-joined phrase ("09 11 2017") never matches
    // a date written with dots, and the search fell through to the loose
    // per-token tier where an unrelated "11" elsewhere could outrank it.
    var rawQ = String(q || '').trim();
    var tokenPhrase = tokens.join(' ');
    var phrase = (rawQ && rawQ !== tokenPhrase && wordIndexOf_(hay, rawQ, 0) >= 0) ? rawQ : tokenPhrase;
    var phraseCount = phrase ? wordCount_(hay, phrase) : 0;
    var density = Math.min(200, (phraseCount * 2000) / Math.max(hay.length, 300));
    hits.push({ id: it.id, name: it.name, category: it.category, orderNo: it.orderNo || '',
                exact: wordIndexOf_(hay, q, 0) >= 0, inName: meta.indexOf(tokens[0] || '') >= 0,
                phraseHit: phraseCount > 0, density: density, matched: matched, count: count, snippet: snippet });
  }
  // Exact phrase (as typed) first, then the meaningful words together (ranked
  // by density), then how many of the query's words matched, then density.
  hits.sort(function (a, b) {
    if (a.exact !== b.exact) return a.exact ? -1 : 1;
    if (a.phraseHit !== b.phraseHit) return a.phraseHit ? -1 : 1;
    if (a.phraseHit && b.phraseHit && a.density !== b.density) return b.density - a.density;
    if (a.matched !== b.matched) return b.matched - a.matched;
    return b.count - a.count;
  });
  var cached = 0;
  Object.keys(cache).forEach(function (k) { if (cache[k]) cached++; });
  return { q: q, total: items.length, textIndexed: cached,
           truncated: hits.length > lim, hits: hits.slice(0, lim) };
}

// ── Static search index (for public hosting) ─────────────────────────
// One JSON file carrying the whole repository plus the extracted text of every
// circular, so the published site searches locally and touches Apps Script only
// when a visitor opens a specific document. Deploy it next to index.html.
//   1. run buildTextIndex() until remaining = 0
//   2. run writeSearchIndexFile()  → writes search-index.json to your Drive
//      (or open  <exec-url>?export=index  and save the response)
//   3. commit search-index.json to the repository root
var SEARCH_INDEX_FILE = 'search-index.json';
var SEARCH_TEXT_MAX   = 6000; // chars of body text kept per file

function buildSearchIndexJson(force, fast) {
  var idx = indexPayload_(force);
  var cache = getTextCache(), ov = getOverrides();
  // Fill in a few uncached files per request, so circulars added between
  // nightly runs become full-text searchable on their own. Skipped on a
  // forced resync — that call already pays for a full Drive rescan, and
  // stacking up to another 60s of OCR/conversion on top of it is exactly
  // the delay a manual "show me what's new" tap shouldn't have to wait on;
  // text still fills in on the next background/nightly pass either way.
  // fast: a device waiting for new posts never waits on OCR of other files.
  var budget = (force || fast) ? 0 : 8, dirty = false, start = Date.now();
  (idx.items || []).forEach(function (it) {
    if (budget <= 0 || has_(cache, it.id)) return;
    if (Date.now() - start > 60000) { budget = 0; return; }
    var m = it.mimeType || '';
    if (m.indexOf('pdf') < 0 && m.indexOf('image') < 0 &&
        m.indexOf('text/') !== 0 && m.indexOf('google-apps.document') < 0) { cache[it.id] = ''; dirty = true; return; }
    var r = extractTextRaw_(it.id);
    cache[it.id] = flatten_(r && r.text);
    dirty = true; budget--;
  });
  if (dirty) putTextCache(cache);
  var items = (idx.items || []).map(function (it) {
    var o = ov[it.id] || null;
    var text = (o && o.text) ? o.text : (cache[it.id] || '');
    return {
      id: it.id, name: (o && o.title) ? o.title : it.name,
      category: it.category, url: it.url, mimeType: it.mimeType,
      sizeKB: it.sizeKB, date: it.date, orderNo: it.orderNo || '',
      status: (o && o.status) || '',
      summary: (o && o.summary) || '',
      text: flatten_(text).slice(0, SEARCH_TEXT_MAX)
    };
  });
  return JSON.stringify({
    // The list's own build time, so it matches ?stamp=1 and devices can tell
    // "unchanged" without downloading everything.
    account: idx.account, syncedAt: idx.syncedAt || new Date().toISOString(),
    totalFiles: items.length, categories: idx.categories || [],
    items: items
  });
}

function writeSearchIndexFile() {
  var str = buildSearchIndexJson();
  var root = extractDriveRoot_();
  var it = root ? root.getFilesByName(SEARCH_INDEX_FILE) : DriveApp.getFilesByName(SEARCH_INDEX_FILE);
  if (it.hasNext()) it.next().setContent(str);
  else createOwned_(root, SEARCH_INDEX_FILE, str, 'application/json');
  return { file: SEARCH_INDEX_FILE, bytes: str.length };
}

// One-time: move everything extraction has ever written (loose caches, plus
// the whole Extracted Posts tree including the doc cache) into the folder
// named by EXTRACT_DRIVE_FOLDER_ID. The source Drive keeps only the circulars
// themselves, so its scan speed is unaffected.
function migrateExtractToNewDrive_() {
  var dest = extractDriveRoot_();
  if (!dest) return { ok: false, error: 'Set EXTRACT_DRIVE_FOLDER_ID to the shared folder id first.' };
  // Time-budgeted: stops well before Apps Script's 6-minute limit and
  // continues on its own every minute until everything has moved.
  var start = Date.now(), budget = 240000, moved = [], left = false;
  var over = function () { if (Date.now() - start > budget) { left = true; return true; } return false; };
  var moveFile = function (f) {
    dest.addFile(f);
    var ps = f.getParents();
    while (ps.hasNext()) { var p = ps.next(); if (p.getId() !== dest.getId()) { try { p.removeFile(f); } catch (e1) {} } }
  };
  [INDEX_CACHE_FILE, TEXT_CACHE_FILE, OVERRIDES_FILE, SEARCH_INDEX_FILE, BULK_LOG_FILE].forEach(function (nm) {
    if (over()) return;
    var it = DriveApp.getFilesByName(nm);
    while (it.hasNext() && !over()) {
      var f = it.next();
      var already = false, ps0 = f.getParents();
      while (ps0.hasNext()) { if (ps0.next().getId() === dest.getId()) already = true; }
      if (already) continue;
      moveFile(f); moved.push(nm);
    }
  });
  var old = null;
  try {
    var it2 = rootFolder().getFoldersByName(EXTRACT_FOLDER_NAME);
    if (it2.hasNext()) old = it2.next();
  } catch (e2) {}
  if (old && old.getId() !== dest.getId() && !over()) {
    // Whole subfolders (e.g. the document cache) move in one step each.
    var sf = old.getFolders();
    while (sf.hasNext() && !over()) {
      var s2 = sf.next();
      var same = dest.getFoldersByName(s2.getName());
      if (same.hasNext()) {
        // Merge into the folder already there, a batch at a time.
        var tgt = same.next(), fi2 = s2.getFiles();
        while (fi2.hasNext() && !over()) { var x = fi2.next(); tgt.addFile(x); s2.removeFile(x); moved.push(s2.getName() + '/' + x.getName()); }
        if (!left) { try { s2.setTrashed(true); } catch (eT) {} }
      } else { dest.addFolder(s2); old.removeFolder(s2); moved.push(s2.getName() + '/'); }
    }
    var fi = old.getFiles();
    while (fi.hasNext() && !over()) { var f2 = fi.next(); dest.addFile(f2); old.removeFile(f2); moved.push(f2.getName()); }
  }
  _extractFolder = null;
  try {
    ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'migrateResume_') ScriptApp.deleteTrigger(t); });
    if (left) ScriptApp.newTrigger('migrateResume_').timeBased().after(60 * 1000).create();
  } catch (eT2) {}
  return { ok: true, dest: dest.getUrl(), movedThisRun: moved.length, continuing: left,
           note: left ? 'Still moving; it continues by itself every minute. Open this link again later to check.' : 'All moved.' };
}
// Runs from the trigger; the index is rebuilt only once everything has moved.
function migrateResume_() {
  var r = migrateExtractToNewDrive_();
  if (r && r.ok && !r.continuing) { try { refreshIndexCache(); } catch (e) {} try { writeSearchIndexFile(); } catch (e2) {} }
  return r;
}

// Part-by-part merge of a saved post: text/title (editedAt), index
// (marksAt) and blog link (publishedAt) each keep whichever side is newer.
function ovTime_(v) { if (!v) return 0; var n = (typeof v === 'number') ? v : Date.parse(v); return isNaN(n) ? 0 : n; }
function mergeOv_(srv, inc) {
  if (!srv) return inc || {};
  if (!inc) return srv;
  var C = ['title','titleHtml','depts','omNo','issueDate','effective','status','summary','summaryHtml','amend','html','text','editedAt'];
  var M = ['marks','marksAt'];
  var B = ['blogPostId','blogUrl','publishedAt','emailedAt'];
  var out = {}, k;
  for (k in srv) out[k] = srv[k];
  for (k in inc) out[k] = inc[k];
  var take = function (keys, from) { keys.forEach(function (x) { if (from[x] === undefined) delete out[x]; else out[x] = from[x]; }); };
  var sc = ovTime_(srv.editedAt), ic = ovTime_(inc.editedAt);
  // An edit made on top of the server's current text wins even when the
  // device clock is behind (baseAt = editedAt of the copy it started from).
  var leanInc = inc._lean && !inc.html && !inc.text;   // a mark left on a copy that does carry a body is ignored
  var bt = ovTime_(inc.baseAt), desc = !leanInc && bt > 0 && bt >= sc && ic > 0;
  if ((sc > ic && !desc) || leanInc) take(C, srv); else take(C, inc);
  // A save that arrives without the body can never blank the text the server already holds.
  if (!(out.html || out.text) && (srv.html || srv.text)) { out.html = srv.html; out.text = srv.text; }
  if (desc && sc >= ic) out.editedAt = new Date(sc + 1).toISOString();
  if (ovTime_(srv.marksAt) > ovTime_(inc.marksAt)) take(M, srv); else take(M, inc);
  var sb = ovTime_(srv.publishedAt) || ovTime_(srv.emailedAt), ib = ovTime_(inc.publishedAt) || ovTime_(inc.emailedAt);
  if (sb > ib) take(B, srv); else take(B, inc);
  var fbs = +srv.fromBlogAt || 0, fbi = +inc.fromBlogAt || 0;
  if (fbs > fbi) take(C, srv);   // text pushed from the blog outranks a device copy that has not seen the push
  if (fbs || fbi) out.fromBlogAt = Math.max(fbs, fbi);
  delete out._lean; delete out.baseAt;
  var ch = [];
  [].concat(srv.chain || [], inc.chain || []).forEach(function (x) { if (ch.indexOf(x) < 0) ch.push(x); });
  if (ch.length) out.chain = ch;
  return out;
}

// ── One file per post ─────────────────────────────────────────────
var EDITED_FOLDER_NAME = 'Edited Posts';
function editedFolder_() {
  var parent = extractFolder_();
  var it = parent.getFoldersByName(EDITED_FOLDER_NAME);
  return it.hasNext() ? it.next() : parent.createFolder(EDITED_FOLDER_NAME);
}
// File name leads with the post's title so the folder reads like a list of
// posts; the file id at the end keeps it unique and findable.
function editedFileName_(id, ov) {
  var t = String((ov && ov.title) || '').trim();
  if (!t) { try { t = DriveApp.getFileById(id).getName(); } catch (e) { t = ''; } }
  t = t.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[\\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 150);
  return (t ? t + ' — ' : '') + id + '.json';
}
function editedFilesFor_(id) {
  var out = [];
  try {
    var it = editedFolder_().searchFiles("title contains '" + String(id).replace(/'/g, '') + "' and trashed = false");
    while (it.hasNext()) out.push(it.next());
  } catch (e) {}
  return out;
}
// The file also keeps the last 20 earlier versions of the text, so an edit
// that is ever lost can be restored from Drive.
function editedPostPut_(id, ov, prev) {
  try {
    if (!ov) return;
    var name = editedFileName_(id, ov);
    var ex = editedFilesFor_(id);
    var history = [];
    if (ex.length) { try { history = (JSON.parse(ex[0].getBlob().getDataAsString() || '{}').history) || []; } catch (eH) { history = []; } }
    if (prev && (prev.html || prev.text) && (prev.html !== ov.html || prev.text !== ov.text)) {
      history.unshift({ editedAt: prev.editedAt || '', savedAt: prev.updatedAt || 0, title: prev.title || '', html: prev.html || '', text: prev.text || '' });
      history = history.slice(0, 20);
    }
    var body = JSON.stringify({ id: id, updatedAt: ov.updatedAt || Date.now(), override: ov, history: history });
    if (ex.length) {
      ex[0].setContent(body);
      if (ex[0].getName() !== name) ex[0].setName(name);
      for (var i = 1; i < ex.length; i++) ex[i].setTrashed(true);
    } else createOwned_(editedFolder_(), name, body, 'application/json');
  } catch (e) {}
}
function editedPostDrop_(id) {
  editedFilesFor_(id).forEach(function (f) { try { f.setTrashed(true); } catch (e) {} });
}
function backfillPosts() {
  var start = Date.now(), budget = 240000;
  var idOf = function (nm) { var m = /([A-Za-z0-9_-]{20,})\.json$/.exec(nm); return m ? m[1] : ''; };
  var have = {}, docs = {};
  var fi = editedFolder_().getFiles();
  while (fi.hasNext()) { var f = fi.next(); have[idOf(f.getName())] = 1; }
  var di = docCacheFolder_().getFiles();
  while (di.hasNext()) { var d = di.next(); docs[idOf(d.getName())] = 1; }
  var ov = getOverrides();
  var items = indexPayload_().items || [];
  var edited = 0, extracted = 0, failed = 0, left = 0;
  Object.keys(ov).forEach(function (id) {
    if (have[id] || !ov[id]) return;
    if (Date.now() - start > budget) { left++; return; }
    editedPostPut_(id, ov[id]); edited++;
  });
  items.forEach(function (it) {
    var id = String(it.id || '');
    if (!id || ov[id] || docs[id]) return;
    if (Date.now() - start > budget) { left++; return; }
    try {
      var r = extractTextRaw_(id);
      if (r && r.text && r.text.trim() && !r.override) { docCachePut_(id, r); extracted++; }
      else failed++;
    } catch (e) { failed++; }
  });
  try {
    ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'backfillPosts') ScriptApp.deleteTrigger(t); });
    if (left > 0) ScriptApp.newTrigger('backfillPosts').timeBased().after(60 * 1000).create();
  } catch (eT) {}
  return { ok: true, folder: extractFolder_().getUrl(), editedWritten: edited, extractedWritten: extracted,
           couldNotExtract: failed, remaining: left, continuing: left > 0,
           note: left > 0 ? 'Still running; it continues by itself every minute.' : 'All posts have a file.' };
}

// ── Nightly maintenance ───────────────────────────────────────────────
// Add a time-driven trigger on this function (Triggers → Add trigger →
// nightlyRefresh → Time-driven → Day timer). It rescans Drive, extracts the
// text of any newly added circular and rewrites search-index.json in Drive,
// so the only manual step left is committing that file to the repository.
function nightlyRefresh() {
  refreshIndexCache();
  var t = buildTextIndex();
  if (t.remaining > 0) scheduleConvertResume_();   // finish in follow-up runs
  var w = writeSearchIndexFile();
  var rg = null;
  try { if (props().getProperty('GEMINI_API_KEY')) rg = ragBuild(); } catch (eR) { rg = { error: String(eR) }; }
  return { textIndex: t, searchIndex: w, chatIndex: rg };
}

// Run once from the editor: installs the daily rebuild and the hourly catch-up
// that converts newly uploaded circulars.
function installTriggers() {
  var want = { nightlyRefresh: 'daily', hourlyConvert: 'hourly', warmIndex: '10 min' };
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (want[t.getHandlerFunction()]) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('nightlyRefresh').timeBased().atHour(2).everyDays(1).create();
  ScriptApp.newTrigger('hourlyConvert').timeBased().everyHours(1).create();
  ScriptApp.newTrigger('warmIndex').timeBased().everyMinutes(10).create();
  return { ok: true, installed: Object.keys(want) };
}
// Keeps the post list fresh in the background, so a phone's "anything new?"
// check is answered from the saved list in about a second.
function warmIndex() {
  try { indexPayload_(false); } catch (e) {}
  // Also keeps DakSi's answering data in the fast cache, so a question never
  // has to wait for Drive after a quiet period.
  try { _askC = {}; askCached_('rag', 1800, function () { return ragLoad_(); }); askCached_('idx', 900, function () { return indexPayload_(); }); askCached_('txt', 900, function () { return getTextCache(); }); askCached_('ov', 300, function () { return getOverrides(); }); } catch (e2) {}
}

// Serialize a Google Doc body to simple HTML, preserving TABLES (which
// getText() flattens into runs of plain lines). Paragraphs, headings and list
// items become <p>/<h3>/<li>; tables become bordered <table>s.
// Inline runs of a Text element → HTML, keeping EMBEDDED HYPERLINKS (and
// bold/italic). PDFs that carry link annotations survive the Drive conversion
// as link-styled runs, so this is what makes those links reach the post.
function escHtml_(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
var LINK_STYLE = 'color:#B30000;text-decoration:underline';
function nearWhiteHex_(hex) {
  var m = /^#([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return false;
  var h = m[1], r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.92;
}

// ── Native .docx extraction ─────────────────────────────────────────────
// A modern .docx is a zip of its own OOXML parts. Utilities.unzip opens a
// real zip directly, so the file's own markup and media are read as-is —
// bypassing Drive's Word-to-Google-Doc conversion, which is where fidelity
// (fonts, some images, highlight colours) was getting lost.
function isModernDocx_(mime, name) {
  return mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
         /\.docx$/i.test(String(name || ''));
}
function xmlUnescape_(s) {
  return String(s || '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, function (m, d) { return String.fromCharCode(parseInt(d, 10)); })
    .replace(/&amp;/g, '&');
}
var HIGHLIGHT_HEX_ = { yellow: '#FFFF00', green: '#00FF00', cyan: '#00FFFF', magenta: '#FF00FF',
  blue: '#0000FF', red: '#FF0000', darkblue: '#00008B', darkcyan: '#008B8B', darkgreen: '#006400',
  darkmagenta: '#8B008B', darkred: '#8B0000', darkyellow: '#808000', darkgray: '#A9A9A9',
  lightgray: '#D3D3D3', black: '#000000', white: '#FFFFFF' };

function imgTagFromBytes_(bytes, contentType, budget) {
  try {
    if (!bytes || !bytes.length) return '';
    if (budget) budget.found = (budget.found || 0) + 1;
    if (bytes.length > 5000000) { if (budget) budget.skipped = (budget.skipped || 0) + 1; return ''; }
    if (budget) {
      if (budget.left <= 0) { budget.skipped = (budget.skipped || 0) + 1; return ''; }
      budget.left -= bytes.length;
    }
    var b64 = Utilities.base64Encode(bytes);
    if (budget) budget.embedded = (budget.embedded || 0) + 1;
    return '<img src="data:' + (contentType || 'image/png') + ';base64,' + b64 +
           '" style="max-width:100%;height:auto;display:block;margin:10px auto" />';
  } catch (e) { return ''; }
}

function docxRun_(r, rels, media, budget) {
  var rPr = (r.match(/<w:rPr\b[\s\S]*?<\/w:rPr>/) || [''])[0];
  var bold = /<w:b\s*\/>|<w:b>/.test(rPr) && !/<w:b\s+w:val="(0|false)"/.test(rPr);
  var ital = /<w:i\s*\/>|<w:i>/.test(rPr) && !/<w:i\s+w:val="(0|false)"/.test(rPr);
  var uM = rPr.match(/<w:u\s+w:val="([a-zA-Z]+)"/);
  var und = !!uM && uM[1] !== 'none';
  var strike = (/<w:strike\s*\/>|<w:strike>/.test(rPr)) && !/<w:strike\s+w:val="(0|false)"/.test(rPr);
  var colorM = rPr.match(/<w:color\s+w:val="([0-9A-Fa-f]{6})"/);
  var color = (colorM && colorM[1].toLowerCase() !== 'auto') ? ('#' + colorM[1]) : null;
  var hlM = rPr.match(/<w:highlight\s+w:val="([a-zA-Z]+)"/);
  var shdM = rPr.match(/<w:shd\b[^>]*w:fill="([0-9A-Fa-f]{6})"/);
  var hl = hlM ? HIGHLIGHT_HEX_[hlM[1].toLowerCase()] : (shdM ? ('#' + shdM[1]) : null);

  var out = '', partRe = /<w:t[^>]*>([\s\S]*?)<\/w:t>|<w:tab\s*\/>|<w:br\s*\/>|<w:drawing\b[\s\S]*?<\/w:drawing>/g, m;
  while ((m = partRe.exec(r)) !== null) {
    var whole = m[0];
    if (whole.slice(0, 4) === '<w:t') out += escHtml_(xmlUnescape_(m[1]));
    else if (whole.slice(0, 6) === '<w:tab') out += '&emsp;';
    else if (whole.slice(0, 5) === '<w:br') out += '<br>';
    else if (whole.slice(0, 10) === '<w:drawing') {
      var embedM = whole.match(/r:embed="([^"]+)"/);
      var target = embedM && rels[embedM[1]];
      var mediaEntry = target && media[target];
      if (mediaEntry) out += imgTagFromBytes_(mediaEntry.bytes, mediaEntry.contentType, budget);
    }
  }
  if (!out) return '';
  if (color && !nearWhiteHex_(color)) out = '<span style="color:' + color + '">' + out + '</span>';
  if (hl && !nearWhiteHex_(hl)) out = '<span style="background:' + hl + '">' + out + '</span>';
  if (bold) out = '<strong>' + out + '</strong>';
  if (ital) out = '<em>' + out + '</em>';
  // Same call as the Drive-conversion path: genuine strikethrough is
  // essentially never intentional in these circulars and easy to
  // misdetect, so it renders as underline the same way real underline does.
  if (strike || und) out = '<u>' + out + '</u>';
  return out;
}

function docxParagraph_(p, rels, media, budget) {
  var pPr = (p.match(/<w:pPr\b[\s\S]*?<\/w:pPr>/) || [''])[0];
  var jcM = pPr.match(/<w:jc\s+w:val="([a-zA-Z]+)"/);
  var align = jcM ? (jcM[1] === 'both' ? 'justify' : (/^(left|right|center)$/.test(jcM[1]) ? jcM[1] : 'left')) : 'left';
  var isHeading = /<w:pStyle\s+w:val="(Heading|Title)/i.test(pPr);
  var runs = p.match(/<w:r\b[\s\S]*?<\/w:r>/g) || [];
  var inner = runs.map(function (r) { return docxRun_(r, rels, media, budget); }).join('');
  if (!inner.trim() && inner.indexOf('<img') < 0) return '';
  var tag = isHeading ? 'h3' : 'p';
  var plain = inner.replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ').trim();
  // Same short-line threshold as the Google Doc path and the blog theme:
  // order numbers, address blocks and department stacks are header-like, not
  // running prose, so the loose prose spacing read as one blank line each.
  var loose = plain.length >= 60;
  var css = 'margin:0 0 ' + (loose ? '14px' : '2px') + ';line-height:' + (loose ? '1.85' : '1.4');
  return '<' + tag + ' style="' + css + ';text-align:' + align + '">' + inner + '</' + tag + '>';
}

function docxTable_(tbl, rels, media, budget) {
  var HEAD = 'border:1px solid #d9d2c8;padding:7px 9px;vertical-align:top;line-height:1.5;background:#B30000;color:#fff;-webkit-text-fill-color:#fff;font-weight:700;text-align:left;';
  var CELL = 'border:1px solid #d9d2c8;padding:7px 9px;vertical-align:top;line-height:1.5;';
  // A letterhead block laid out as a one-column table (each line its own row,
  // sometimes with blank spacer rows) doesn't want a data table's full cell
  // padding on every row — that's what was reading as huge vertical gaps.
  var CELL_TIGHT = 'border:1px solid #d9d2c8;padding:1px 9px;vertical-align:top;line-height:1.4;';
  var rows = tbl.match(/<w:tr\b[\s\S]*?<\/w:tr>/g) || [];
  // A wide table (many columns) squashed to width:100% on a narrow blog
  // column is unreadable — width:max-content inside a scrolling wrapper lets
  // it keep its natural column widths and scroll horizontally instead.
  var h = ['<div style="overflow-x:auto;max-width:100%;-webkit-overflow-scrolling:touch;"><table style="border-collapse:collapse;width:max-content;min-width:100%;margin:0 0 12px;"><tbody>'];
  rows.forEach(function (row, ri) {
    var cells = row.match(/<w:tc\b[\s\S]*?<\/w:tc>/g) || [];
    h.push('<tr>');
    cells.forEach(function (cell) {
      var gsM = cell.match(/<w:gridSpan\s+w:val="(\d+)"/);
      var span = gsM ? (' colspan="' + gsM[1] + '"') : '';
      var paras = cell.match(/<w:p\b[\s\S]*?<\/w:p>/g) || [];
      // Each cell line keeps its own alignment (a centred letterhead row
      // stays centred) instead of being flattened into <br>-joined text.
      var txt = paras.map(function (p) {
        var full = docxParagraph_(p, rels, media, budget);
        var am = full.match(/text-align:(center|right|justify)/);
        var inner = full.replace(/^<(p|h3)[^>]*>|<\/(p|h3)>$/g, '');
        return am && inner ? '<div style="margin:0;text-align:' + am[1] + '">' + inner + '</div>' : inner;
      }).join('<br>').replace(/<br>(?=<div)|(<\/div>)<br>/g, '$1');
      var plain = txt.replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ').trim();
      var tight = ri > 0 && cells.length <= 2 && plain.length < 60;
      var cellCss = ri === 0 ? HEAD : (tight ? CELL_TIGHT : CELL);
      h.push(ri === 0
        ? ('<th' + span + ' style="' + cellCss + '">' + (txt || '&nbsp;') + '</th>')
        : ('<td' + span + ' style="' + cellCss + '">' + (txt || '&nbsp;') + '</td>'));
    });
    h.push('</tr>');
  });
  h.push('</tbody></table></div>');
  return h.join('');
}

function extractDocx_(blob) {
  var files = Utilities.unzip(blob);
  var byName = {};
  files.forEach(function (f) { byName[f.getName()] = f; });
  var docXmlFile = byName['word/document.xml'];
  if (!docXmlFile) return null;
  var xml = docXmlFile.getBlob().getDataAsString('UTF-8');

  var rels = {};
  var relsFile = byName['word/_rels/document.xml.rels'];
  if (relsFile) {
    var relsXml = relsFile.getBlob().getDataAsString('UTF-8');
    var relRe = /<Relationship\s+Id="([^"]+)"[^>]*Target="([^"]+)"/g, rm;
    while ((rm = relRe.exec(relsXml)) !== null) {
      var tgt = rm[2].replace(/^\.?\//, '');
      rels[rm[1]] = tgt.indexOf('word/') === 0 ? tgt : ('word/' + tgt);
    }
  }
  var media = {};
  Object.keys(byName).forEach(function (name) {
    if (name.indexOf('word/media/') !== 0) return;
    var ext = (name.match(/\.([a-z0-9]+)$/i) || [0, 'png'])[1].toLowerCase();
    var ct = ext === 'png' ? 'image/png' : ext === 'gif' ? 'image/gif' : ext === 'bmp' ? 'image/bmp' : 'image/jpeg';
    try { media[name] = { bytes: byName[name].getBlob().getBytes(), contentType: ct }; } catch (e) {}
  });

  var budget = { left: 8000000, found: 0, embedded: 0, skipped: 0 };
  var bodyM = xml.match(/<w:body>([\s\S]*)<\/w:body>/);
  var body = bodyM ? bodyM[1] : xml;
  var blocks = body.match(/<w:tbl\b[\s\S]*?<\/w:tbl>|<w:p\b[\s\S]*?<\/w:p>/g) || [];
  var htmlParts = [], textParts = [];
  blocks.forEach(function (b) {
    if (b.indexOf('<w:tbl') === 0) {
      htmlParts.push(docxTable_(b, rels, media, budget));
      textParts.push((b.match(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g) || [])
        .map(function (x) { return xmlUnescape_(x.replace(/<[^>]+>/g, '')); }).join(' '));
    } else {
      var hh = docxParagraph_(b, rels, media, budget);
      if (hh) htmlParts.push(hh);
      var t = (b.match(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g) || [])
        .map(function (x) { return xmlUnescape_(x.replace(/<[^>]+>/g, '')); }).join('');
      if (t.trim()) textParts.push(t);
    }
  });
  return { html: htmlParts.join(''), text: textParts.join('\n'), imgStats: budget };
}

// Turn bare addresses in already-escaped HTML into anchors. Scanned circulars
// usually print the URL as plain text with no annotation behind it.
function linkify_(html) {
  return String(html || '').replace(
    /(^|[\s(>])((?:https?:\/\/|www\.)[^\s<>")]+[^\s<>").,;:!?])/gi,
    function (m, pre, u) {
      var href = (u.indexOf('www.') === 0) ? ('https://' + u) : u;
      return pre + '<a href="' + href + '" target="_blank" rel="noopener" style="' +
             LINK_STYLE + '">' + u + '</a>';
    });
}

// A scanned PDF converts to a Doc whose runs carry per-WORD font, size and
// colour guesses. Reproducing them verbatim gives ransom-note text, so the
// document's dominant family and size are established once, here, and only
// genuine departures from them are marked on the runs.
function docBase_(doc) {
  var fams = {}, sizes = {}, best = { size: 0, family: '' };
  try {
    var body = doc.getBody(), n = Math.min(body.getNumChildren(), 60);
    for (var i = 0; i < n; i++) {
      var el = body.getChild(i);
      if (el.getType() !== DocumentApp.ElementType.PARAGRAPH) continue;
      var p = el.asParagraph(), txt = p.getText();
      if (!txt || !txt.trim()) continue;
      var t = p.editAsText(), idx = [];
      try { idx = t.getTextAttributeIndices() || [0]; } catch (e) { idx = [0]; }
      if (!idx.length) idx = [0];
      for (var k = 0; k < idx.length; k++) {
        var a = idx[k], b = (k + 1 < idx.length) ? idx[k + 1] : txt.length;
        var len = b - a; if (len <= 0) continue;
        try {
          var f = t.getFontFamily(a); if (f) fams[f] = (fams[f] || 0) + len;
          var z = t.getFontSize(a); if (z) sizes[z] = (sizes[z] || 0) + len;
        } catch (e2) {}
      }
    }
  } catch (e3) {}
  var pick = function (o) {
    var top = null, max = -1;
    Object.keys(o).forEach(function (k) { if (o[k] > max) { max = o[k]; top = k; } });
    return top;
  };
  var fam = pick(fams), size = parseFloat(pick(sizes) || '0');
  best.family = fam ? String(fam).replace(/[^\w \-]/g, '') : '';
  best.size = size || 0;
  return best;
}

// One run's typography, expressed only where it departs from the document's
// own baseline. Per-run family and colour are deliberately dropped: on a
// scanned circular they are conversion noise, not the author's intent.
function runCss_(t, at, base) {
  // Nothing. OCR assigns a size to every WORD, so honouring run sizes prints
  // a ransom note. Size is decided once per paragraph, in paraSize_.
  return '';
}

// The size a paragraph is actually set in, length-weighted — used only to keep
// a genuine heading larger than the body. Long paragraphs never qualify.
function paraSize_(p, base, len) {
  if (!base || !base.size || len > 90) return 0;
  var t, idx, txt;
  try { t = p.editAsText(); txt = p.getText() || ''; idx = t.getTextAttributeIndices() || [0]; } catch (e) { return 0; }
  if (!idx || !idx.length) idx = [0];
  var tally = {};
  for (var i = 0; i < idx.length; i++) {
    var a = idx[i], b = (i + 1 < idx.length) ? idx[i + 1] : txt.length;
    if (b <= a) continue;
    var z = 0; try { z = t.getFontSize(a) || 0; } catch (e2) {}
    if (z) tally[z] = (tally[z] || 0) + (b - a);
  }
  var top = 0, max = -1;
  Object.keys(tally).forEach(function (k) { if (tally[k] > max) { max = tally[k]; top = parseFloat(k); } });
  return (top && top / base.size >= 1.3) ? Math.round(top * 10) / 10 : 0;
}

// How bold/italic are distributed across a paragraph. A whole-paragraph run of
// bold is real emphasis; a scattering of bold words in ordinary prose is the
// converter guessing, and is discarded.
function runFlags_(t, s, idx) {
  var bold = 0, ital = 0, total = 0;
  for (var i = 0; i < idx.length; i++) {
    var a = idx[i], b = (i + 1 < idx.length) ? idx[i + 1] : s.length;
    var len = b - a; if (len <= 0) continue;
    if (!s.substring(a, b).trim()) continue;
    total += len;
    try { if (t.isBold(a)) bold += len; } catch (e) {}
    try { if (t.isItalic(a)) ital += len; } catch (e2) {}
  }
  if (!total) return { bold: 'none', ital: 'none' };
  var bf = bold / total, itf = ital / total;
  // Bold and italic are kept wherever the document has them; only a paragraph
  // that is entirely bold is wrapped once rather than run by run.
  return {
    bold: bf >= 0.95 ? 'all' : 'runs',
    ital: itf >= 0.95 ? 'all' : 'runs',
  };
}

// Bold as the conversion records it is kept as-is: any run the document marks
// bold is published bold.

function inlineHtml_(t, state, base) {
  if (!t) return '';
  var s = '';
  try { s = t.getText() || ''; } catch (e) { return ''; }
  if (!s) return '';
  var idx = [];
  try { idx = t.getTextAttributeIndices() || []; } catch (e) {}
  if (!idx.length) {
    var only = linkify_(escHtml_(s).replace(/\n/g, '<br>'));
    var c0 = runCss_(t, 0, base);
    if (c0) only = '<span style="' + c0 + '">' + only + '</span>';
    try { if (t.isItalic(0)) only = '<em>' + only + '</em>'; } catch (eI0) {}
    try { if (t.isBold(0)) only = '<strong>' + only + '</strong>'; } catch (eB0) {}
    return only;
  }
  var flags = runFlags_(t, s, idx);
  var out = [];
  for (var i = 0; i < idx.length; i++) {
    var start = idx[i], end = (i + 1 < idx.length) ? idx[i + 1] : s.length;
    if (end <= start) continue;
    var piece = escHtml_(s.substring(start, end)).replace(/\n/g, '<br>');
    var url = null, bold = false, ital = false, und = false, strike = false, bg = null;
    try {
      url = t.getLinkUrl(start); bold = t.isBold(start); ital = t.isItalic(start);
      und = t.isUnderline(start); strike = t.isStrikethrough(start);
      bg = t.getBackgroundColor(start);
    } catch (e) {}
    var rc = runCss_(t, start, base);
    if (rc) piece = '<span style="' + rc + '">' + piece + '</span>';
    // A highlighted phrase (a genuine text-background colour, not the almost-
    // white a scan sometimes carries) is real emphasis in the source and is
    // kept — this is what makes something like a blue-highlighted "Various
    // Operations Allowed:" heading survive the conversion at all.
    if (bg && !nearWhiteHex_(bg)) piece = '<span style="background:' + bg + '">' + piece + '</span>';
    var isB = bold;
    if (!isB) {
      // A PDF conversion often expresses bold as a font NAME ("Arial-BoldMT",
      // "TimesNewRoman,Bold", "...-Black") rather than the bold attribute, so
      // the family is inspected too.
      try {
        var fam = t.getFontFamily(start) || '';
        if (/bold|black|heavy|semib|demi/i.test(fam)) isB = true;
      } catch (eF) {}
    }
    if (isB && flags.bold !== 'none') piece = '<strong>' + piece + '</strong>';
    if (ital && flags.ital === 'runs') piece = '<em>' + piece + '</em>';
    // Drive's PDF-to-Doc conversion misreads genuinely underlined text (form
    // labels, emphasised phrases — common in these circulars) as
    // strikethrough often enough that real strikethrough (essentially never
    // used in an official circular) isn't worth keeping: both render as
    // underline instead of a struck-through line through half the document.
    if ((strike || und) && !url) piece = '<u>' + piece + '</u>';
    if (url) {
      piece = '<a href="' + escHtml_(url) + '" target="_blank" rel="noopener" style="' +
              LINK_STYLE + '">' + piece + '</a>';
      if (state) state.hasLink = true;
    } else {
      var lk = linkify_(piece);
      if (lk !== piece && state) state.hasLink = true;
      piece = lk;
    }
    out.push(piece);
  }
  var joined = out.join('');
  // Emphasis that covers the whole paragraph is applied once, around it.
  if (flags.ital === 'all') joined = '<em>' + joined + '</em>';
  if (flags.bold === 'all') joined = '<strong>' + joined + '</strong>';
  return joined;
}

// A paragraph's children are TEXT runs and, for a converted Word/PDF file,
// INLINE_IMAGE elements interleaved with them (a letterhead, a signature, a
// seal). editAsText() alone drops those images entirely.
function paragraphInlineHtml_(p, st, base, budget) {
  var parts = [];
  try {
    var n = p.getNumChildren();
    for (var i = 0; i < n; i++) {
      var c = p.getChild(i), ct = c.getType();
      if (ct === DocumentApp.ElementType.TEXT) parts.push(inlineHtml_(c.asText(), st, base));
      else if (ct === DocumentApp.ElementType.INLINE_IMAGE) parts.push(inlineImageHtml_(c.asInlineImage(), budget));
    }
    // A floating/anchored image (common from a PDF conversion) is never a
    // child of the paragraph — it only shows up in the paragraph's own
    // positioned-image ids, which the loop above can't see at all.
    try {
      var ids = p.getPositionedImageIds() || [];
      for (var pi = 0; pi < ids.length; pi++) {
        var pimg = p.getPositionedImage(ids[pi]);
        if (pimg) parts.push(inlineImageHtml_(pimg, budget));
      }
    } catch (ePos) {}
  } catch (e) {
    try { parts = [inlineHtml_(p.editAsText(), st, base)]; } catch (e2) { parts = []; }
  }
  return parts.join('');
}
// Embedded as a data URI so the image travels inside the post HTML itself —
// no separate upload/hosting step, and it survives a Blogger post edit.
// budget caps the TOTAL bytes embedded per document: an image-heavy PDF
// (many full-page scans) turning into tens of MB of base64 was slow enough
// to blow the whole request past Apps Script's execution time limit, which
// then answers with an HTML error page instead of JSON.
function inlineImageHtml_(img, budget) {
  try {
    var blob = img.getBlob();
    var bytes = blob.getBytes();
    if (budget) budget.found = (budget.found || 0) + 1;
    if (bytes.length > 5000000) { if (budget) budget.skipped = (budget.skipped || 0) + 1; return ''; }
    if (budget) {
      if (budget.left <= 0) { budget.skipped = (budget.skipped || 0) + 1; return ''; }
      budget.left -= bytes.length;
    }
    var b64 = Utilities.base64Encode(bytes);
    var w = 0, h = 0;
    try { w = img.getWidth(); h = img.getHeight(); } catch (eD) {}
    var dims = (w && h) ? ' width="' + Math.round(w) + '" height="' + Math.round(h) + '"' : '';
    if (budget) budget.embedded = (budget.embedded || 0) + 1;
    return '<img src="data:' + blob.getContentType() + ';base64,' + b64 + '"' + dims +
           ' style="max-width:100%;height:auto;display:block;margin:10px auto" />';
  } catch (e) { return ''; }
}

function docToHtml_(doc, extBudget) {
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  var CELL = 'border:1px solid #d9d2c8;padding:7px 9px;vertical-align:top;line-height:1.5;';
  var HEAD = CELL + 'background:#B30000;color:#fff;-webkit-text-fill-color:#fff;font-weight:700;text-align:left;';
  // One converted table \u2192 HTML. Nested tables (a table inside a cell) are
  // rendered by recursion, and a failure on one table no longer discards the
  // whole document's markup.
  function tableHtml_(tbl, st, base, budget) {
    var rows = tbl.getNumRows(), h = [];
    h.push('<div style="overflow-x:auto;max-width:100%;-webkit-overflow-scrolling:touch;"><table style="border-collapse:collapse;width:max-content;min-width:100%;margin:0 0 12px;"><tbody>');
    for (var r = 0; r < rows; r++) {
      var row = tbl.getRow(r), cells = row.getNumCells();
      h.push('<tr>');
      for (var c = 0; c < cells; c++) {
        var cell = row.getCell(c), txt = '';
        try {
          var parts = [];
          for (var cp = 0; cp < cell.getNumChildren(); cp++) {
            var ch = cell.getChild(cp), ct = ch.getType();
            if (ct === DocumentApp.ElementType.PARAGRAPH) {
              var cpH = paragraphInlineHtml_(ch.asParagraph(), st, base, budget), cpA = '';
              try {
                var ca = ch.asParagraph().getAlignment(), CH = DocumentApp.HorizontalAlignment;
                cpA = ca === CH.CENTER ? 'center' : ca === CH.RIGHT ? 'right' : ca === CH.JUSTIFY ? 'justify' : '';
              } catch (eA) {}
              parts.push(cpA && cpH ? '<div style="margin:0;text-align:' + cpA + '">' + cpH + '</div>' : cpH);
            }
            else if (ct === DocumentApp.ElementType.LIST_ITEM) parts.push(paragraphInlineHtml_(ch.asListItem(), st, base, budget));
            else if (ct === DocumentApp.ElementType.TABLE) parts.push(tableHtml_(ch.asTable(), st, base, budget));
          }
          txt = parts.filter(function (x) { return x; }).join('<br>').replace(/<br>(?=<div)|(<\/div>)<br>/g, '$1');
        } catch (e2) { txt = escHtml_(cell.getText()).replace(/\n/g, '<br>'); }
        h.push(r === 0 ? '<th style="' + HEAD + '">' + txt + '</th>'
                       : '<td style="' + CELL + '">' + (txt || '&nbsp;') + '</td>');
      }
      h.push('</tr>');
    }
    h.push('</tbody></table></div>');
    return h.join('');
  }
  var out = [], inList = false, listTag = 'ul', listLvl = -1, hasTable = false, st = { hasLink: false };
  var base = docBase_(doc);
  var imgBudget = extBudget || { left: 7000000 };   // ~7MB of embedded image bytes per document, total
  // A repeating letterhead/logo is often placed in the page header or footer
  // rather than the body — neither of which the body loop below ever visits.
  var headFoot = [];
  try {
    [doc.getHeader(), doc.getFooter()].forEach(function (sec) {
      if (!sec) return;
      for (var hi = 0; hi < sec.getNumChildren(); hi++) {
        var hEl = sec.getChild(hi);
        if (hEl.getType() === DocumentApp.ElementType.PARAGRAPH) {
          var hHtml = paragraphInlineHtml_(hEl.asParagraph(), st, base, imgBudget);
          if (hHtml && hHtml.indexOf('<img') >= 0) headFoot.push(hHtml);
        }
      }
    });
  } catch (eHF) {}
  try {
    var body = doc.getBody(), n = body.getNumChildren();
    for (var i = 0; i < n; i++) {
      var el = body.getChild(i), type = el.getType();
      try {
      if (type === DocumentApp.ElementType.TABLE) {
        if (inList) { out.push('</' + listTag + '>'); inList = false; }
        hasTable = true;
        out.push(tableHtml_(el.asTable(), st, base, imgBudget));
        continue;
      }
      // A list item keeps the glyph the document used (numbers, letters,
      // roman numerals, hollow or square bullets) and its nesting depth.
      if (type === DocumentApp.ElementType.LIST_ITEM) {
        var li = el.asListItem();
        var lvl = 0, glyph = null, ord = false, lst = 'disc';
        try { lvl = li.getNestingLevel() || 0; glyph = li.getGlyphType(); } catch (eL) {}
        try {
          var G = DocumentApp.GlyphType;
          if (glyph === G.NUMBER) { ord = true; lst = 'decimal'; }
          else if (glyph === G.LATIN_LOWER) { ord = true; lst = 'lower-alpha'; }
          else if (glyph === G.LATIN_UPPER) { ord = true; lst = 'upper-alpha'; }
          else if (glyph === G.ROMAN_LOWER) { ord = true; lst = 'lower-roman'; }
          else if (glyph === G.ROMAN_UPPER) { ord = true; lst = 'upper-roman'; }
          else if (glyph === G.HOLLOW_BULLET) lst = 'circle';
          else if (glyph === G.SQUARE_BULLET) lst = 'square';
        } catch (eG) {}
        var want = ord ? 'ol' : 'ul';
        if (inList && (listTag !== want || listLvl !== lvl)) { out.push('</' + listTag + '>'); inList = false; }
        if (!inList) {
          out.push('<' + want + ' style="margin:0 0 8px;padding-left:' + (22 + lvl * 18) +
                   'px;list-style-type:' + lst + ';">');
          inList = true; listTag = want; listLvl = lvl;
        }
        // Step-by-step guides put each screenshot inside the numbered step, so
        // list items are read the same way as paragraphs, images included.
        out.push('<li style="margin:0 0 9px;line-height:1.8;">' + paragraphInlineHtml_(li, st, base, imgBudget) + '</li>');
        continue;
      }
      if (inList) { out.push('</' + listTag + '>'); inList = false; }
      if (type === DocumentApp.ElementType.PARAGRAPH) {
        var p = el.asParagraph(), t = p.getText();
        // A paragraph holding only an embedded image (a logo, stamp, diagram)
        // has no text at all, so the empty-paragraph skip below used to drop
        // it — and with it, the only content some image-heavy PDFs convert to.
        var hasImg = false;
        try {
          for (var ci = 0; ci < p.getNumChildren(); ci++) {
            if (p.getChild(ci).getType() === DocumentApp.ElementType.INLINE_IMAGE) { hasImg = true; break; }
          }
          if (!hasImg && (p.getPositionedImageIds() || []).length) hasImg = true;
        } catch (eIm) {}
        if ((!t || !t.trim()) && !hasImg) continue;
        var head = p.getHeading();
        var tag = (head === DocumentApp.ParagraphHeading.HEADING1 ||
                   head === DocumentApp.ParagraphHeading.HEADING2 ||
                   head === DocumentApp.ParagraphHeading.TITLE) ? 'h3'
                : (head === DocumentApp.ParagraphHeading.HEADING3 ||
                   head === DocumentApp.ParagraphHeading.HEADING4) ? 'h4' : 'p';
        out.push('<' + tag + ' style="' + paraCss_(p, base) + '">' + paragraphInlineHtml_(p, st, base, imgBudget) + '</' + tag + '>');
      }
      } catch (eChild) {}   // one bad table or paragraph must not lose the rest
    }
    if (inList) out.push('</' + listTag + '>');
  } catch (e) { return ''; }
  if (!out.length && !headFoot.length) return '';
  // The document's own dominant family and size are set once, on the wrapper,
  // so the body reads as one typeface instead of a word-by-word patchwork.
  var wrap = [];
  if (base.family) wrap.push('font-family:' + base.family + ',serif');
  if (base.size) wrap.push('font-size:' + base.size + 'pt');
  var bodyOut = headFoot.concat(out).join('');
  return wrap.length ? '<div style="' + wrap.join(';') + ';">' + bodyOut + '</div>' : bodyOut;
}

// Paragraph-level styling read from the converted document: alignment, left
// indent, first-line indent, line spacing and space above/below.
function paraCss_(p, base) {
  // Reader-friendly spacing: extracted circulars were converting at a
  // condensed line height, which made a phrase hard to select on a phone.
  var txt = ''; try { txt = p.getText() || ''; } catch (eT) {}
  var len = txt.replace(/\s+/g, ' ').trim().length;
  // Short lines (order no., address block, department stack) are header-like,
  // not running prose — the loose prose spacing made them read as one blank
  // line per line. Same threshold as the blog theme's own spacing pass.
  var css = len < 60 ? 'margin:0 0 2px;' : 'margin:0 0 14px;';
  var lh = len < 60 ? 1.4 : 1.85;
  try {
    var a = p.getAlignment(), H = DocumentApp.HorizontalAlignment;
    // A scan that sat to the right of the page converts as right-aligned, and
    // a wide OCR block often converts as centred. Only a short line — a date,
    // a place, a heading — is trusted to be deliberately aligned.
    if (a === H.CENTER && len <= 90) css += 'text-align:center;';
    else if (a === H.RIGHT && len <= 90) css += 'text-align:right;';
    else if (a === H.JUSTIFY) css += 'text-align:justify;';
  } catch (e) {}
  var fs = paraSize_(p, base, len);
  if (fs) css += 'font-size:' + fs + 'pt;';
  try {
    var ind = p.getIndentStart() || 0;
    if (ind > 4) css += 'margin-left:' + Math.round(ind) + 'pt;';
    var fl = p.getIndentFirstLine();
    if (fl != null && Math.abs(fl - ind) > 4) css += 'text-indent:' + Math.round(fl - ind) + 'pt;';
  } catch (e) {}
  try {
    var sp = p.getSpacingBefore() || 0, sa = p.getSpacingAfter() || 0;
    // These come straight from the source doc's own paragraph spacing, which
    // can be large even on short header/address lines — skip them there so
    // the short-line override above isn't silently overruled below.
    if (len >= 60) {
      if (sp > 1) css += 'margin-top:' + Math.round(sp + 4) + 'pt;';
      if (sa > 1) css += 'margin-bottom:' + Math.round(sa + 6) + 'pt;';
    }
  } catch (e) {}
  try { var ls = p.getLineSpacing(); if (ls && ls >= 1.5 && ls < 4) lh = ls; } catch (e) {}
  return css + 'line-height:' + lh + ';';
}

function raw(str) {
  return ContentService.createTextOutput(str)
    .setMimeType(ContentService.MimeType.JSON);
}

// The colour theme shared by the app and the blog (set by the admin).
// Blog post id -> OM No., so the blog's cards can show it (cached for 5 minutes).
function omMap_() {
  var cache = CacheService.getScriptCache(), hit = cache.get('om_map');
  if (hit) { try { return JSON.parse(hit); } catch (e) {} }
  var out = {}, all = null;
  try { all = getOverridesStrict_(); } catch (e) {}
  if (all) Object.keys(all).forEach(function (k) {
    var o = all[k]; if (o && o.blogPostId && o.omNo) out[String(o.blogPostId)] = String(o.omNo).slice(0, 60);
  });
  try { var s = JSON.stringify(out); if (s.length < 90000) cache.put('om_map', s, 300); } catch (e) {}
  return out;
}
function getCard_() {
  var c = PropertiesService.getScriptProperties().getProperty('APP_CARD') || 'classic';
  return /^(classic|date|spot|plain)$/.test(c) ? c : 'classic';
}
// Blog theme: '' = same as the app. Lock = admin override: visitors cannot pick their own app theme.
function getBlogTheme_() {
  var t = PropertiesService.getScriptProperties().getProperty('BLOG_THEME') || '';
  return /^(default|navy|jewel|peacock|sunrise|festival|heritage|twilight|lagoon|spice)$/.test(t) ? t : getTheme_();
}
function getThemeLock_() { return PropertiesService.getScriptProperties().getProperty('APP_THEME_LOCK') === '1'; }
function getTheme_() {
  var t = PropertiesService.getScriptProperties().getProperty('APP_THEME') || 'default';
  return /^(default|navy|jewel|peacock|sunrise|festival|heritage|twilight|lagoon|spice)$/.test(t) ? t : 'default';
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// Fast: just the category folders, no file scanning. Use ?debug=folders
function listFoldersFast() {
  var root = rootFolder();
  var out = [];
  var it = root.getFolders();
  while (it.hasNext()) out.push(it.next().getName());
  return { account: emailOrDefault(), rootFolders: out.sort() };
}

// The extraction workspace and its document cache are not part of the
// repository — they hold scratch copies of circulars already indexed.
function notExtractFolder_(f) {
  var n = String((f && f.name) || '').trim().toLowerCase();
  return n !== String(EXTRACT_FOLDER_NAME).toLowerCase() && n !== String(DOC_CACHE_FOLDER).toLowerCase();
}

function buildIndex() {
  var start = Date.now();
  var rootId = rootFolderId();

  var items = [], seen = {}, duplicates = 0, partial = false;
  var hidden = {};
  getHidden().forEach(function (id) { hidden[id] = 1; });

  // Breadth-first over folders. One Drive API page request per folder returns
  // up to 1000 files with all metadata inline — the old DriveApp walk made
  // several round-trips per file, which is what made the first load slow.
  var queue = listFolders(rootId).filter(notExtractFolder_);
  while (queue.length) {
    if (Date.now() - start > TIME_BUDGET_MS || items.length >= MAX_FILES) { partial = true; break; }
    var folder = queue.shift();
    var files = listFiles(folder.id);
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      if (hidden[f.id]) continue;
      var key = f.size + ':' + normalize(f.name);
      if (seen[key]) { duplicates++; continue; }
      seen[key] = true;
      items.push({
        category: folder.name,
        name: f.name,
        id: f.id,
        url: f.url,
        mimeType: f.mimeType,
        sizeKB: Math.round(f.size / 1024),
        date: f.date,
        orderNo: extractOrderNo(f.name)
      });
    }
    listFolders(folder.id).filter(notExtractFolder_).forEach(function (sub) { queue.push(sub); });
  }

  items.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });

  var counts = {};
  items.forEach(function (it) { counts[it.category] = (counts[it.category] || 0) + 1; });
  // Categories carry counts only — the app reads name/files and gets the rows
  // from items, so nesting the same records twice just doubled the download.
  var categories = Object.keys(counts).sort().map(function (name) {
    return { name: name, files: counts[name] };
  });

  return {
    account: emailOrDefault(),
    syncedAt: new Date().toISOString(),
    partial: partial,
    totalFiles: items.length,
    duplicatesSkipped: duplicates,
    categories: categories,
    items: items
  };
}

// ── Drive listing (advanced service, with a DriveApp fallback) ─────────
var FOLDER_MIME = 'application/vnd.google-apps.folder';
var _driveApi = null; // null = untested, 2 / 3 = version, false = unavailable

function driveApiVersion() {
  if (_driveApi !== null) return _driveApi;
  _driveApi = false;
  try {
    Drive.Files.list({ q: 'trashed=false', maxResults: 1, fields: 'items(id)' });
    _driveApi = 2;
  } catch (e) {
    try { Drive.Files.list({ q: 'trashed=false', pageSize: 1, fields: 'files(id)' }); _driveApi = 3; } catch (e2) {}
  }
  return _driveApi;
}

function driveQuery(q, v) {
  var out = [], token = null;
  do {
    var r = (v === 2)
      ? Drive.Files.list({ q: q, maxResults: 1000, pageToken: token,
          fields: 'nextPageToken,items(id,title,mimeType,fileSize,createdDate,alternateLink)' })
      : Drive.Files.list({ q: q, pageSize: 1000, pageToken: token,
          fields: 'nextPageToken,files(id,name,mimeType,size,createdTime,webViewLink)' });
    var rows = (v === 2 ? r.items : r.files) || [];
    for (var i = 0; i < rows.length; i++) {
      var f = rows[i];
      out.push({
        id: f.id,
        name: (v === 2 ? f.title : f.name) || '',
        mimeType: f.mimeType || '',
        size: parseInt((v === 2 ? f.fileSize : f.size) || 0, 10) || 0,
        date: (v === 2 ? f.createdDate : f.createdTime) || '',
        url: (v === 2 ? f.alternateLink : f.webViewLink) || ('https://drive.google.com/file/d/' + f.id + '/view')
      });
    }
    token = r.nextPageToken;
  } while (token);
  return out;
}

function listFolders(parentId) {
  var v = driveApiVersion();
  if (v) {
    return driveQuery("'" + parentId + "' in parents and trashed=false and mimeType='" + FOLDER_MIME + "'", v)
      .map(function (f) { return { id: f.id, name: f.name }; });
  }
  var out = [], it = DriveApp.getFolderById(parentId).getFolders();
  while (it.hasNext()) { var f = it.next(); out.push({ id: f.getId(), name: f.getName() }); }
  return out;
}

function listFiles(parentId) {
  var v = driveApiVersion();
  if (v) {
    return driveQuery("'" + parentId + "' in parents and trashed=false and mimeType!='" + FOLDER_MIME + "'", v);
  }
  var out = [], it = DriveApp.getFolderById(parentId).getFiles();
  while (it.hasNext()) {
    var f = it.next(), size = 0;
    try { size = f.getSize(); } catch (e) {}
    out.push({ id: f.getId(), name: f.getName(), mimeType: f.getMimeType(), size: size,
      date: f.getDateCreated().toISOString(), url: f.getUrl() });
  }
  return out;
}

function rootFolderId() {
  return rootFolder().getId();
}

function rootFolder() {
  if (ROOT_FOLDER_NAME) {
    var it = DriveApp.getFoldersByName(ROOT_FOLDER_NAME);
    if (it.hasNext()) return it.next();
  }
  return DriveApp.getRootFolder();
}

// Create (or reuse) the named category folder directly under the circulars
// root, so an uploaded file lands exactly where a manually-added one would.
function categoryFolder_(name) {
  var root = rootFolder();
  var it = root.getFoldersByName(name);
  return it.hasNext() ? it.next() : root.createFolder(name);
}

function uploadCircular_(body) {
  try {
    var cat = String(body.category || '').trim();
    if (!cat) return { ok: false, error: 'No department chosen.' };
    var bytes = Utilities.base64Decode(String(body.dataBase64 || ''));
    var blob = Utilities.newBlob(bytes, body.mimeType || 'application/octet-stream', String(body.name || 'upload'));
    var folder = categoryFolder_(cat);
    var file = folder.createFile(blob);
    // The next load should see it at once rather than waiting for the cache
    // TTL — driveHasNewer_ would also catch it, but refreshing now means the
    // admin's own Sync tap right after uploading is guaranteed to show it.
    try { refreshIndexCache(); } catch (e1) {}
    return { ok: true, id: file.getId(), url: file.getUrl(), category: cat, name: file.getName() };
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err) };
  }
}

function emailOrDefault() {
  return Session.getActiveUser().getEmail() || '<project account>';
}

function normalize(name) {
  return String(name).toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

function extractOrderNo(name) {
  var m = String(name).match(/[A-Z0-9]{1,4}[-\/][0-9A-Z\-\/]{3,}/i);
  return m ? m[0] : '';
}

// Run this ONCE from the editor to grant Drive WRITE access (needed for OCR).
// It forces Apps Script to request the broader scope; click Allow when prompted.
function authorizeWriteAccess() {
  var f = DriveApp.createFile('__auth_check__.txt', 'ok', 'text/plain');
  f.setTrashed(true);
  Logger.log('Write access granted. Now deploy a New version.');
}


// ── Blogger publishing ────────────────────────────────────────────────
// The blog must belong to the account that deployed this script.
var BLOG_URL = 'https://postalrulings.blogspot.com/';

function bloggerFetch(url, options) {
  options = options || {};
  options.headers = { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() };
  options.muteHttpExceptions = true;
  // Blogger rate-limits fairly aggressively (429 rateLimitExceeded), which a
  // bulk run of several posts in a row can hit easily. A short backoff retry
  // clears the ordinary case; only a persistent 429 surfaces as an error.
  var res, code, text;
  for (var attempt = 0; attempt < 4; attempt++) {
    res = UrlFetchApp.fetch(url, options);
    code = res.getResponseCode();
    if (code !== 429) break;
    Utilities.sleep(2000 * Math.pow(2, attempt));   // 2s, 4s, 8s, 16s
  }
  text = res.getContentText();
  if (code < 200 || code >= 300) throw new Error('Blogger API ' + code + ': ' + text.slice(0, 300));
  return JSON.parse(text || '{}');
}

function blogId() {
  var cached = props().getProperty('BLOG_ID');
  if (cached) return cached;
  var d = bloggerFetch('https://www.googleapis.com/blogger/v3/blogs/byurl?url=' + encodeURIComponent(BLOG_URL));
  if (!d.id) throw new Error('Blog not found for ' + BLOG_URL);
  props().setProperty('BLOG_ID', d.id);
  return d.id;
}

// post: { title, html, labels[], postId }  — postId updates an existing post.
// No-API fallback: Blogger's "post by email" address (Blogger → Settings →
// Email → Posting using email). Store it in script property BLOG_MAIL. Each
// email creates a NEW post, so it cannot update an existing one.
function publishByEmail(post) {
  var to = props().getProperty('BLOG_MAIL');
  if (!to) return { ok: false, error: 'Blogger API unavailable and no BLOG_MAIL address configured.' };
  MailApp.sendEmail({
    to: to,
    subject: post.title || 'Untitled ruling',
    htmlBody: post.html || '',
    name: 'Postal Rulings'
  });
  return { ok: true, viaEmail: true, url: BLOG_URL };
}

// Strips trailing empty paragraph-like blocks (blank runs left after the
// signature block). A blank line at the top is kept: it is spacing the author
// placed, and the app already removes letterhead artefacts before saving.
function trimHtmlEdges_(html) {
  var h = String(html || '');
  var blank = '(?:\\s|&nbsp;|<br\\s*/?>)*';
  var block = '<(p|div|h[1-4])[^>]*>' + blank + '<\\/\\1>';
  h = h.replace(new RegExp('(?:\\s*(?:' + block + '))+\\s*$', 'i'), '');
  return h.trim();
}

// Blogger's Posts API rejects a post whose content embeds images as base64
// data URIs (this is very likely what a bare "invalid argument" 400 means
// once a document has any embedded image) — the extraction keeps images this
// way because it needs no separate hosting for the app's own reader, but a
// post going TO Blogger needs each image to be a real hosted file first.
// Drive's old "uc?export=view" address no longer shows inside other sites
// (Google now answers it with a sign-in or download page), so pictures in
// published posts came up blank. The lh3 address serves a link-shared Drive
// image directly; older posts are switched over when they are next published.
function driveImgUrl_(id) { return 'https://lh3.googleusercontent.com/d/' + id + '=w1600'; }
function fixDriveImgUrls_(html) {
  return String(html || '').replace(/https?:\/\/drive\.google\.com\/uc\?(?:export=view&(?:amp;)?)?id=([\w-]+)(?:&(?:amp;)?export=view)?/g, function (m, id) { return driveImgUrl_(id); });
}
function hostImagesForBlogger_(html) {
  html = fixDriveImgUrls_(html);
  if (!html || html.indexOf('data:image') < 0) return html;
  var folder;
  try { folder = extractFolder_(); } catch (eF) { folder = null; }
  return html.replace(/<img([^>]*)src="data:([^;]+);base64,([^"]+)"([^>]*)>/g, function (m, pre, mime, b64, post) {
    try {
      var ext = mime.indexOf('png') >= 0 ? 'png' : mime.indexOf('gif') >= 0 ? 'gif' : mime.indexOf('bmp') >= 0 ? 'bmp' : 'jpg';
      var bytes = Utilities.base64Decode(b64);
      var blob = Utilities.newBlob(bytes, mime, 'post_img_' + Utilities.getUuid() + '.' + ext);
      var file = folder ? folder.createFile(blob) : DriveApp.createFile(blob);
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      var url = driveImgUrl_(file.getId());
      return '<img' + pre + 'src="' + url + '"' + post + '>';
    } catch (e) {
      return '';   // drop rather than send Blogger a broken/oversized tag
    }
  });
}

// Blogger unpublishes posts that carry people's personal contact details
// (mobile numbers, personal e-mail addresses). The blog copy is therefore
// published with those masked; the app and the Drive document keep the full
// text. Emails and numbers split across lines in the scanned text are caught too.
function redactContactsForBlogger_(html) {
  if (!html) return html;
  var n = 0;
  var mailRe = /[A-Za-z0-9._%+\-]+@[A-Za-z0-9\-]+(?:\s?[a-z]{1,12})?(?:\.[A-Za-z0-9\-]+)+(?:(?<!\.(?:com|in|org|net|edu|info))\s[a-z]{1,2}(?![A-Za-z0-9.:@]))?/g;
  var s = String(html).replace(/\s(?:href)=(["'])(?:mailto|tel):[^"']*\1/gi, '');
  s = s.split(/(<[^>]+>)/).map(function (seg, i) {
    if (i % 2 === 1) return seg;
    var t = seg.replace(mailRe, function () { n++; return '[email withheld]'; });
    t = t.replace(/(?<![\d])(?:\+?91[\s-]?)?[6-9]\d{9}(?!\d)/g, function () { n++; return '[number withheld]'; });
    t = t.replace(/(?<![\d])0\d{2,4}[-\s]?\d{6,8}(?!\d)/g, function () { n++; return '[number withheld]'; });
    t = t.replace(/(?<![\d])[6-9]\d{8}(?!\d)/g, function () { n++; return '[number withheld]'; });
    return t;
  }).join('');
  if (n) s += '<p style="font-size:12px;color:#6b625a;margin:14px 0 0">Mobile numbers and e-mail addresses of individuals are withheld from this blog copy. The full contact details are in the Postal Rulings app.</p>';
  return s;
}
// The document text of a published post: the content of the "Document text"
// block the app writes (see blogHtml in the app).
function blogDocFromPost_(content) {
  var s = String(content || '');
  var at = s.search(/data-rl-sec\s*=\s*["']document["']/);
  if (at < 0) return '';
  var m = /<div[^>]*#3f3a33[^>]*>/i.exec(s.slice(at));
  if (!m) return '';
  var start = at + m.index + m[0].length, depth = 1, re = /<div\b|<\/div>/gi, t;
  re.lastIndex = start;
  while ((t = re.exec(s))) {
    if (t[0].charAt(1) === '/') { if (--depth === 0) return s.slice(start, t.index); } else depth++;
  }
  return '';
}
function plainOf_(h) {
  return String(h || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
}
// Puts back every saved correction whose per-post file in "Edited Posts" is newer than (or
// missing from) the main overrides file. Run from the editor: restoreEditedPosts(true).
// Pass part of a title as the second argument to restrict it to one post.
// In the editor, pick one of these two from the function list and press Run; the result is in the log.
function restoreEditedCheck() { var r = restoreEditedPosts(false, ''); restoreLog_(r); return r; }
function restoreEditedApply() { var r = restoreEditedPosts(true, ''); restoreLog_(r); return r; }
function restoreLog_(r) {
  Logger.log((r.applied ? 'RESTORED ' + r.restored : 'WOULD RESTORE ' + (r.found || []).length) + ' post(s)' + (r.error ? ' — ' + r.error : ''));
  (r.found || []).forEach(function (x, i) { Logger.log((i + 1) + '. ' + x.title + ' [' + x.why + ']'); });
}
function restoreEditedPosts(apply, find) {
  var t0 = Date.now(), all = getOverridesStrict_();
  if (!all) return { ok: false, error: 'server copy unreadable, try again' };
  var it = editedFolder_().getFiles(), changed = [], put = [], q = String(find || '').toLowerCase();
  while (it.hasNext() && Date.now() - t0 < 240000) {
    var f = it.next(), d = null; try { d = JSON.parse(f.getBlob().getDataAsString() || '{}'); } catch (e) { continue; }
    var o = d && d.override, id = d && d.id; if (!o || !id || !(o.html || o.text)) continue;
    if (q && String(o.title || f.getName()).toLowerCase().indexOf(q) < 0) continue;
    var cur = all[id], ce = cur ? ovTime_(cur.editedAt) : 0, oe = ovTime_(o.editedAt);
    var lost = !cur || (!(cur.html || cur.text) && (o.html || o.text)) || oe > ce;
    if (!lost) continue;
    changed.push({ id: id, title: o.title || f.getName(), why: !cur ? 'missing from the app' : (oe > ce ? 'file is newer' : 'text empty in the app') });
    if (apply) { all[id] = cur ? mergeOv_(cur, o) : o; all[id].updatedAt = Date.now(); put.push(id); }
  }
  if (apply && put.length) {
    var lock = LockService.getScriptLock();
    try { lock.waitLock(30000); } catch (lk) { return { ok: false, error: 'busy, try again' }; }
    try {
      var now = getOverridesStrict_(); if (!now) return { ok: false, error: 'server copy unreadable, try again' };
      put.forEach(function (id) { now[id] = all[id]; });
      putOverrides(now);
    } finally { lock.releaseLock(); }
  }
  return { ok: true, applied: !!apply, restored: apply ? put.length : 0, found: changed };
}
// ── One post: see what the server holds, and put back a saved version ──────────
// In the editor pick diagnoseLtcCag (read only) or restoreLtcCag from the function list and press Run.
// restorePostVersion(find, n): n = 0 is the file's newest saved text, 1 the one before it, and so on.
function postFileFor_(find) {
  var q = String(find || '').toLowerCase(), it = editedFolder_().getFiles(), hits = [];
  while (it.hasNext()) { var f = it.next(); if (f.getName().toLowerCase().indexOf(q) >= 0) hits.push(f); }
  return hits;
}
function diagnosePost(find) {
  var all = getOverridesStrict_(), fs = postFileFor_(find), out = { files: fs.length, versions: [] };
  fs.forEach(function (f) {
    var d = {}; try { d = JSON.parse(f.getBlob().getDataAsString() || '{}'); } catch (e) {}
    var o = d.override || {}, cur = all && all[d.id];
    var L = function (h, t) { return String(h || t || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length; };
    Logger.log('FILE ' + f.getName() + ' | id ' + d.id);
    Logger.log('  saved copy now in the app: ' + (cur ? 'text ' + L(cur.html, cur.text) + ' chars, editedAt ' + cur.editedAt + ', updatedAt ' + (cur.updatedAt ? new Date(cur.updatedAt).toISOString() : '-') + ', published ' + (cur.publishedAt || '-') : 'NONE'));
    Logger.log('  newest copy in Edited Posts file: text ' + L(o.html, o.text) + ' chars, editedAt ' + o.editedAt + ', updatedAt ' + (d.updatedAt ? new Date(d.updatedAt).toISOString() : '-'));
    (d.history || []).forEach(function (h, i) { Logger.log('  earlier version ' + (i + 1) + ': text ' + L(h.html, h.text) + ' chars, editedAt ' + h.editedAt); });
    out.versions.push(d.id);
  });
  if (!fs.length) Logger.log('No file in Edited Posts matches "' + find + '".');
  return out;
}
function restorePostVersion(find, n) {
  var fs = postFileFor_(find); if (!fs.length) { Logger.log('No file in Edited Posts matches "' + find + '".'); return { ok: false }; }
  var d = JSON.parse(fs[0].getBlob().getDataAsString() || '{}'), id = String(d.id), vs = [d.override].concat(d.history || []).filter(function (x) { return x && (x.html || x.text); });
  var v = vs[Math.max(0, +n || 0)]; if (!v) { Logger.log('That version does not exist (' + vs.length + ' available).'); return { ok: false }; }
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  var o, prev;
  try {
    var all = getOverridesStrict_(); if (!all) throw new Error('server copy unreadable, try again');
    prev = all[id] ? JSON.parse(JSON.stringify(all[id])) : null;
    o = Object.assign({}, all[id] || {}, d.override || {}, { html: v.html || '', text: v.text || '' }); if (v.title) o.title = v.title;
    var now = Date.now(); o.editedAt = new Date(now).toISOString(); o.updatedAt = now; delete o._lean; delete o.baseAt;
    all[id] = o; putOverrides(all);
  } finally { lock.releaseLock(); }
  try { editedPostPut_(id, o, prev); } catch (e) {}
  try { docCacheDrop_(id); props().setProperty('ANS_VER', String(Date.now())); } catch (e2) {}
  Logger.log('Restored "' + (o.title || id) + '" with ' + String(o.text || '').length + ' characters of text. Reload the app on every device.');
  return { ok: true, id: id };
}
function diagnoseLtcCag() { return diagnosePost('FAQs on LTC by CAG'); }
function restoreLtcCag() { return restorePostVersion('FAQs on LTC by CAG', 0); }
function restoreFromBlog_(body) {
  var apply = !!body.apply, offset = Math.max(0, +body.offset || 0), limit = Math.min(40, Math.max(1, +body.limit || 25));
  var all = getOverridesStrict_();
  if (!all) return { ok: false, error: 'server copy unreadable, try again' };
  var ids = Object.keys(all).filter(function (k) { return all[k] && all[k].blogPostId; }).sort();
  var slice = ids.slice(offset, offset + limit), changed = [], skipped = [], found = {};
  slice.forEach(function (id) {
    var ov = all[id];
    try {
      var p = bloggerFetch('https://www.googleapis.com/blogger/v3/blogs/' + blogId() + '/posts/' + encodeURIComponent(ov.blogPostId) + '?fetchBodies=true&fetchImages=false');
      var doc = blogDocFromPost_(p && p.content);
      if (!doc || plainOf_(doc).length < 20) { skipped.push({ id: id, title: ov.title || '', why: 'no document text on the blog post' }); return; }
      if (/\[(email|number) withheld\]/.test(doc)) { skipped.push({ id: id, title: ov.title || '', why: 'blog copy has contact details masked' }); return; }
      var have = plainOf_(ov.html || ov.text || '');
      var want = plainOf_(doc);
      if (have === want) return;
      changed.push({ id: id, title: ov.title || (p && p.title) || '', blogChars: want.length, appChars: have.length });
      found[id] = doc;
    } catch (e) { skipped.push({ id: id, title: ov.title || '', why: String(e && e.message || e).slice(0, 80) }); }
  });
  if (apply && changed.length) {
    var lock = LockService.getScriptLock();
    try { lock.waitLock(30000); } catch (lkErr) { return { ok: false, error: 'busy, try again' }; }
    var saved = [];
    try {
      var cur = getOverridesStrict_();
      if (!cur) return { ok: false, error: 'server copy unreadable, try again' };
      var now = Date.now();
      changed.forEach(function (c) {
        var o = cur[c.id]; if (!o) return;
        var prev = JSON.parse(JSON.stringify(o));
        o.html = found[c.id]; o.text = plainOf_(found[c.id]);
        o.editedAt = new Date(now).toISOString(); o.updatedAt = now;
        delete o._lean;
        saved.push([c.id, o, prev]);
      });
      putOverrides(cur);
    } finally { lock.releaseLock(); }
    saved.forEach(function (x) { try { editedPostPut_(String(x[0]), x[1], x[2]); } catch (e) {} });
  }
  return { ok: true, total: ids.length, next: offset + limit < ids.length ? offset + limit : -1, changed: changed, skipped: skipped, applied: apply };
}
// One post, by part of its title (e.g. 'GDSGIS Jul 2026'): reports what the server holds and what the blog holds,
// and with apply = true saves the blog's document text as the post's saved copy, even when the post has no saved copy
// or no blog link yet. In the editor pick diagnoseGdsgisJul2026 (read only) or restoreGdsgisJul2026, then press Run.
function restoreOnePostFromBlog_(find, apply) {
  var q = String(find || '').toLowerCase(), all = getOverridesStrict_();
  if (!all) { Logger.log('Server copy unreadable, try again.'); return { ok: false }; }
  var items = (indexPayload_().items || []).filter(function (it) { var o = all[it.id] || {}; return (String(o.title || '') + ' ' + String(it.name || '')).toLowerCase().indexOf(q) >= 0; });
  if (!items.length) Object.keys(all).forEach(function (id) { if (String(all[id] && all[id].title || '').toLowerCase().indexOf(q) >= 0) items.push({ id: id, name: all[id].title }); });
  Logger.log(items.length + ' post(s) match "' + find + '".');
  Logger.log('--- Edited Posts folder, files matching "' + find + '" ---');
  try { var dg = diagnosePost(find); Logger.log('(' + dg.files + ' file(s) found in Edited Posts)'); } catch (eD) { Logger.log('Edited Posts could not be read: ' + eD); }
  Logger.log('--- Server copy and blog ---');
  var res = [];
  items.forEach(function (it) {
    var ov = all[it.id], title = (ov && ov.title) || it.name || '';
    Logger.log('POST ' + title + ' | id ' + it.id);
    Logger.log('  saved copy on the server: ' + (ov ? 'text ' + plainOf_(ov.html || ov.text || '').length + ' chars, blog link ' + (ov.blogPostId || 'NONE') + ', editedAt ' + (ov.editedAt || '-') : 'NONE'));
    var pid = ov && ov.blogPostId, url = ov && ov.blogUrl;
    if (!pid) { var f = findBloggerPostId_(title, 60); if (f) { pid = f.postId; url = f.url; Logger.log('  blog post found by title: ' + f.title + ' (score ' + f.score + ')'); } }
    if (!pid) { Logger.log('  no matching post on the blog.'); res.push({ id: it.id, ok: false }); return; }
    var p = bloggerFetch('https://www.googleapis.com/blogger/v3/blogs/' + blogId() + '/posts/' + encodeURIComponent(pid) + '?fetchBodies=true&fetchImages=false');
    var doc = blogDocFromPost_(p && p.content);
    Logger.log('  blog copy: ' + (doc ? plainOf_(doc).length + ' chars' + (/\[(email|number) withheld\]/.test(doc) ? ' (contact details masked)' : '') : 'no document text block found'));
    if (!apply) { res.push({ id: it.id, ok: !!doc }); return; }
    if (!doc || plainOf_(doc).length < 20) { res.push({ id: it.id, ok: false }); return; }
    if (/\[(email|number) withheld\]/.test(doc)) { Logger.log('  skipped: the blog copy has contact details masked.'); res.push({ id: it.id, ok: false }); return; }
    var lock = LockService.getScriptLock(); lock.waitLock(30000);
    var o, prev;
    try {
      var cur = getOverridesStrict_(); if (!cur) throw new Error('server copy unreadable, try again');
      prev = cur[it.id] ? JSON.parse(JSON.stringify(cur[it.id])) : null;
      var now = Date.now(), iso = new Date(now).toISOString();
      o = Object.assign({}, cur[it.id] || {}, { title: title, html: doc, text: plainOf_(doc), blogPostId: pid, blogUrl: url || (cur[it.id] && cur[it.id].blogUrl) || '', editedAt: iso, updatedAt: now });
      if (!o.publishedAt) o.publishedAt = iso;
      delete o._lean; delete o.baseAt;
      cur[it.id] = o; putOverrides(cur);
    } finally { lock.releaseLock(); }
    try { editedPostPut_(String(it.id), o, prev); } catch (e) {}
    try { docCacheDrop_(it.id); props().setProperty('ANS_VER', String(Date.now())); } catch (e2) {}
    Logger.log('  RESTORED from the blog. Reload the app on every device.');
    res.push({ id: it.id, ok: true });
  });
  return { ok: true, posts: res };
}
// "Push to app" on the blog: saves the blog post's document text as the app's saved copy of the matching file.
function pushPostToApp_(body) {
  var postId = String(body.postId || ''); if (!postId) return { ok: false, error: 'No post id.' };
  var p = bloggerFetch('https://www.googleapis.com/blogger/v3/blogs/' + blogId() + '/posts/' + encodeURIComponent(postId) + '?fetchBodies=true&fetchImages=false');
  if (!p || !p.id) return { ok: false, error: 'The blog post could not be read.' };
  var all = getOverridesStrict_(); if (!all) return { ok: false, error: 'Server copy unreadable, try again.' };
  var id = '', how = 'linked', fname = '';
  Object.keys(all).forEach(function (k) { if (!id && all[k] && String(all[k].blogPostId) === postId) id = k; });
  if (!id) {
    how = 'title'; var want = titleTokens_(p.title), best = 0;
    (indexPayload_().items || []).forEach(function (it) {
      var o = all[it.id] || {}, sc = Math.max(titleMatchScore_(want, titleTokens_(it.name)), o.title ? titleMatchScore_(want, titleTokens_(o.title)) : 0);
      if (sc > best) { best = sc; id = it.id; }
    });
    if (best < 80) id = '';
  }
  if (id) (indexPayload_().items || []).forEach(function (it) { if (it.id === id) fname = it.name; });
  if (!id) return { ok: false, error: 'No file in the app matches "' + p.title + '". Add its PDF to Drive, then push again.' };
  var doc = blogDocFromPost_(p.content);
  if (!doc || plainOf_(doc).length < 20) doc = String(p.content || '');
  if (plainOf_(doc).length < 20) return { ok: false, error: 'The blog post has no text.' };
  if (/\[(email|number) withheld\]/.test(doc)) return { ok: false, error: 'The blog copy has contact details masked. Edit it in the app and publish again.' };
  var lock = LockService.getScriptLock(); try { lock.waitLock(30000); } catch (e) { return { ok: false, error: 'Busy, try again.' }; }
  var o, prev;
  try {
    var cur = getOverridesStrict_(); if (!cur) return { ok: false, error: 'Server copy unreadable, try again.' };
    prev = cur[id] ? JSON.parse(JSON.stringify(cur[id])) : null;
    var now = Date.now(), iso = new Date(now).toISOString();
    o = Object.assign({}, cur[id] || {}, { html: doc, text: plainOf_(doc), blogPostId: p.id, blogUrl: p.url || '', editedAt: iso, updatedAt: now, fromBlogAt: now, publishedAt: (cur[id] && cur[id].publishedAt) || iso });
    if (!o.title) o.title = p.title || '';
    delete o._lean; delete o.baseAt;
    cur[id] = o; putOverrides(cur);
  } finally { lock.releaseLock(); }
  try { editedPostPut_(String(id), o, prev); } catch (e1) {}
  try { docCacheDrop_(id); props().setProperty('ANS_VER', String(Date.now())); } catch (e2) {}
  return { ok: true, id: id, how: how, file: fname || o.title || id, chars: plainOf_(doc).length, title: o.title, merged: prev ? 'replaced the saved copy' : 'created a saved copy' };
}
// A post whose title the blog spells differently: read the blog post by its address and save it against the Drive file id.
function restoreFromBlogUrl_(id, blogUrl, apply) {
  var m = /^https?:\/\/[^\/]+(\/.+)$/.exec(String(blogUrl || '')); if (!m) { Logger.log('Not a blog address.'); return { ok: false }; }
  var p = bloggerFetch('https://www.googleapis.com/blogger/v3/blogs/' + blogId() + '/posts/bypath?path=' + encodeURIComponent(m[1]));
  if (!p || !p.id) { Logger.log('No blog post at ' + blogUrl); return { ok: false }; }
  var doc = blogDocFromPost_(p.content), how = 'document block';
  if (!doc || plainOf_(doc).length < 20) { doc = String(p.content || ''); how = 'whole post body (no document block found)'; }
  Logger.log('Blog post "' + p.title + '" id ' + p.id + ': ' + plainOf_(doc).length + ' chars from the ' + how);
  if (/\[(email|number) withheld\]/.test(doc)) Logger.log('Note: the blog copy has contact details masked.');
  if (!apply) return { ok: true };
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  var o, prev;
  try {
    var cur = getOverridesStrict_(); if (!cur) throw new Error('server copy unreadable, try again');
    prev = cur[id] ? JSON.parse(JSON.stringify(cur[id])) : null;
    var now = Date.now(), iso = new Date(now).toISOString();
    o = Object.assign({}, cur[id] || {}, { title: (cur[id] && cur[id].title) || p.title || '', html: doc, text: plainOf_(doc), blogPostId: p.id, blogUrl: p.url || blogUrl, editedAt: iso, updatedAt: now, publishedAt: (cur[id] && cur[id].publishedAt) || iso });
    delete o._lean; delete o.baseAt;
    cur[id] = o; putOverrides(cur);
  } finally { lock.releaseLock(); }
  try { editedPostPut_(String(id), o, prev); } catch (e) {}
  try { docCacheDrop_(id); props().setProperty('ANS_VER', String(Date.now())); } catch (e2) {}
  Logger.log('RESTORED from the blog and linked to it. Reload the app on every device.');
  return { ok: true };
}
var GDSGIS_JUL2026_ID = '15Dnbkj-vrDVtqbQqXP2qST94cuZYkn_6', GDSGIS_JUL2026_URL = 'https://postalrulings.blogspot.com/2026/09/jul-2026-to-sep-2026pdf.html';
function checkGdsgisJul2026FromBlogUrl() { return restoreFromBlogUrl_(GDSGIS_JUL2026_ID, GDSGIS_JUL2026_URL, false); }
function restoreGdsgisJul2026FromBlogUrl() { return restoreFromBlogUrl_(GDSGIS_JUL2026_ID, GDSGIS_JUL2026_URL, true); }
function diagnoseGdsgisJul2026() { return restoreOnePostFromBlog_('GDSGIS Jul 2026', false); }
function restoreGdsgisJul2026() { return restoreOnePostFromBlog_('GDSGIS Jul 2026', true); }
// Looks in the Edited Posts folder for this post's per-post file and its earlier versions.
function diagnoseGdsgis2026Files() { return diagnosePost('GDSGIS Jul 2026'); }
function diagnoseGdsgisAllFiles() { return diagnosePost('GDSGIS'); }
function restoreGdsgis2026Files() { return restorePostVersion('GDSGIS Jul 2026', 0); }
// Run by hand: marks the saved copy of a file as "pushed from the blog now", so devices holding an older copy take it.
function stampFromBlog_(id) {
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  var o, prev;
  try {
    var cur = getOverridesStrict_(); if (!cur || !cur[id]) { Logger.log('No saved copy for ' + id); return { ok: false }; }
    prev = JSON.parse(JSON.stringify(cur[id]));
    var now = Date.now(); o = cur[id]; o.fromBlogAt = now; o.updatedAt = now; o.editedAt = new Date(now).toISOString();
    delete o._lean; delete o.baseAt; cur[id] = o; putOverrides(cur);
  } finally { lock.releaseLock(); }
  try { editedPostPut_(String(id), o, prev); } catch (e) {}
  try { docCacheDrop_(id); props().setProperty('ANS_VER', String(Date.now())); } catch (e2) {}
  Logger.log('Marked ' + id + ' (' + (o.title || '') + '). Open the app on each device once.');
  return { ok: true };
}
function stampGdsgisOct2026() { return stampFromBlog_('1-XcQcHv5w9Zv79cbwojfpoEm183By6PH'); }
// Run by hand: shows every file in the app's index that looks like the Oct-Dec 2026 table and what the server holds for each.
function diagnoseGdsgisOct2026() {
  var all = getOverridesStrict_() || {}, items = indexPayload_().items || [], n = 0;
  Logger.log('Index files: ' + items.length + ' | saved posts: ' + Object.keys(all).length);
  items.forEach(function (it) {
    var nm = String(it.name || ''), o = all[it.id] || {};
    if (!/01102026|oct\w*\s*2026|31122026/i.test(nm + ' ' + (o.title || ''))) return;
    n++;
    Logger.log('FILE ' + it.id + ' | ' + nm + ' | folder: ' + (it.folder || it.path || it.cat || '') + '\n   saved: ' + (all[it.id] ? 'yes' : 'NO') + ' | title: ' + (o.title || '') + ' | text chars: ' + (o.text ? o.text.length : 0) + ' | html chars: ' + (o.html ? o.html.length : 0) + ' | editedAt: ' + (o.editedAt || '') + ' | fromBlogAt: ' + (o.fromBlogAt ? new Date(+o.fromBlogAt).toISOString() : '') + ' | blogPostId: ' + (o.blogPostId || ''));
  });
  Object.keys(all).forEach(function (id) {
    var o = all[id] || {};
    if (/oct\w*\s*2026\s*to\s*dec|01102026/i.test(o.title || '') && !items.some(function (it) { return it.id === id; })) Logger.log('SAVED POST WITH NO FILE IN THE INDEX: ' + id + ' | ' + o.title);
  });
  if (!n) Logger.log('No file in the index is named like the Oct-Dec 2026 table. The PDF is not in the app\'s index yet: run refreshIndexCache, then push again.');
  return { ok: true, matches: n };
}
function publishToBlogger(post) {
  // Script property PUBLISH_MODE=email skips the API entirely.
  if ((props().getProperty('PUBLISH_MODE') || '') === 'email') return publishByEmail(post);
  try {
    var id = blogId();
    var payload = {
      kind: 'blogger#post',
      title: post.title || 'Untitled ruling',
      content: redactContactsForBlogger_(trimHtmlEdges_(hostImagesForBlogger_(post.html || ''))),
      labels: (post.labels || []).filter(function (x) { return !!x; }).slice(0, 20)
    };
    var base = 'https://www.googleapis.com/blogger/v3/blogs/' + id + '/posts';
    // The last line of defence against duplicates: with no post id from the
    // app, the blog itself is asked whether a post of this title already
    // exists, and that one is updated instead of a second copy being created.
    var pid = post.postId || '';
    if (!pid) {
      var found = findBloggerPostId_(payload.title, 90);
      if (found) pid = found.postId;
    }
    var d;
    if (pid) {
      try {
        d = bloggerFetch(base + '/' + pid, { method: 'put', contentType: 'application/json', payload: JSON.stringify(payload) });
      } catch (eUpd) {
        // The post was deleted on the blog since the app last saw it, so the
        // update has nothing to write to — publish it afresh instead.
        d = bloggerFetch(base, { method: 'post', contentType: 'application/json', payload: JSON.stringify(payload) });
        pid = '';
      }
    } else {
      d = bloggerFetch(base, { method: 'post', contentType: 'application/json', payload: JSON.stringify(payload) });
    }
    try { CacheService.getScriptCache().remove('BLOG_POSTS'); } catch (e3) {}
    try { gscSubmitSitemaps_(false); } catch (eGs) {}
    return { ok: true, postId: d.id, url: d.url, updated: !!pid };  } catch (err) {
    // Blogger API not enabled / not authorised → try the email route.
    try {
      var viaMail = publishByEmail(post);
      if (viaMail.ok) return viaMail;
    } catch (e2) {}
    var em = String(err && err.message ? err.message : err);
    if (/Blogger API 429|rateLimitExceeded|RESOURCE_EXHAUSTED/i.test(em)) return { ok: false, rateLimited: true, error: 'Blogger is limiting requests (quota used up). Wait a few minutes and publish again; if it keeps failing, the daily limit resets within 24 hours. Stop any running bulk publish first (?bulk=status).' };
    return { ok: false, error: em };
  }
}


// Run this ONCE from the editor after adding the Blogger scope. It forces the
// consent screen and confirms the blog is reachable. Check the execution log
// for the blog id / title.
function authorizeBlogger() {
  var id = blogId();
  var d = bloggerFetch('https://www.googleapis.com/blogger/v3/blogs/' + id);
  Logger.log('Blog id: ' + id + '  title: ' + d.name + '  posts: ' + (d.posts && d.posts.totalItems));
  return d.name;
}


// ?debug=blogger — which account the script runs as, and which blogs that
// account may post to. If your blog is NOT in the list, that account is not an
// author/admin of it: either invite it in Blogger → Settings → Permissions, or
// re-deploy this script from the blog-owning account.
function bloggerDiag() {
  var out = { effectiveUser: '', blogs: [], error: '' };
  try { out.effectiveUser = Session.getEffectiveUser().getEmail(); } catch (e) {}
  try {
    var d = bloggerFetch('https://www.googleapis.com/blogger/v3/users/self/blogs');
    out.blogs = (d.items || []).map(function (b) { return { id: b.id, name: b.name, url: b.url }; });
  } catch (err) { out.error = String(err && err.message ? err.message : err); }
  out.configuredBlogUrl = BLOG_URL;
  out.cachedBlogId = props().getProperty('BLOG_ID') || '';
  out.emailFallback = props().getProperty('BLOG_MAIL') ? 'configured' : 'not configured';
  return out;
}


// Find a live post by title. Blogger's search is fuzzy, so the candidates are
// compared on a normalised title and only an exact match counts.
function normTitle_(s) {
  return String(s || '').toLowerCase().replace(/&[a-z]+;/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
}
// The whole live post list, paged through and cached for ten minutes so a run
// of lookups costs one fetch. Earlier code read only the first 500 posts, so
// anything past that page was invisible to the app.
function allBloggerPosts_(force) {
  var cache = CacheService.getScriptCache();
  if (!force) {
    var raw = cache.get('BLOG_POSTS');
    if (raw) { try { return JSON.parse(raw); } catch (e) {} }
  }
  var id = blogId();
  var base = 'https://www.googleapis.com/blogger/v3/blogs/' + id +
             '/posts?fetchBodies=false&fetchImages=false&status=live&maxResults=500';
  var out = [], token = '', guard = 0;
  do {
    var d = bloggerFetch(base + (token ? '&pageToken=' + encodeURIComponent(token) : ''));
    var items = d.items || [];
    for (var i = 0; i < items.length; i++) out.push({ id: items[i].id, title: items[i].title, url: items[i].url });
    token = d.nextPageToken || '';
  } while (token && ++guard < 20);
  try { cache.put('BLOG_POSTS', JSON.stringify(out), 600); } catch (e2) {}
  return out;
}

// Titles carry a leading date ("08.03.2010."), and the app's copy of a title
// does not always agree with the blog's on that prefix, on separators, or on a
// trailing category. Matching is therefore tiered: exact, then date-stripped,
// then a token-overlap test — the loosest tier still requires every word of the
// shorter title to appear in the longer one.
function titleTokens_(s) {
  var n = normTitle_(s);
  return n ? n.split(' ') : [];
}
function stripDate_(tokens) {
  var t = tokens.slice();
  while (t.length && /^\d{1,4}$/.test(t[0])) t.shift();
  return t;
}
function titleMatchScore_(wantTok, haveTok) {
  if (!wantTok.length || !haveTok.length) return 0;
  if (wantTok.join(' ') === haveTok.join(' ')) return 100;
  var a = stripDate_(wantTok), b = stripDate_(haveTok);
  if (a.length && a.join(' ') === b.join(' ')) return 90;
  var big = a.length >= b.length ? a : b, small = a.length >= b.length ? b : a;
  if (!small.length) return 0;
  var pool = big.slice(), hit = 0;
  for (var i = 0; i < small.length; i++) {
    var k = pool.indexOf(small[i]);
    if (k >= 0) { pool.splice(k, 1); hit++; }
  }
  if (hit !== small.length) return 0;              // every word of the short title must be present
  var ratio = small.length / big.length;
  if (small.length < 3 || ratio < 0.6) return 0;   // too little in common to be safe
  return Math.round(60 + ratio * 25);
}
function findBloggerPostId_(title, minScore) {
  var want = normTitle_(title);
  if (!want) return null;
  var floor = minScore || 0;
  var wantTok = titleTokens_(title);
  var scan = function (items) {
    var best = null, bestScore = 0;
    for (var i = 0; i < items.length; i++) {
      var sc = titleMatchScore_(wantTok, titleTokens_(items[i].title));
      if (sc > bestScore) { bestScore = sc; best = items[i]; }
      if (bestScore === 100) break;
    }
    return best ? { postId: best.id || best.postId, url: best.url, score: bestScore, title: best.title } : null;
  };
  var base = 'https://www.googleapis.com/blogger/v3/blogs/' + blogId();
  try {
    var d = bloggerFetch(base + '/posts/search?fetchBodies=false&maxResults=20&q=' +
                         encodeURIComponent(String(title).slice(0, 120)));
    var hit = scan(d.items || []);
    if (hit && hit.score >= 90) return hit;
  } catch (e) {}
  try {
    var hit2 = scan(allBloggerPosts_(false));
    if (hit2 && hit2.score >= floor) return hit2;
  } catch (e2) {}
  try {
    var hit3 = scan(allBloggerPosts_(true));   // cache may predate the post
    if (hit3 && hit3.score >= floor) return hit3;
  } catch (e3) {}
  return null;
}
function findBloggerPost(title, postId) {
  try {
    // When the app already knows a post id, that id is checked first: a post
    // renamed on the blog would not be found by title, and a post deleted on
    // the blog must report as gone so the app drops its link.
    if (postId) {
      try {
        var r = bloggerFetch('https://www.googleapis.com/blogger/v3/blogs/' + blogId() + '/posts/' + postId, { method: 'get' });
        var p = JSON.parse(r.getContentText() || '{}');
        if (p && p.id) return { ok: true, postId: p.id, url: p.url || '', matchedTitle: p.title || '', score: 100 };
      } catch (e0) {}
    }
    var hit = findBloggerPostId_(title);
    return hit ? { ok: true, postId: hit.postId, url: hit.url, matchedTitle: hit.title || '', score: hit.score || 0 } : { ok: true, postId: '' };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

// ── Bulk-publish every Drive document to Blogger ────────────────────────
// One pass over the whole indexed repository: a file with no matching post
// (matched by title, the same rule the app's own Publish button uses) gets
// one created; a file that already has a post is left untouched — never a
// duplicate. Resumable and logged, same pattern as buildTextIndex.
//   ?bulk=status          → total / published / skipped-as-duplicate / pending
//   ?bulk=run&pin=         → publish one batch; call again until remaining = 0
//   ?bulk=reset&pin=       → forget the log and re-check everything (does not
//                            delete or duplicate posts — existing ones are
//                            still matched by title)
var BULK_LOG_FILE = '__rulings_bulk_publish.json';
function bulkLogFile_() {
  var root = extractDriveRoot_();
  var it = root ? root.getFilesByName(BULK_LOG_FILE) : DriveApp.getFilesByName(BULK_LOG_FILE);
  if (it.hasNext()) return it.next();
  return createOwned_(root, BULK_LOG_FILE, '{}', 'application/json');
}
function getBulkLog_() { try { return JSON.parse(bulkLogFile_().getBlob().getDataAsString() || '{}'); } catch (e) { return {}; } }
function putBulkLog_(o) { try { bulkLogFile_().setContent(JSON.stringify(o || {})); } catch (e) {} }

function bulkPublishStatus() {
  var items = indexPayload_().items || [];
  var log = getBulkLog_();
  var published = 0, existing = 0, skipped = 0, pending = 0;
  items.forEach(function (it) {
    var rec = log[it.id];
    if (!rec) { pending++; return; }
    if (rec.status === 'published') published++;
    else if (rec.status === 'existing') existing++;
    else skipped++;
  });
  return { ok: true, total: items.length, published: published, alreadyOnBlog: existing,
           skipped: skipped, pending: pending };
}

function bulkPublishRequest_(p) {
  var what = String(p.bulk || '');
  if (what === 'status') return bulkPublishStatus();
  if (String(p.pin || '') !== currentPin()) return { ok: false, error: 'Admin PIN required.' };
  if (what === 'reset') { putBulkLog_({}); return { ok: true, reset: true }; }
  if (what === 'run') {
    var r = bulkPublishRun_();
    r.ok = true;
    if (r.remaining > 0) scheduleBulkResume_();
    return r;
  }
  return { ok: false, error: 'Unknown bulk action. Use status, run or reset.' };
}
function scheduleBulkResume_() {
  try {
    ScriptApp.getProjectTriggers().forEach(function (t) {
      if (t.getHandlerFunction() === 'resumeBulkPublish') ScriptApp.deleteTrigger(t);
    });
    ScriptApp.newTrigger('resumeBulkPublish').timeBased().after(60 * 1000).create();
  } catch (e) {}
}
// Lets the bulk job keep going unattended past one request's time budget —
// call ?bulk=run once; it schedules itself until every file is done.
function resumeBulkPublish() {
  var r = bulkPublishRun_();
  if (r.remaining > 0) scheduleBulkResume_();
  return r;
}

function bulkPublishRun_() {
  var start = Date.now();
  var items = indexPayload_().items || [];
  var log = getBulkLog_();
  var published = 0, skipped = 0, remaining = 0;
  for (var i = 0; i < items.length; i++) {
    if (Date.now() - start > 90000) { remaining++; continue; }
    var it = items[i];
    if (log[it.id]) continue;
    var m = it.mimeType || '';
    var readable = m.indexOf('pdf') >= 0 || m.indexOf('image') >= 0 ||
                   m.indexOf('text/') === 0 || m.indexOf('google-apps.document') >= 0 ||
                   /wordprocessingml|msword|rtf|opendocument\.text/i.test(m);
    if (!readable) { log[it.id] = { status: 'skipped', reason: 'unsupported file type', at: Date.now() }; skipped++; continue; }

    var already = null;
    try { already = findBloggerPostId_(it.name, 90); } catch (eF) {}
    if (already) { log[it.id] = { status: 'existing', postId: already.postId, url: already.url, at: Date.now() }; continue; }

    var r = extractText(it.id);
    if (!r || !r.text || !r.text.trim()) {
      log[it.id] = { status: 'skipped', reason: (r && (r.error || r.note)) || 'no extractable text', at: Date.now() };
      skipped++; continue;
    }
    var html = (r.html && r.html.trim()) ? r.html : textToHtml_(r.text);
    var post = { title: it.name, html: bulkPostHtml_(it, html), labels: [it.category].filter(Boolean) };
    var res = publishToBlogger(post);
    if (res.ok) { Utilities.sleep(4000); }   // space out posts so Blogger's rate limit isn't hit run after run
    if (res.ok) { log[it.id] = { status: 'published', postId: res.postId, url: res.url, at: Date.now() }; published++; }
    else { log[it.id] = { status: 'skipped', reason: res.error || 'publish failed', at: Date.now() }; skipped++; }
    putBulkLog_(log);   // checkpoint after every post, not just at the end
  }
  putBulkLog_(log);
  return { total: items.length, published: published, skipped: skipped, remaining: remaining,
           doneSoFar: Object.keys(log).length };
}

// Small department/date header above the extracted body — a bulk-published
// file has no saved app overrides yet, so this mirrors just the part of the
// app's post layout that doesn't depend on them.
function bulkPostHtml_(it, bodyHtml) {
  var RED = '#B30000';
  var when = '';
  try { when = it.date ? Utilities.formatDate(new Date(it.date), Session.getScriptTimeZone(), 'dd MMM yyyy') : ''; } catch (e) {}
  var pill = it.category ? '<span style="display:inline-block;background:#FBE9E9;color:' + RED +
    ';font-size:12px;font-weight:700;padding:4px 10px;border-radius:999px;margin:0 6px 6px 0">' +
    escHtml_(it.category) + '</span>' : '';
  var meta = (pill ? '<div style="margin:0 0 10px">' + pill + '</div>' : '') +
    (when ? '<div style="font-size:12.5px;color:#8a8378;margin:0 0 14px">' + escHtml_(when) + '</div>' : '');
  return meta + bodyHtml;
}

// Delete a post from the blog outright. Used by the blog's admin bar.
function deleteBloggerPost(postId) {
  try {
    var id = blogId();
    bloggerFetch('https://www.googleapis.com/blogger/v3/blogs/' + id + '/posts/' + postId,
      { method: 'delete' });
    try { CacheService.getScriptCache().remove('BLOG_POSTS'); } catch (e3) {}
    return { ok: true, deleted: true };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

// Rewrite the body (and optionally the title) of an existing Blogger post.
function updateBloggerPost(postId, html, title) {
  try {
    var id = blogId();
    var base = 'https://www.googleapis.com/blogger/v3/blogs/' + id + '/posts/' + postId;
    var cur = bloggerFetch(base);
    var payload = { kind: 'blogger#post', id: postId, title: title || cur.title, content: html ? redactContactsForBlogger_(trimHtmlEdges_(hostImagesForBlogger_(html))) : cur.content };
    var d = bloggerFetch(base, { method: 'put', contentType: 'application/json', payload: JSON.stringify(payload) });
    return { ok: true, postId: d.id, url: d.url, updated: true };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}


// ══ Chatbot (RAG) ══════════════════════════════════════════════════════
// SETUP (once):
//  1. Get a free API key at https://aistudio.google.com/apikey
//  2. Apps Script → Project Settings → Script properties → Add
//       GEMINI_API_KEY = <your key>
//     (optional) GEMINI_MODEL = gemini-flash-latest, GEMINI_EMBED_MODEL = gemini-embedding-001
//  3. Deploy a new version, then open  <exec-url>?rag=build&pin=<ADMIN_PIN>
//     It embeds every post in the background, continuing on its own every
//     minute until done. Progress:  <exec-url>?rag=status
//  New and edited posts are embedded by the nightly refresh.
// Every post's text is split into overlapping chunks; each chunk's embedding is
// stored as 256 signed bytes in __rulings_rag.json (extracted-posts Drive).
var RAG_FILE = '__rulings_rag.json';
var RAG_DIM = 256, RAG_CHUNK = 1400, RAG_OVERLAP = 200, RAG_MAX_CHUNKS = 12, RAG_BATCH = 60;

// GEMINI_API_KEY plus optional spares GEMINI_API_KEY_2 … _5 (other Google
// accounts). When one key hits its free-tier limit the next one is used.
function gemKeys_() {
  var pr = props(), out = [];
  ['GEMINI_API_KEY', 'GEMINI_API_KEY_2', 'GEMINI_API_KEY_3', 'GEMINI_API_KEY_4', 'GEMINI_API_KEY_5'].forEach(function (n) {
    var k = String(pr.getProperty(n) || '').trim(); if (k && out.indexOf(k) < 0) out.push(k);
  });
  return out;
}
var _gemKeyOv = '';
function gemKey_() {
  if (_gemKeyOv) return _gemKeyOv;
  var ks = gemKeys_();
  if (!ks.length) throw new Error('GEMINI_API_KEY is not set in Script properties.');
  var i = parseInt(props().getProperty('GEMINI_KEY_IDX') || '0', 10) || 0;
  return ks[i % ks.length];
}
// Moves to the next key; false when there is only one.
function gemNextKey_() {
  _gemKeyOv = '';
  var ks = gemKeys_(); if (ks.length < 2) return false;
  var pr = props(), i = parseInt(pr.getProperty('GEMINI_KEY_IDX') || '0', 10) || 0;
  pr.setProperty('GEMINI_KEY_IDX', String((i + 1) % ks.length));
  return true;
}
function gemEmbedModel_() {
  var pr = props(), m = pr.getProperty('GEMINI_EMBED_MODEL') || pr.getProperty('GEMINI_EMBED_AUTO');
  if (m) return m;
  try {
    var r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': gemKey_() }, muteHttpExceptions: true });
    var ms = (JSON.parse(r.getContentText()).models || []).filter(function (x) {
      return (x.supportedGenerationMethods || []).indexOf('embedContent') >= 0 && /gemini-embedding/i.test(x.name || '') && !/exp|preview/i.test(x.name || '');
    }).map(function (x) { return String(x.name).replace(/^models\//, ''); }).sort().reverse();
    m = ms.indexOf('gemini-embedding-001') >= 0 ? 'gemini-embedding-001' : (ms[0] || 'gemini-embedding-001');
  } catch (e) { m = 'gemini-embedding-001'; }
  pr.setProperty('GEMINI_EMBED_AUTO', m);
  return m;
}
// One embedContent call per text, sent in parallel (the batch endpoint is not
// offered for the current embedding models).
function gemEmbed_(texts, task) {
  var model = gemEmbedModel_(), key = gemKey_();
  var reqs = texts.map(function (t) {
    return { url: 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':embedContent',
      method: 'post', contentType: 'application/json', headers: { 'x-goog-api-key': key }, muteHttpExceptions: true,
      payload: JSON.stringify({ model: 'models/' + model, content: { parts: [{ text: String(t || ' ').slice(0, 6000) }] },
        taskType: task, outputDimensionality: RAG_DIM }) };
  });
  var out = [];
  for (var i = 0; i < reqs.length; i += 20) {
    // Paced to stay under the free tier's per-minute limit.
    var wait = 12000 - (Date.now() - (gemEmbed_.last || 0));
    if (gemEmbed_.last && wait > 0) Utilities.sleep(wait);
    gemEmbed_.last = Date.now();
    var res = UrlFetchApp.fetchAll(reqs.slice(i, i + 20));
    // Free-tier limit on this key: the same batch is sent again with the spare
    // key(s). The embedding model is the same, so the vectors match.
    for (var sw = 1; sw < gemKeys_().length && res.some(function (x) { return x.getResponseCode() === 429; }); sw++) {
      if (!gemNextKey_()) break;
      var k2 = gemKey_();
      res = UrlFetchApp.fetchAll(reqs.slice(i, i + 20).map(function (q) { var c = JSON.parse(JSON.stringify(q)); c.headers['x-goog-api-key'] = k2; return c; }));
    }
    for (var j = 0; j < res.length; j++) {
      var code = res[j].getResponseCode();
      if (code === 429 || code === 503) { var e = new Error('Embedding rate limit'); e.rate = true; throw e; }
      if (code === 404) props().deleteProperty('GEMINI_EMBED_AUTO');
      if (code !== 200) throw new Error('Embedding failed (' + code + ', ' + model + '): ' + res[j].getContentText().slice(0, 300));
      var d = JSON.parse(res[j].getContentText());
      out.push(ragNorm_((d.embedding && d.embedding.values) || []));
    }
  }
  return out;
}
function ragNorm_(v) {
  var n = 0, i; for (i = 0; i < v.length; i++) n += v[i] * v[i];
  n = Math.sqrt(n) || 1; var out = new Array(v.length);
  for (i = 0; i < v.length; i++) out[i] = v[i] / n;
  return out;
}
function ragPack_(vecs) {
  var bytes = [];
  vecs.forEach(function (v) { for (var i = 0; i < RAG_DIM; i++) { var q = Math.round((v[i] || 0) * 127); bytes.push(q > 127 ? 127 : (q < -127 ? -127 : q)); } });
  return Utilities.base64Encode(bytes);
}
function ragChunks_(text) {
  text = String(text || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
  var out = [], i = 0;
  while (i < text.length && out.length < RAG_MAX_CHUNKS) {
    var end = Math.min(text.length, i + RAG_CHUNK);
    if (end < text.length) { var dot = text.lastIndexOf('. ', end); if (dot > i + RAG_CHUNK * 0.6) end = dot + 1; }
    out.push(text.slice(i, end).trim());
    if (end >= text.length) break;
    i = Math.max(end - RAG_OVERLAP, i + 1);
  }
  return out;
}
function ragMeta_(it, o) {
  o = o || {};
  return { id: it.id, title: o.title || it.name || '', date: o.issueDate || it.date || '',
           orderNo: o.omNo || it.orderNo || '', category: it.category || '', blogUrl: o.blogUrl || '' };
}
function ragText_(it, o, cached) {
  return (o && o.text) ? String(o.text) : String(cached || '');
}
function ragHeader_(m) {
  return 'Title: ' + m.title + '\nDepartment: ' + m.category + '\nDate: ' + m.date + '\nOrder No: ' + m.orderNo + '\n\n';
}
function ragHash_(s) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, s, Utilities.Charset.UTF_8)).slice(0, 12);
}
function ragFile_(create) {
  var root = extractDriveRoot_();
  var it = root ? root.getFilesByName(RAG_FILE) : DriveApp.getFilesByName(RAG_FILE);
  if (it.hasNext()) return it.next();
  return create ? createOwned_(root, RAG_FILE, '{}', 'application/json') : null;
}
function ragLoad_() {
  var st = null;
  try { var f = ragFile_(false); if (f) st = JSON.parse(f.getBlob().getDataAsString() || '{}'); } catch (e) {}
  if (!st || st.dim !== RAG_DIM) st = { v: 1, dim: RAG_DIM, posts: {} };
  try { var em = gemEmbedModel_(); if (st.model && st.model !== em) st = { v: 1, dim: RAG_DIM, posts: {} }; st.model = em; } catch (eM) {}
  if (!st.posts) st.posts = {};
  return st;
}
function ragSave_(st) {
  st.updated = new Date().toISOString();
  ragFile_(true).setContent(JSON.stringify(st));
}

// Time-budgeted and resumable: embeds new/changed posts, drops deleted ones,
// then re-schedules itself until nothing is left.
// Free tier: 1,000 embedding requests a day (one per chunk), 100 a minute and
// 30k tokens a minute. So: 6 requests every 6.5 s (well under both per-minute
// limits); every vector that comes back is kept even when others in the same
// call were refused; and when the DAILY limit is hit the build waits for
// Google's reset (midnight Pacific) instead of retrying every few minutes.
// Coverage first: every post gets its opening chunk (title, order no, subject)
// before any post gets its remaining chunks.
var RAG_FIRST = 1, RAG_PAR = 6, RAG_GAP = 6500;
function ragEmbedSome_(inputs) {
  var model = gemEmbedModel_(), key = gemKey_();
  var out = new Array(inputs.length), res = { vecs: out, rate: false, daily: false, err: '' };
  for (var i = 0; i < inputs.length; i += RAG_PAR) {
    var wait = RAG_GAP - (Date.now() - (ragEmbedSome_.last || 0));
    if (ragEmbedSome_.last && wait > 0) Utilities.sleep(wait);
    ragEmbedSome_.last = Date.now();
    var reqs = inputs.slice(i, i + RAG_PAR).map(function (t) {
      return { url: 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':embedContent',
        method: 'post', contentType: 'application/json', headers: { 'x-goog-api-key': key }, muteHttpExceptions: true,
        payload: JSON.stringify({ model: 'models/' + model, content: { parts: [{ text: String(t || ' ').slice(0, 6000) }] },
          taskType: 'RETRIEVAL_DOCUMENT', outputDimensionality: RAG_DIM }) };
    });
    var rs = UrlFetchApp.fetchAll(reqs);
    for (var j = 0; j < rs.length; j++) {
      var code = rs[j].getResponseCode(), body = rs[j].getContentText();
      if (code === 200) { var d = JSON.parse(body); out[i + j] = ragNorm_((d.embedding && d.embedding.values) || []); continue; }
      if (code === 429 || code === 503) { res.rate = true; if (/PerDay/i.test(body)) res.daily = true; }
      else { if (code === 404) props().deleteProperty('GEMINI_EMBED_AUTO'); res.err = 'Embedding failed (' + code + ', ' + model + '): ' + body.slice(0, 300); }
    }
    if (res.rate || res.err) break;
  }
  return res;
}
function ragBytes_(vecs) {
  var bytes = [];
  vecs.forEach(function (v) { for (var i = 0; i < RAG_DIM; i++) { var q = Math.round((v[i] || 0) * 127); bytes.push(q > 127 ? 127 : (q < -127 ? -127 : q)); } });
  return bytes;
}
// Milliseconds until the Gemini daily quota resets (midnight Pacific) + 5 min.
function ragUntilReset_() {
  var t = Utilities.formatDate(new Date(), 'America/Los_Angeles', 'H:m:s').split(':');
  var past = ((+t[0]) * 3600 + (+t[1]) * 60 + (+t[2])) * 1000;
  return 86400000 - past + 5 * 60000;
}
function ragSchedule_(ms) {
  try {
    ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'ragBuild') ScriptApp.deleteTrigger(t); });
    ScriptApp.newTrigger('ragBuild').timeBased().after(Math.max(60000, ms)).create();
  } catch (e) {}
}
function ragBuild() {
  var start = Date.now(), BUDGET = 270000;
  // Its own run marker, not the script-wide lock: saves and the backfill hold
  // that lock too, and sharing it kept the build from ever starting.
  var pr = props(), running = +(pr.getProperty('RAG_RUNNING') || 0);
  if (running && Date.now() - running < 330000) {
    return { ok: true, running: true, note: 'A build run is in progress. Check ?rag=status in a few minutes.' };
  }
  var qUntil = +(pr.getProperty('RAG_QUOTA_UNTIL') || 0);
  if (qUntil && Date.now() < qUntil) {
    ragSchedule_(qUntil - Date.now());
    return { ok: true, waiting: true, note: 'Daily Gemini embedding limit reached. The build continues after ' + new Date(qUntil).toString() };
  }
  pr.setProperty('RAG_RUNNING', String(Date.now()));
  var chunksDone = 0, postsTouched = 0, remaining = 0, rate = false, daily = false, err = '', st = null, total = 0;
  try {
    gemKey_();
    st = ragLoad_();
    var items = indexPayload_().items || [], cache = getTextCache(), ov = getOverrides();
    total = items.length;
    var live = {}, fresh = [], deeper = [];
    items.forEach(function (it) {
      live[it.id] = 1;
      var m = ragMeta_(it, ov[it.id]), text = ragText_(it, ov[it.id], cache[it.id]);
      var head = ragHeader_(m), h = ragHash_(head + text);
      var p0 = st.posts[it.id];
      if (p0 && p0.h === h && (p0.t || p0.n) <= p0.n) return;
      var ch = ragChunks_(text); if (!ch.length) ch = [''];
      var d = { id: it.id, h: h, head: head, ch: ch, p0: p0 };
      if (!p0 || p0.h !== h) fresh.push(d); else deeper.push(d);
    });
    Object.keys(st.posts).forEach(function (id) { if (!live[id]) delete st.posts[id]; });
    var jobs = fresh.map(function (d) { return { d: d, from: 0, to: Math.min(RAG_FIRST, d.ch.length), reset: true }; })
      .concat(deeper.map(function (d) { return { d: d, from: d.p0.n, to: d.ch.length, reset: false }; }));
    var ji = 0, sinceSave = 0;
    while (ji < jobs.length && Date.now() - start < BUDGET) {
      var grp = [], inputs = [];
      while (ji < jobs.length && inputs.length < 12) {
        var jb = jobs[ji];
        if (inputs.length && inputs.length + (jb.to - jb.from) > 12) break;
        grp.push(jb);
        for (var k = jb.from; k < jb.to; k++) inputs.push(jb.d.head + jb.d.ch[k]);
        ji++;
      }
      var r = ragEmbedSome_(inputs), at = 0;
      grp.forEach(function (jb) {
        var cnt = jb.to - jb.from, vs = r.vecs.slice(at, at + cnt); at += cnt;
        var ok = 0; while (ok < vs.length && vs[ok]) ok++;   // the leading run that came back
        if (!ok) return;
        var bytes = ragBytes_(vs.slice(0, ok));
        if (jb.reset) st.posts[jb.d.id] = { h: jb.d.h, n: ok, t: jb.d.ch.length, v: Utilities.base64Encode(bytes) };
        else {
          var old = Utilities.base64Decode(jb.d.p0.v || ''), all = [];
          for (var q = 0; q < old.length; q++) all.push(old[q]);
          st.posts[jb.d.id] = { h: jb.d.h, n: jb.d.p0.n + ok, t: jb.d.ch.length, v: Utilities.base64Encode(all.concat(bytes)) };
        }
        chunksDone += ok; postsTouched++;
      });
      if (++sinceSave >= 5) { ragSave_(st); sinceSave = 0; }
      if (r.err) { err = r.err; break; }
      if (r.daily) { daily = true; break; }
      if (r.rate) { rate = true; if (Date.now() - start > BUDGET - 40000) break; Utilities.sleep(30000); }
    }
    fresh.concat(deeper).forEach(function (d) { var p = st.posts[d.id]; if (!p || p.h !== d.h || p.n < (p.t || p.n)) remaining++; });
    ragSave_(st);
  } catch (e2) { err = String(e2.message || e2); }
  finally { try { pr.deleteProperty('RAG_RUNNING'); } catch (eP) {} }
  var wait = 0;
  if (daily) { wait = ragUntilReset_(); pr.setProperty('RAG_QUOTA_UNTIL', String(Date.now() + wait)); }
  else pr.deleteProperty('RAG_QUOTA_UNTIL');
  if (remaining > 0 && !/API_KEY|not set|invalid/i.test(err)) ragSchedule_(daily ? wait : (rate ? 3 : 1) * 60000);
  else { try { ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'ragBuild') ScriptApp.deleteTrigger(t); }); } catch (eT) {} }
  var out = { ok: !err, at: new Date().toISOString(), chunksThisRun: chunksDone, postsThisRun: postsTouched, remaining: remaining, totalPosts: total,
    indexed: st ? Object.keys(st.posts).length : 0, rateLimited: rate, dailyLimitReached: daily,
    resumesAt: daily ? new Date(Date.now() + wait).toString() : '', error: err, continuing: remaining > 0 };
  try { pr.setProperty('RAG_LAST', JSON.stringify(out)); } catch (eL) {}
  return out;
}
function ragStatus_() {
  var st = ragLoad_(), n = 0, full = 0, chunks = 0;
  Object.keys(st.posts).forEach(function (k) { var p = st.posts[k]; n++; chunks += p.n || 0; if ((p.n || 0) >= (p.t || p.n || 0)) full++; });
  var total = 0; try { total = (indexPayload_().items || []).length; } catch (e) {}
  var pr = props(), last = null; try { last = JSON.parse(pr.getProperty('RAG_LAST') || 'null'); } catch (eL) {}
  var qu = +(pr.getProperty('RAG_QUOTA_UNTIL') || 0);
  return { ok: true, keySet: !!pr.getProperty('GEMINI_API_KEY'), indexedPosts: n, fullyIndexed: full, totalPosts: total,
           chunks: chunks, updated: st.updated || '',
           running: ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'ragBuild'; }),
           waitingForDailyLimitUntil: qu > Date.now() ? new Date(qu).toString() : '', lastRun: last };
}

// DakSi's order: the model that last answered quickly, then this key's own
// "lite" models (fastest), then the other flash models. Only names the key
// really has are tried, so no time is lost on retired models. List kept 12 h.
function gemFastModels_() {
  var pr = props(), sc = CacheService.getScriptCache(), list = null;
  try { list = JSON.parse(sc.get('gem_models') || 'null'); } catch (e0) {}
  if (!list || !list.length) { list = gemFlashModels_(); if (list.length) { try { sc.put('gem_models', JSON.stringify(list), 43200); } catch (e1) {} } }
  var lite = list.filter(function (n) { return /lite/i.test(n); }), rest = list.filter(function (n) { return !/lite/i.test(n); });
  var out = [pr.getProperty('DAKSI_MODEL'), pr.getProperty('DAKSI_MODEL_OK')].concat(lite).concat(rest);
  if (!list.length) out.push('gemini-flash-lite-latest', 'gemini-flash-latest');
  var seen = {}; return out.filter(function (n) { if (!n || seen[n]) return false; seen[n] = 1; return true; });
}
// Flash models this key can use, newest first, from Google's model list
// (model names change as Google releases new versions; old ones get retired).
function gemFlashModels_() {
  try {
    var r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000', {
      headers: { 'x-goog-api-key': gemKey_() }, muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) return [];
    var ms = (JSON.parse(r.getContentText()).models || []).filter(function (m) {
      var n = String(m.name || '');
      return (m.supportedGenerationMethods || []).indexOf('generateContent') >= 0 && /flash/i.test(n) &&
        !/image|tts|audio|live|embedding|8b|robotics|computer/i.test(n);
    }).map(function (m) { return String(m.name).replace(/^models\//, ''); });
    var rank = function (n) {
      var v = parseFloat((/(\d+(?:\.\d+)?)/.exec(n) || [0, 0])[1]) || 0;
      return v * 10 - (/lite/.test(n) ? 3 : 0) - (/preview|exp/.test(n) ? 1 : 0) + (/latest/.test(n) ? 0.5 : 0);
    };
    ms.sort(function (x, y) { return rank(y) - rank(x); });
    return ms;
  } catch (e) { return []; }
}

// Summary of one post, written by Gemini the way DakSi reads a ruling: the
// whole order is read, not a few picked sentences. Cached in Drive per text
// version, so each post is summarised once until its text changes.
var POST_SUM_V = 2;
function postSummary_(id, clientText, fresh) {
  var text = String(clientText || '');
  if (text.replace(/\s+/g, '').length < 80) {
    try { var o = getOverrides()[id]; if (o && o.text) text = o.text; } catch (e0) {}
    if (text.replace(/\s+/g, '').length < 80) { try { var tc = getTextCache()[id]; if (tc) text = typeof tc === 'string' ? tc : (tc.text || ''); } catch (e1) {} }
    if (text.replace(/\s+/g, '').length < 80) { try { var ex = extractText(id); text = (ex && ex.text) || ''; } catch (e2) {} }
  }
  text = text.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/[ \t]+/g, ' ').trim();
  if (text.length < 80) return { ok: false, error: 'This post has no text to summarise.' };
  text = text.slice(0, 14000);
  var h = Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, POST_SUM_V + '|' + text, Utilities.Charset.UTF_8));
  var fo = null, name = id + '.summary.json';
  try { fo = docCacheFolder_(); } catch (eF) {}
  if (fo && !fresh) {
    try { var it = fo.getFilesByName(name); if (it.hasNext()) { var d = JSON.parse(it.next().getBlob().getDataAsString() || 'null'); if (d && d.h === h && d.summary) return { ok: true, summary: d.summary, cached: true }; } } catch (eC) {}
  }
  try { gemKey_(); } catch (eK) { return { ok: false, error: 'The AI summary is not set up yet.' }; }
  var sys = 'You summarise Government of India, Department of Posts orders, circulars and office memoranda for postal staff. ' +
    'Read the WHOLE document, including annexures and tables, before writing. ' +
    'Write in formal English. Start with one short paragraph (1–2 sentences) saying what the order is about and what it decides. ' +
    'Then give the key points as lines that start with "- ": what is directed, who it applies to, rates, amounts and limits (exact figures), conditions and documents required, procedure and timelines, the effective date, and any earlier order it modifies, supersedes or refers to (with its number and date). ' +
    'Leave out the letterhead, addresses, the "To" list, copy-to lists and signatures. ' +
    'Use only facts in the document; never invent figures, dates or references. Plain text only: no markdown, no headings, no bold markers; the only symbol allowed is the leading "- ". At most 6 points, each one sentence.';
  var g = gemRun_({ systemInstruction: { parts: [{ text: sys }] }, contents: [{ role: 'user', parts: [{ text: text }] }], generationConfig: { temperature: 0.1, maxOutputTokens: 900 } }, { fast: true, maxTries: 3, budgetMs: 24000 });
  if (g.error) return { ok: false, error: g.error };
  var summary = String(g.text || '').replace(/\*\*/g, '').replace(/^#+\s*/gm, '').replace(/^\s*[\*•]\s+/gm, '- ').trim();
  if (!summary) return { ok: false, error: 'No summary came back.' };
  if (fo) { try { var data = JSON.stringify({ h: h, at: Date.now(), summary: summary }); var it2 = fo.getFilesByName(name); if (it2.hasNext()) it2.next().setContent(data); else fo.createFile(name, data, 'application/json'); } catch (eS) {} }
  return { ok: true, summary: summary };
}

// The rows are cached for 10 minutes in the script cache (split into chunks
// under its 100 KB-per-key limit), so the blog's Summary opens at once instead
// of re-reading the index and every correction on each visit. Saving an edit,
// or a new index, clears it (summaryCacheClear_).
function summaryCacheGet_() {
  try {
    var c = CacheService.getScriptCache(), n = parseInt(c.get('sumrows_n') || '0', 10);
    if (!n) return null;
    var keys = []; for (var i = 0; i < n; i++) keys.push('sumrows_' + i);
    var got = c.getAll(keys), s = '';
    for (var j = 0; j < n; j++) { if (got['sumrows_' + j] == null) return null; s += got['sumrows_' + j]; }
    return JSON.parse(s);
  } catch (e) { return null; }
}
function summaryCachePut_(obj) {
  try {
    var c = CacheService.getScriptCache(), s = JSON.stringify(obj), size = 90000, put = {}, n = Math.ceil(s.length / size);
    for (var i = 0; i < n; i++) put['sumrows_' + i] = s.slice(i * size, (i + 1) * size);
    put['sumrows_n'] = String(n);
    c.putAll(put, 600);
  } catch (e) {}
}
function summaryCacheClear_() {
  try { var c = CacheService.getScriptCache(), n = parseInt(c.get('sumrows_n') || '0', 10), k = ['sumrows_n']; for (var i = 0; i < n; i++) k.push('sumrows_' + i); c.removeAll(k); } catch (e) {}
}
function summaryRows_() {
  var hit = summaryCacheGet_();
  if (hit && hit.rows && hit.rows.length) return hit;
  var res = summaryRowsBuild_();
  if (res.rows && res.rows.length) summaryCachePut_(res);
  return res;
}
function summaryRowsBuild_() {
  var items = [];
  try { items = indexPayload_().items || []; } catch (eI) {}
  // A rebuild that came back empty or timed out must not show 0 rulings: the
  // last saved index is used instead.
  if (!items.length) { try { items = (JSON.parse(readIndexCache() || 'null') || {}).items || []; } catch (eR) {} }
  if (!items.length) { try { items = (JSON.parse(indexCacheFile().getBlob().getDataAsString() || 'null') || {}).items || []; } catch (eR2) {} }
  if (!items.length) { try { items = buildIndex().items || []; } catch (eR3) {} }
  var ov = getOverrides(), hid = getHidden();
  var rows = [];
  items.forEach(function (it) {
    if (hid.indexOf(it.id) >= 0) return;
    var o = ov[it.id] || {};
    var sum = String(o.summary || '').trim();
    if (!sum && o.summaryHtml) sum = String(o.summaryHtml).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (sum.length > 240) sum = sum.slice(0, 237) + '…';
    var depts = [it.category].concat((o.depts || []).filter(function (x) { return x && x !== it.category; }));
    rows.push({ id: it.id, t: o.title || String(it.name || '').replace(/\.[a-z0-9]+$/i, ''), om: o.omNo || it.orderNo || '',
      d: o.issueDate || it.date || '', e: o.effective || '', s: o.status || 'Active', c: depts.join(', '), m: sum, b: o.blogUrl || '' });
  });
  return { ok: true, rows: rows, at: Date.now() };
}

function omSummary_(body) {
  var om = String(body.omNo || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (om.length < 3) return { ok: false, error: 'Enter the OM No. first.' };
  try { gemKey_(); } catch (e0) { return { ok: false, error: 'The AI summary is not set up yet.' }; }
  var items = indexPayload_().items || [], cache = getTextCache(), ov = getOverrides();
  var hits = [];
  items.forEach(function (it) {
    var o = ov[it.id] || {}, m = ragMeta_(it, o);
    var own = String(o.omNo || m.orderNo || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    var text = ragText_(it, o, cache[it.id]) || '';
    var head = String(text).slice(0, 3000).toLowerCase().replace(/[^a-z0-9]/g, '');
    if (own === om || (own.indexOf(om) >= 0 && om.length >= 6) || head.indexOf(om) >= 0 || it.id === body.id)
      hits.push({ id: it.id, title: m.title, date: m.date, text: text, mine: it.id === body.id, exact: own === om });
  });
  hits.sort(function (a, b) { return (b.mine - a.mine) || (b.exact - a.exact); });
  hits = hits.slice(0, 6);
  if (!hits.length || !hits.some(function (h) { return h.text; })) return { ok: false, error: 'No post with this OM No. has text to summarise.' };
  var ctx = hits.map(function (h, i) { return '[' + (i + 1) + '] ' + h.title + (h.date ? ' (' + h.date + ')' : '') + '\n' + String(h.text).slice(0, hits.length > 3 ? 9000 : 15000); }).join('\n\n---\n\n');
  var sys = 'You summarise Government of India, Department of Posts orders for staff. All the documents below carry the same OM No. ' + body.omNo + '. ' +
    'Write one clear factual summary of that order in formal English: what it directs, who it applies to, rates, amounts, conditions, the effective date, and any earlier order it modifies or supersedes. ' +
    'Use 1 short opening paragraph, then "- " bullet lines for the key points. Plain text only, no markdown symbols other than the leading "- ". Never invent figures or references.';
  var g = gemRun_({ systemInstruction: { parts: [{ text: sys }] }, contents: [{ role: 'user', parts: [{ text: ctx }] }], generationConfig: { temperature: 0.2 } });
  if (g.error) return { ok: false, error: g.error };
  return { ok: true, summary: String(g.text || '').trim(), count: hits.length, titles: hits.map(function (h) { return h.title; }) };
}

function gemGenerate_(system, contents) {
  var payload = {
    systemInstruction: { parts: [{ text: system }] }, contents: contents,
    generationConfig: { temperature: 0.2, thinkingConfig: { thinkingBudget: 0 }, maxOutputTokens: 1500, responseMimeType: 'application/json',
      responseSchema: { type: 'OBJECT', properties: {
        answer: { type: 'STRING' },
        sections: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
          heading: { type: 'STRING' }, style: { type: 'STRING', enum: ['bullets', 'steps', 'text'] },
          items: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['heading', 'style', 'items'] } },
        quotes: { type: 'ARRAY', items: { type: 'OBJECT', properties: { source: { type: 'INTEGER' }, text: { type: 'STRING' } }, required: ['source', 'text'] } },
        used: { type: 'ARRAY', items: { type: 'INTEGER' } },
        covered: { type: 'BOOLEAN' } }, required: ['answer'] } } };
  var g = gemRun_(payload, { fast: true, budgetMs: 12000, maxTries: 5 });
  if (g.error) return { error: g.error };
  try { var pj = JSON.parse(g.text); pj.model = g.model; return pj; } catch (e) { return { answer: g.text, model: g.model }; }
}
// One generateContent call on the first model that works; returns {text} or {error}.
var _gemLog = [], _askCtx = null;
// When every model answers "overloaded", wait and run the whole round again
// (up to 3 more times) while there is time, before giving up. Quick DakSi
// answers are not retried this way.
function gemRun_(payload, opts) {
  opts = opts || {};
  var t0 = Date.now(), r = gemRunOnce_(payload, opts);
  if (opts.fast) return r;
  var waits = [20000, 40000, 60000];
  for (var k = 0; k < waits.length && r && r.error && /overloaded right now/.test(r.error); k++) {
    if (Date.now() - t0 + waits[k] > 150000) break;
    Utilities.sleep(waits[k]);
    r = gemRunOnce_(payload, opts);
  }
  return r;
}
function gemRunOnce_(payload, opts) {
  opts = opts || {}; _gemLog = [];
  var t0 = Date.now(), maxTries = opts.maxTries || 12, budget = opts.budgetMs || 0;
  var pr = props();
  var models = [pr.getProperty('GEMINI_MODEL'), pr.getProperty('GEMINI_MODEL_OK'), 'gemini-flash-latest'];
  // Fast mode (DakSi): each lighter model has its own free-tier quota, so they
  // are tried in turn rather than waiting on a busy one.
  if (opts.fast) models = gemFastModels_();
  var fks = opts.fast ? gemKeys_() : [], fki = fks.length ? Math.floor(Math.random() * fks.length) : 0, fk429 = 0;
  var listed = false;
  var tried = {}, errs = [], tcSet = {};
  var nTried = 0, busy429 = 0, busy503 = {};
  // 503/500/504 = Google's servers are overloaded for that model. It is not a
  // key limit, so a spare key does not help; the same model is retried after a
  // short pause, then lighter / older models (served from separate capacity).
  var LIGHT = ['gemini-2.5-flash', 'gemini-flash-lite-latest', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'];
  for (var i = 0; i < models.length && i < 40; i++) {
    if (nTried >= maxTries || (budget && Date.now() - t0 > budget)) break;
    var mdl = models[i];
    if (!mdl || tried[mdl]) { if (i === models.length - 1 && !listed) { listed = true; models = models.concat(gemFlashModels_()); } continue; }
    tried[mdl] = 1; nTried++;
    // Gemini 3 models take a thinking level (minimal = fastest); older ones a zero budget.
    if (opts.fast && payload.generationConfig && !tcSet[mdl]) { tcSet[mdl] = 1; payload.generationConfig.thinkingConfig = /gemini-3/i.test(mdl) ? { thinkingLevel: 'minimal' } : { thinkingBudget: 0 }; }
    var r, ft0 = Date.now();
    if (opts.fast && _askCtx) { _gemLog.push(mdl + ' sent'); _askCtx.TM.gem = _gemLog.join(' | '); askMark_(_askCtx.T0, _askCtx.q, _askCtx.TM, 'waiting for ' + mdl); _gemLog.pop(); }
    try {
      r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + mdl + ':generateContent', {
        method: 'post', contentType: 'application/json', headers: { 'x-goog-api-key': fks.length ? fks[fki % fks.length] : gemKey_() },
        payload: JSON.stringify(payload), muteHttpExceptions: true });
    } catch (eF) { errs.push(mdl + ' (' + String(eF.message || eF).slice(0, 60) + ')'); continue; }
    var code = r.getResponseCode(), body = r.getContentText();
    _gemLog.push(mdl.replace('gemini-', '') + ' ' + code + ' ' + (Date.now() - ft0) + 'ms');
    // A model that must "think" rejects thinkingBudget 0: retry it without.
    if (code === 400 && /thinking/i.test(body) && payload.generationConfig && payload.generationConfig.thinkingConfig) {
      var tcf = payload.generationConfig.thinkingConfig;
      if (tcf.thinkingLevel === 'minimal') payload.generationConfig.thinkingConfig = { thinkingLevel: 'low' };
      else if ('thinkingBudget' in tcf && /gemini-3/i.test(mdl)) payload.generationConfig.thinkingConfig = { thinkingLevel: 'low' };
      else delete payload.generationConfig.thinkingConfig;
      delete tried[mdl]; nTried--; i--; continue;
    }
    if (code === 200) {
      if (opts.fast) { if (pr.getProperty('DAKSI_MODEL_OK') !== mdl) pr.setProperty('DAKSI_MODEL_OK', mdl); }
      else if (pr.getProperty('GEMINI_MODEL_OK') !== mdl) pr.setProperty('GEMINI_MODEL_OK', mdl);
      var d = JSON.parse(body);
      var parts = (((d.candidates || [])[0] || {}).content || {}).parts || [];
      var txt = parts.filter(function (p) { return !p.thought; }).map(function (p) { return p.text || ''; }).join('');
      return { text: txt, model: mdl, finish: ((d.candidates || [])[0] || {}).finishReason || '' };
    }
    if (code === 429 && opts.fast) {
      fk429++; fki++;
      if (fk429 < fks.length) { delete tried[mdl]; nTried--; i--; continue; }
      fk429 = 0; errs.push(mdl + ' (429)'); continue;
    }
    if (code === 429) {
      // Free-tier limit: try the spare key first, then wait the delay Google
      // asks for (capped) and try again, within the time allowed.
      busy429 = (busy429 || 0) + 1;
      var nKeys = gemKeys_().length;
      if (busy429 < nKeys + 3) {
        delete tried[mdl]; nTried--;
        if (busy429 >= nKeys || !gemNextKey_()) {
          var wait = 15000, rd = body.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/);
          if (rd) wait = Math.min(30000, Math.max(3000, Math.ceil(parseFloat(rd[1]) * 1000) + 1000));
          var left = (budget || 270000) - (Date.now() - t0);
          if (wait > left - 5000) return { error: 'Gemini is busy right now (free-tier limit). Please try again in a minute.' };
          Utilities.sleep(wait);
        }
        i--; continue;
      }
      return { error: 'Gemini is busy right now (free-tier limit). Please try again in a minute.' + (nKeys < 2 ? ' Adding a spare key (GEMINI_API_KEY_2) in Script properties avoids this.' : '') };
    }
    if ((code === 503 || code === 500 || code === 504) && opts.fast) { errs.push(mdl + ' (' + code + ')'); continue; }
    if (code === 503 || code === 500 || code === 504) {
      busy503[mdl] = (busy503[mdl] || 0) + 1;
      var bLeft = (budget || 270000) - (Date.now() - t0);
      if (busy503[mdl] <= 2 && bLeft > 15000) {
        Utilities.sleep(busy503[mdl] === 1 ? 2000 : 5000);
        delete tried[mdl]; nTried--; i--; continue;
      }
      errs.push(mdl + ' (' + code + ')');
      if (!listed) { listed = true; models = models.concat(gemFlashModels_()); }
      LIGHT.forEach(function (n) { if (!tried[n] && models.indexOf(n, i + 1) < 0) models.push(n); });
      continue;
    }
    errs.push(mdl + ' (' + code + ')');
    if (pr.getProperty('GEMINI_MODEL_OK') === mdl) pr.deleteProperty('GEMINI_MODEL_OK');
    // Google's error names the replacement ("… use models/gemini-…"): try it next.
    var sug = body.match(/models\/(gemini-[\w.\-]+)/g) || [];
    sug.forEach(function (x) { var n = x.replace(/^models\//, '').replace(/[.\-]+$/, ''); if (!tried[n]) models.splice(i + 1, 0, n); });
    if (i === models.length - 1 && !listed) { listed = true; models = models.concat(gemFlashModels_()); }
  }
  var allBusy = errs.length && errs.every(function (e) { return /\((503|500|504)\)/.test(e); });
  if (allBusy) return { error: 'Google\'s Gemini servers are overloaded right now (all models busy). This is on Google\'s side, not a key limit. Please try again in a few minutes.' };
  return { error: (errs.length ? 'Gemini did not answer. Tried: ' + errs.join(', ') : 'Gemini took too long to answer.') + ' Please try again in a minute.' };
}

var RAG_SYSTEM = [
  'You are DakSi, the Postal Rulings assistant. You answer questions about Government of India, Department of Posts rulings, orders, circulars and office memoranda (O.M.s), using ONLY the numbered sources given with the question.',
  'Reply in the language of the user\'s latest question: English, Telugu or Hindi.',
  'Structure the reply for easy reading. "answer": the direct answer in 1-3 plain sentences. "sections": 1-3 short sections with a clear heading (for example "Entitlement", "Rates", "Conditions", "Procedure", "Later changes"); style "bullets" for a list of points, "steps" for an ordered procedure, "text" for one short paragraph. Each item is one complete point. No markdown symbols (no **, #, or leading dashes).',
  'Be detailed and accurate. State rules, conditions, rates, amounts, dates and order numbers exactly as the sources give them, and cite sources inline as [1], [2] at the end of the sentence or point they support.',
  'In "quotes", copy the most relevant sentences word for word from the sources (keep their original language, do not translate them): at most 2 quotes, each under 50 words, each with its source number.',
  'If a later order modifies or supersedes an earlier one, say so.',
  'If the sources do not answer the question, say that the rulings found do not cover it and suggest search words. Never invent rules, figures or order references.',
  '"used" lists the source numbers you relied on.',
  'Sources headed "Admin answer" were written by the administrator to teach you the correct answer. When one fits the question, base the answer on it first and cite it like any other source.',
  'Sources marked "Ruling attached by the administrator" belong to that verified answer. Analyse them in full and give a detailed reply from them: use up to 5 sections, cover every relevant rule, rate, condition, exception, procedure step and later change they contain, cite them inline, and quote their key sentences.',
  'Sources headed "Web source" are copied from an official public website (for example the CGHS list of empanelled hospitals, wellness centres and package rates). Use them like rulings: give hospital names, addresses, phone numbers, accreditation (NABH/NABL), specialities and rates exactly as listed, cite them inline, and mention the "as on" date the list shows. Do not add hospitals or rates that are not in the sources.',
  '"covered": true when the sources answer the question, false when they do not.'
].join('\n');

// Read-only copies for answering, kept in the script cache (Drive reads take
// seconds). Saves never use these, so no edit can be overwritten by them.
var _askC = {};
function askCached_(key, ttl, load) {
  if (_askC[key]) return _askC[key];
  var sc = CacheService.getScriptCache(), big = null;
  try { big = sc.get('ask_' + key + '_big'); } catch (e0) {}
  var raw = big ? null : bigCacheGet_('ask_' + key), v = null;
  if (raw) { try { v = JSON.parse(raw); } catch (e) { v = null; } }
  if (!v) {
    v = load();
    // Too large for the script cache (over ~8 MB): note it once so later questions skip the attempt.
    if (!big) { try { var s = JSON.stringify(v); if (s.length > 8000000) sc.put('ask_' + key + '_big', '1', 21600); else bigCachePut_('ask_' + key, s, ttl); } catch (e2) {} }
  }
  return (_askC[key] = v);
}
// Bumped whenever the way answers are built changes, so older saved answers are not reused.
var ASK_CODE_V = 'v291';
// Same question again (no earlier chat): the answer is reused for 3 hours.
function askKey_(q) {
  var n = String(q || '').toLowerCase().replace(/[^\w\u0900-\u0DFF]+/g, ' ').trim();
  return 'ans_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, n + '|' + ASK_CODE_V + '|' + (props().getProperty('ANS_VER') || ''))).slice(0, 22);
}
function ragAsk_(body) {
  var q0 = String((body && body.question) || '').trim().slice(0, 1200);
  var noHist = !((body && body.history) || []).some(function (h) { return h && h.role === 'user'; });
  if (q0 && noHist) {
    try { var hitA = CacheService.getScriptCache().get(askKey_(q0)); if (hitA) { var ca = JSON.parse(hitA); ca.cached = true; return ca; } } catch (eA) {}
  }
  var res;
  try { res = ragAskRun_(body); }
  catch (eRun) {
    // Record the real cause (readable at ?rag=timing&pin=) and show it instead of a bare "retry".
    var msg = String((eRun && eRun.message) || eRun).slice(0, 160);
    try { askMark_(Date.now(), q0, { err: 'EXCEPTION: ' + msg, at: String(eRun && eRun.stack || '').split('\n').slice(0, 3).join(' | ').slice(0, 300) }, 'crashed'); } catch (eM) {}
    return { ok: false, error: 'DakSi hit a problem on the server (' + msg + '). Please try again; if it repeats, send this message to the administrator.' };
  }
  if (q0 && noHist && res && res.ok && res.covered !== false && !res.busy) {
    try { var sres = JSON.stringify(res); if (sres.length < 95000) CacheService.getScriptCache().put(askKey_(q0), sres, 10800); } catch (eP) {}
  }
  return res;
}
// Writes this question's timings so far (even if it never finishes, the last
// step reached shows where it stalled). Read with ?rag=timing&pin=.
function askMark_(id, q, TM, stage) {
  try {
    var pr = props(), tl = JSON.parse(pr.getProperty('ASK_TIMING') || '[]');
    var e = { id: id, at: new Date().toISOString(), q: q.slice(0, 50), stage: stage, ms: TM };
    if (tl.length && tl[0].id === id) tl[0] = e; else tl.unshift(e);
    pr.setProperty('ASK_TIMING', JSON.stringify(tl.slice(0, 8)));
  } catch (e0) {}
}
// ── Answers without AI ────────────────────────────────────────────────
// The reply is made from the sentences of the best-matching rulings and web
// pages: the sentences that carry the most words of the question, each cited to
// its source. No model is called, so there is no quota to run out. Answers only
// when one sentence carries at least half of the question's words.
function extractiveAnswer_(q, ctx, sources, tokens) {
  var terms = (tokens || []).filter(function (t) { return t && t.length > 1; });
  var nT = Math.max(1, terms.length), seen = {}, cands = [];
  (ctx || []).forEach(function (entry) {
    var s0 = String(entry || ''), mm = s0.match(/^\[(\d+)\]/);
    if (!mm) return;
    var n = +mm[1], src = sources[n - 1] || {}, title = String(src.title || '').toLowerCase();
    // Exam papers pose questions rather than rulings: they are used only when no
    // circular or ruling sentence matches the question at least half-way.
    var exam = /exam(ination)?\s+papers?|question\s+papers?|accountants?\s+exam/i.test(String(src.title || '') + ' ' + String(src.category || ''));
    var cut = s0.indexOf('\n\n');
    var body = cut >= 0 ? s0.slice(cut + 2) : s0.slice(s0.indexOf('\n') + 1);
    body.replace(/\s+/g, ' ').split(/(?<=[.;:?])\s+/).forEach(function (sent) {
      var t = sent.trim();
      // A question copied from a ruling's FAQ ("Whether ... ?") is not an answer.
      if (t.length < 20 || /\?\s*$/.test(t)) return;
      // Mostly figures (a table of numbers and codes) is not an answer.
      var words = t.split(/\s+/), wordsLetters = words.filter(function (x) { return /[A-Za-z]{3,}/.test(x); }).length;
      if (wordsLetters < words.length * 0.4) return;
      var low = t.toLowerCase(), hit = 0, th = 0, at = -1;
      terms.forEach(function (w) {
        var m0 = termAt_(low, w, 0);
        if (m0) { hit++; if (at < 0 || m0.index < at) at = m0.index; }
        if (termAt_(title, w, 0)) th++;
      });
      if (!hit) return;
      // Matched on the whole sentence; a long one is shown as a window around its first match.
      if (t.length > 500) {
        var a0 = Math.max(0, at - 150), b0 = Math.min(t.length, a0 + 480);
        t = (a0 > 0 ? '…' : '') + t.slice(a0, b0) + (b0 < t.length ? '…' : '');
      }
      var key = t.slice(0, 120);
      if (seen[key]) return;
      seen[key] = 1;
      cands.push({ n: n, text: t, exam: exam, hit: hit, score: (hit + 0.1 * th) / nT });
    });
  });
  // Half-matching sentences only; circulars and rulings first, exam papers after.
  var strong = cands.filter(function (c) { return c.score >= 0.5; });
  // No sentence matches half the question: use the best partial matches, so a sourced
  // ruling still gives an answer instead of "do not cover this question".
  if (!strong.length) strong = cands.filter(function (c) { return c.score >= 0.25; });
  strong.sort(function (a, b) { return (a.exam - b.exam) || (b.score - a.score); });
  var top = strong.slice(0, 6);
  if (!top.length) {
    return { answer: 'The rulings found do not cover this question. Try different words, an order number or a date.',
             sections: [], quotes: [], used: [], covered: false, model: '' };
  }
  // Every ruling that has relevant sentences keeps up to two of them, even when they
  // fall below the top six: a table row or short clause that names the subject (for
  // example the rates for auto rickshaw in an order's table) is then not lost to a
  // longer passage from another ruling. Exam papers are not added this way.
  var taken = {};
  top.forEach(function (c) { taken[c.n] = (taken[c.n] || 0) + 1; });
  cands.filter(function (c) { return c.score >= 0.3 && c.hit >= 2 && !c.exam && top.indexOf(c) < 0; })
    .sort(function (a, b) { return b.score - a.score; })
    .forEach(function (c) { if ((taken[c.n] || 0) < 2) { top.push(c); taken[c.n] = (taken[c.n] || 0) + 1; } });
  var used = [];
  top.forEach(function (c) { if (used.indexOf(c.n) < 0) used.push(c.n); });
  return {
    answer: top[0].text + ' [' + top[0].n + ']',
    sections: [{ heading: 'What the circulars say', style: 'bullets',
                 items: top.map(function (c) { return c.text + ' [' + c.n + ']'; }) }],
    quotes: top.slice(0, 2).map(function (c) { return { source: c.n, text: c.text }; }),
    used: used, covered: true, model: ''
  };
}
function ragAskRun_(body) {
  var q = String((body && body.question) || '').trim().slice(0, 1200);
  if (!q) return { ok: false, error: 'Please type a question.' };
  var T0 = Date.now(), TM = {}; askMark_(T0, q, TM, 'started');
  try { var ks0 = gemKeys_(); if (ks0.length > 1) _gemKeyOv = ks0[Math.floor(Math.random() * ks0.length)]; } catch (eK0) {}
  var hist = ((body && body.history) || []).filter(function (h) { return h && h.text && (h.role === 'user' || h.role === 'model'); }).slice(-8);
  // CGHS hospitals in a named place: answered at once from the list.
  try {
    if (CGHS_Q.test(q)) { var cg0 = cghsAnswer_(q, meaningfulTokens_(q)); if (cg0 && cg0.place) return cghsReply_(cg0); }
  } catch (eC0) {}
  var prevUser = hist.filter(function (h) { return h.role === 'user'; }).slice(-2).map(function (h) { return String(h.text).slice(0, 400); }).join(' ');
  var st = askCached_('rag', 1800, function () { return ragLoad_(); }); TM.rag = Date.now() - T0;
  var items = (askCached_('idx', 900, function () { return indexPayload_(); }) || {}).items || []; TM.idx = Date.now() - T0;
  var cache = askCached_('txt', 900, function () { return getTextCache(); }); TM.txt = Date.now() - T0;
  var ov = askCached_('ov', 300, function () { return getOverrides(); });
  var hasVec = Object.keys(st.posts).length > 0;
  var dk = daksiLoad_(), wst = { sources: [] };
  try {
    var wi = JSON.parse(props().getProperty('WEB_INFO') || 'null');
    var ql0 = q.toLowerCase();
    var webRel = !wi ? true : (wi.n > 0 && (WEB_TOPIC.test(q) || String(wi.l || '').split(/\s+/).some(function (w) { return w.length > 3 && ql0.indexOf(w) >= 0; })));
    if (webRel) wst = webLoad_(true);
  } catch (eWi) {}
  var webVec = wst.sources.some(function (s) { return (s.n || 0) > 0; });
  // No AI: matching is by the words and phrases of the question (no embeddings).
  var qv = null, cv = null;
  TM.embed = Date.now() - T0; askMark_(T0, q, TM, 'embedded + web');
  var tokens = []; try { tokens = meaningfulTokens_((prevUser ? prevUser + ' ' : '') + q); } catch (eT) {}
  var special = (q.match(/\d[\d\/.\-]{3,}\d/g) || []).map(function (x) { return x.toLowerCase(); });
  var notesHit = daksiMatch_(dk.notes, qv, tokens), boost = {};
  notesHit.forEach(function (h) { (h.note.sources || []).forEach(function (s) { if (s && s.id) boost[s.id] = 1; }); });
  var webHits = [];
  try { webHits = webLive_(wst, tokens, q); } catch (eL) { webHits = []; }
  if (!webHits.length) { try { webHits = webMatch_(wst, qv, cv, tokens, q); webHits.forEach(function (h) { h.dump = true; }); } catch (eW) {} }
  TM.web = Date.now() - T0;
  if (!hasVec) qv = null;
  // Each question word is weighed by how rare it is across the rulings. A ruling
  // scores on how often it uses a word, relative to its length (BM25-style), so a
  // short ruling about the subject outranks a long one that mentions it in passing,
  // and common words such as "allowance" or "rules" no longer put every TA document
  // level.
  var nDocs = items.length || 1, df = {}, cand = [], totLen = 0;
  items.forEach(function (it) {
    var o = ov[it.id], m = ragMeta_(it, o), text = ragText_(it, o, cache[it.id]);
    var hay = (m.title + ' ' + m.orderNo + ' ' + m.category + ' ' + text).toLowerCase();
    var occ = tokens.map(function (t) { return Math.min(termCount_(hay, t), 200); });
    occ.forEach(function (n, k) { if (n) df[tokens[k]] = (df[tokens[k]] || 0) + 1; });
    var sp = 0; special.forEach(function (x) { if (hay.indexOf(x) >= 0) sp = 1; });
    totLen += hay.length;
    cand.push({ it: it, m: m, text: text, occ: occ, sp: sp, len: hay.length });
  });
  var avgLen = totLen / nDocs || 1, K1 = 1.2, B = 0.75;
  var wT = tokens.map(function (t) { return Math.log(1 + nDocs / (1 + (df[t] || 0))); });
  var wSum = wT.reduce(function (a, b) { return a + b; }, 0);
  var posts = [];
  cand.forEach(function (c) {
    var it = c.it, m = c.m, text = c.text, sp = c.sp;
    var kwS = 0;
    if (wSum > 0) c.occ.forEach(function (n, k) { if (n) kwS += wT[k] * (n * (K1 + 1)) / (n + K1 * (1 - B + B * c.len / avgLen)); });
    kwS = wSum > 0 ? kwS / (wSum * (K1 + 1)) : 0;
    var best = 0, bestK = 0, scores = null, pv = st.posts[it.id];
    if (qv && pv && pv.v) {
      var b = Utilities.base64Decode(pv.v); scores = [];
      for (var k = 0; k < (pv.n || 0); k++) {
        var s1 = 0, s2 = 0, off = k * RAG_DIM;
        for (var d = 0; d < RAG_DIM; d++) { var x = b[off + d]; s1 += x * qv[d]; if (cv) s2 += x * cv[d]; }
        var sc = Math.max(s1, cv ? s2 * 0.85 : 0) / 127;
        scores.push(sc); if (sc > best) { best = sc; bestK = k; }
      }
    }
    // Posts not embedded yet still compete, on their keyword match.
    var score = (qv && scores ? best + 0.12 * kwS : (qv ? 0.6 * kwS : 1.12 * kwS)) + 0.35 * sp + (boost[it.id] ? 0.6 : 0);
    if (score > 0) posts.push({ it: it, m: m, text: text, score: score, scores: scores, bestK: bestK });
  });
  posts.sort(function (a, b) { return b.score - a.score; });
  TM.score = Date.now() - T0; askMark_(T0, q, TM, 'ranked, asking Gemini');
  var ctx = [], sources = [];
  notesHit.forEach(function (h) {
    var n = sources.length + 1;
    sources.push({ n: n, note: true, title: 'DakSi verified answer', orderNo: '', date: '', category: '' });
    ctx.push('[' + n + '] Admin answer (verified by the administrator; keep its headings, bullets, numbered steps and quotes as your sections and quotes. "## " = section heading, "- " = bullet, "1. " = step, "> " = quote)\nQuestion: ' + h.note.q + '\nAnswer: ' + h.note.a);
  });
  // Rulings the admin attached to a matched taught answer are always included.
  var pinned = posts.filter(function (p) { return boost[p.it.id]; }).slice(0, 5);
  var rest = posts.filter(function (p) { return !boost[p.it.id]; });
  var chosen = pinned.concat(rest.slice(0, Math.max(notesHit.length ? 4 : 5, pinned.length + 2) - pinned.length));
  chosen.forEach(function (p, idx) {
    // The shared text cache can lack a file's text (it has been seen to split across
    // copies). The file's own extraction copy holds the full text: use it, so the
    // reply is built from the ruling instead of "(no text extracted)".
    if (!String(p.text || '').trim()) {
      try { var dcT = docCacheGet_(p.it.id); if (dcT && dcT.text) p.text = String(dcT.text); } catch (eDc) {}
    }
    var ch = ragChunks_(p.text), picks = [];
    if (p.scores) {
      picks = p.scores.map(function (s, k) { return { s: s, k: k }; }).sort(function (a, b) { return b.s - a.s; }).slice(0, idx < 2 ? 3 : 1).map(function (x) { return x.k; });
    } else {
      var hits = ch.map(function (c, k) { var lc = c.toLowerCase(), n = 0; tokens.forEach(function (t) { if (termAt_(lc, t, 0)) n++; }); return { n: n, k: k }; });
      picks = hits.sort(function (a, b) { return b.n - a.n; }).slice(0, 2).map(function (x) { return x.k; });
    }
    picks.sort(function (a, b) { return a - b; });
    var excerpt = picks.map(function (k) { return ch[k] || ''; }).filter(String).join('\n…\n');
    // Attached by the admin: send the whole ruling so DakSi can analyse it in full.
    var isPin = !!boost[p.it.id];
    if (isPin) excerpt = String(p.text || '').slice(0, pinned.length > 2 ? 12000 : 20000) || excerpt;
    var n = sources.length + 1;
    sources.push({ n: n, id: p.m.id, title: p.m.title, date: p.m.date, orderNo: p.m.orderNo, category: p.m.category, blogUrl: p.m.blogUrl });
    ctx.push('[' + n + '] ' + (isPin ? '(Ruling attached by the administrator to the verified answer. Read it in full and base the detailed reply on it: entitlement, rates, amounts, conditions, procedure, dates, order numbers, and any orders it modifies or supersedes.)\n' : '') + ragHeader_(p.m) + (excerpt || '(no text extracted)'));
  });
  // CGHS empanelled hospitals (live by state, else the saved copy).
  var cgA = null; try { cgA = cghsAnswer_(q, tokens); } catch (eCg) {}
  if (cgA) {
    var nC = sources.length + 1, dC = cgA.live ? 'read live just now' : 'saved copy of ' + (cgA.at ? Utilities.formatDate(new Date(cgA.at), 'Asia/Kolkata', 'd MMM yyyy') : '');
    sources.push({ n: nC, web: true, tag: 'CGHS', url: CGHS_PAGE, title: 'CGHS empanelled hospitals' + (cgA.place ? ' — ' + cgA.place : ''), category: 'CGHS', live: cgA.live, date: dC });
    ctx.push('[' + nC + '] Web source (CGHS empanelled hospitals, official CGHS data, ' + dC + ')\n' + (cgA.place ? 'Place: ' + cgA.place + '\n' : '') +
      'Matching empanelled hospitals: ' + cgA.total + ' in all' + (cgA.total > cgA.lines.length ? ' (the first ' + cgA.lines.length + ' are listed below)' : ' (all are listed below)') +
      '. This is the complete CGHS list for this place: give the total, list every hospital below by name with its city, and do not say the records are incomplete.' +
      '\nColumns: ' + (cgA.compact ? 'Hospital | Accreditation | City/State | HCO contact' : 'Hospital | Accreditation | Address | City/State | HCO contact | Specialities | Validity | Status') + '\n' + cgA.lines.join('\n'));
  }
  // Web sources: hits grouped by page, one numbered source per page.
  var webPages = [], byPage = {};
  webHits.forEach(function (h) {
    var key = h.pg.u || h.s.id;
    if (!byPage[key]) { byPage[key] = { s: h.s, pg: h.pg, xs: [], live: !!h.live }; webPages.push(byPage[key]); }
    if (byPage[key].xs.length < 3) byPage[key].xs.push(h.c.x);
  });
  if (cgA) webPages = webPages.filter(function (wp) { return !/cghs/i.test(wp.s.label + ' ' + (wp.s.tag || '') + ' ' + (wp.s.urls || []).join(' ')); });
  webPages.slice(0, 3).forEach(function (wp) {
    var n = sources.length + 1, tag = wp.s.tag || wp.s.label;
    sources.push({ n: n, web: true, tag: tag, url: wp.pg.u || (wp.s.urls || [])[0] || '', title: wp.pg.t || wp.s.label,
      category: wp.s.label, live: !!wp.live, date: wp.live ? 'read live just now' : 'saved copy of ' + (wp.s.at ? Utilities.formatDate(new Date(wp.s.at), 'Asia/Kolkata', 'd MMM yyyy') : '') });
    ctx.push('[' + n + '] Web source (' + wp.s.label + ', official website' + (wp.live ? ', read live just now' : ', saved copy because the site could not be read now') + ')\nPage: ' + (wp.pg.t || '') + '\nURL: ' + (wp.pg.u || '') + '\n\n' + wp.xs.join('\n…\n'));
  });
  if (!sources.length) {
    daksiLogAdd_({ kind: 'unanswered', q: q, answer: '' });
    return { ok: true, covered: false, answer: 'No rulings matched this question. Try different words, an order number or a date.', quotes: [], sources: [] };
  }
  TM.prep = Date.now() - T0;
  var g = extractiveAnswer_(q, ctx, sources, tokens);
  TM.gem = 'no AI';
  TM.total = Date.now() - T0; TM.model = g.model || ''; TM.err = g.error ? String(g.error).slice(0, 80) : '';
  askMark_(T0, q, TM, 'done');
  if (g.error) {
    // Gemini busy: the best-matching passages themselves are the reply.
    var qs = [];
    sources.slice(0, 4).forEach(function (s, k) {
      var body = String(ctx[k] || '').split('\n').slice(1).join(' ').replace(/\s+/g, ' ').trim();
      if (body) qs.push({ source: s.n, text: body.slice(0, 420) + (body.length > 420 ? '…' : '') });
    });
    var tg = []; sources.slice(0, 4).forEach(function (s) { if (s.web && s.tag && tg.indexOf(s.tag) < 0) tg.push(s.tag); });
    return { ok: true, ms: TM, covered: true, busy: true, tags: tg, answer: 'DakSi\'s AI is busy this minute, so here are the most relevant passages from the rulings. Ask again shortly for a written answer.',
             sections: [], quotes: qs, sources: sources.slice(0, 4), indexing: !hasVec };
  }
  var used = (g.used || []).filter(function (n) { return n >= 1 && n <= sources.length; });
  (g.quotes || []).forEach(function (x) { if (used.indexOf(x.source) < 0 && x.source >= 1 && x.source <= sources.length) used.push(x.source); });
  var shown = used.length ? sources.filter(function (s) { return used.indexOf(s.n) >= 0; }) : sources.slice(0, 3);
  if (notesHit.length) {
    sources.forEach(function (s) { if ((s.note || (s.id && boost[s.id])) && shown.indexOf(s) < 0) shown.push(s); });
    shown.sort(function (a, b) { return a.n - b.n; });
  }
  if (g.covered === false) daksiLogAdd_({ kind: 'unanswered', q: q, answer: String(g.answer || '') });
  var tags = []; shown.forEach(function (s) { if (s.web && s.tag && tags.indexOf(s.tag) < 0) tags.push(s.tag); });
  return { ok: true, ms: TM, covered: g.covered !== false, tags: tags, answer: String(g.answer || ''), sections: (g.sections || []).filter(function (x) { return x && (x.items || []).length; }).slice(0, 5), quotes: (g.quotes || []).filter(function (x) { return x && x.text; }).slice(0, 4),
           sources: shown, indexing: false };
}


// ══ DakSi web sources ═════════════════════════════════════════════════
// Public web pages / PDFs the admin adds (e.g. CGHS empanelled hospital lists).
// __daksi_web.json (extracted-posts Drive) holds per source:
//   { id, label, tag, urls, follow, at, err, pages:[{u,t}], ch:[{p,x}], n, v, h, w }
//   ch = text chunks, v = their embeddings (256 signed bytes each), n = embedded.
//   w  = a refresh in progress (queue of URLs); the live data stays in use until it finishes.
// For every question on these topics DakSi reads the site live first; this
// stored copy (the dump) is used only when the site cannot be read. The dump is
// refreshed every night (webRefreshAll). A readable copy of each page is also
// kept as a .txt file in "DakSi web dump" (blogofrulings2's Drive).
var WEB_FILE = '__daksi_web.json', WEB_MAX_PAGES = 120, WEB_MAX_CH = 2500;
var WEB_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';
function webFile_(create) {
  var root = extractDriveRoot_();
  var it = root ? root.getFilesByName(WEB_FILE) : DriveApp.getFilesByName(WEB_FILE);
  if (it.hasNext()) return it.next();
  return create ? createOwned_(root, WEB_FILE, '{"sources":[]}', 'application/json') : null;
}
function webLoad_(cached) {
  var st = null, raw = cached ? bigCacheGet_('webst') : null;
  if (raw) { try { st = JSON.parse(raw); } catch (e0) { st = null; } }
  if (!st) { try { var f = webFile_(false); if (f) { raw = f.getBlob().getDataAsString() || '{}'; st = JSON.parse(raw); if (cached) bigCachePut_('webst', raw); } } catch (e) {} }
  st = st || {}; st.sources = st.sources || [];
  return st;
}
function webSave_(st) {
  st.updated = new Date().toISOString();
  st.sources.forEach(function (s) { if (s._b) s.v = Utilities.base64Encode(s._b); });
  var raw = JSON.stringify(st, function (k, v) { return k === '_b' ? undefined : v; });
  webFile_(true).setContent(raw); bigCachePut_('webst', raw);
  try { props().setProperty('WEB_INFO', JSON.stringify({ n: st.sources.length, l: st.sources.map(function (s) { return (s.label + ' ' + (s.tag || '')).toLowerCase(); }).join(' ') })); } catch (eI) {}
}
function webAbs_(base, href) {
  href = String(href || '').replace(/&amp;/g, '&').trim();
  if (/^https?:\/\//i.test(href)) return href;
  var m = String(base).match(/^(https?:)\/\/([^\/?#]+)([^?#]*)/i); if (!m) return href;
  if (/^\/\//.test(href)) return m[1] + href;
  if (href.charAt(0) === '/') return m[1] + '//' + m[2] + href;
  if (href.charAt(0) === '?') return m[1] + '//' + m[2] + m[3] + href;
  return m[1] + '//' + m[2] + (m[3] || '/').replace(/[^\/]*$/, '') + href;
}
function webTitle_(u) {
  var m = /[?&]fileName=([^&]+)/i.exec(u), t = m ? m[1] : (String(u).split(/[?#]/)[0].split('/').pop() || '');
  try { t = decodeURIComponent(t.replace(/\+/g, ' ')); } catch (e) { t = t.replace(/\+/g, ' '); }
  t = t.replace(/^\d{8,}_?/, '').replace(/\.(pdf|html?|aspx?|php|jsp)$/i, '').replace(/_+/g, ' ').trim();
  return t || String(u).replace(/^https?:\/\//, '').split(/[\/?#]/)[0];
}
function webHtmlText_(html) {
  return String(html || '').replace(/<(script|style|noscript|svg|head)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d|table|section)>/gi, '\n').replace(/<\/t[dh]>/gi, ' | ')
    .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
}
// One URL -> { title, text, links, pdf }. PDFs are read with Drive's conversion/OCR.
// Host variants (www / no www, http) are tried when the address cannot be
// reached; a host that failed is skipped for 30 minutes by live reads.
function webGet_(url, live) {
  var host = (String(url).match(/^https?:\/\/([^\/?#]+)/i) || [])[1] || '', cache = CacheService.getScriptCache(), ck = 'webdown_' + host.slice(0, 200);
  if (live && cache.get(ck)) throw new Error('the site was unreachable a few minutes ago');
  var vars = [url], m = String(url).match(/^(https?):\/\/(www\.)?(.*)$/i);
  if (m) { vars.push(m[1] + '://' + (m[2] ? '' : 'www.') + m[3]); if (/^https$/i.test(m[1])) vars.push('http://' + (m[2] || '') + m[3]); }
  var lastErr = null;
  for (var i = 0; i < vars.length; i++) {
    try { var g = webGet1_(vars[i]); g.url = vars[i]; return g; }
    catch (e) {
      lastErr = e;
      if (!/address unavailable|dns|unknown host|timed? ?out|connect|unreachable|ssl|certificate/i.test(String(e.message || e))) break;
    }
  }
  var msg = String((lastErr && lastErr.message) || lastErr || 'failed');
  if (/address unavailable|dns|unknown host|timed? ?out|connect|unreachable/i.test(msg)) {
    try { cache.put(ck, '1', 1800); } catch (eC) {}
    throw new Error('the site cannot be reached from Google\'s servers (it may only allow visitors from India). Upload the PDFs on this card instead.');
  }
  throw lastErr;
}
function webGet1_(url) {
  var r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true, validateHttpsCertificates: false,
    headers: { 'User-Agent': WEB_UA, 'Accept': 'text/html,application/pdf,*/*', 'Accept-Language': 'en-IN,en;q=0.9' } });
  var code = r.getResponseCode();
  if (code >= 400) throw new Error('the site answered ' + code + (code === 403 ? ' (it blocks Google servers)' : ''));
  var blob = r.getBlob(), hd = r.getHeaders() || {};
  var ct = String(hd['Content-Type'] || hd['content-type'] || blob.getContentType() || '').toLowerCase();
  var bytes = blob.getBytes();
  var isPdf = /pdf/.test(ct) || (bytes.length > 4 && bytes[0] === 37 && bytes[1] === 80 && bytes[2] === 68 && bytes[3] === 70);
  if (isPdf) {
    if (bytes.length > 20 * 1024 * 1024) throw new Error('PDF over 20 MB');
    ocrBlobText_.lastErr = '';
    var t = ocrBlobText_(Utilities.newBlob(bytes, 'application/pdf', 'web.pdf'), 'web', 'en') || '';
    if (!t.replace(/\s+/g, '')) throw new Error('no readable text in the PDF' + (ocrBlobText_.lastErr ? ' (' + String(ocrBlobText_.lastErr).slice(0, 80) + ')' : ''));
    return { pdf: true, title: webTitle_(url), text: t, links: [] };
  }
  var html = r.getContentText();
  var title = webHtmlText_((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '') || webTitle_(url);
  var links = [], re = /href\s*=\s*["']([^"'#]+)["']/gi, mm;
  while ((mm = re.exec(html))) { var a = webAbs_(url, mm[1]); if (/^https?:/i.test(a) && links.indexOf(a) < 0) links.push(a); }
  return { pdf: false, title: title.slice(0, 200), text: webHtmlText_(html), links: links };
}
// Line-based chunks (keeps hospital-list rows whole); no per-page cap.
function webChunks_(text) {
  var out = [], cur = '';
  String(text || '').split(/\n/).forEach(function (l) {
    l = l.replace(/\s+/g, ' ').trim(); if (!l) return;
    while (l.length > 1400) { if (cur) { out.push(cur); cur = ''; } out.push(l.slice(0, 1400)); l = l.slice(1400); }
    if (cur && cur.length + l.length + 1 > 1200) { out.push(cur); cur = ''; }
    cur += (cur ? '\n' : '') + l;
  });
  if (cur) out.push(cur);
  return out;
}
var WEB_DUMP_FOLDER = 'DakSi web dump';
function webDumpFolder_() {
  var root = extractDriveRoot_(); if (!root) return null;
  var it = root.getFoldersByName(WEB_DUMP_FOLDER);
  return it.hasNext() ? it.next() : root.createFolder(WEB_DUMP_FOLDER);
}
function webDumpWrite_(s, pg, text) {
  try {
    var fo = webDumpFolder_(); if (!fo) return;
    var name = (s.label + ' - ' + (pg.t || webTitle_(pg.u))).replace(/[\\\/:*?"<>|]+/g, ' ').slice(0, 180) + '.txt';
    var body = 'Source: ' + s.label + '\nURL: ' + pg.u + '\nRead: ' + Utilities.formatDate(new Date(), 'Asia/Kolkata', 'd MMM yyyy, h:mm a') + '\n\n' + text;
    var it = fo.getFilesByName(name);
    if (it.hasNext()) it.next().setContent(body); else createOwned_(fo, name, body, 'text/plain');
  } catch (e) {}
}
function webHead_(s, pg) { return 'Source: ' + s.label + (pg && pg.t ? ' — ' + pg.t : '') + '\n\n'; }
function webReset_(s) {
  if (!(s.urls || []).length) return;
  var roots = {}; (s.urls || []).forEach(function (u) { roots[u] = 1; });
  s.w = { queue: (s.urls || []).slice(), roots: roots, done: {}, pages: [], ch: [], errs: [] };
}
function webSchedule_(ms) {
  try {
    ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'webBuild') ScriptApp.deleteTrigger(t); });
    if (ms) ScriptApp.newTrigger('webBuild').timeBased().after(Math.max(60000, ms)).create();
  } catch (e) {}
}
// Nightly dump refresh at about 1 AM (replaces the earlier weekly trigger).
function webEnsureNightly_() {
  try {
    var pr = props(), ts = ScriptApp.getProjectTriggers().filter(function (t) { return t.getHandlerFunction() === 'webRefreshAll'; });
    if (ts.length && pr.getProperty('WEB_NIGHTLY') === '1') return;
    ts.forEach(function (t) { ScriptApp.deleteTrigger(t); });
    ScriptApp.newTrigger('webRefreshAll').timeBased().atHour(1).everyDays(1).create();
    pr.setProperty('WEB_NIGHTLY', '1');
  } catch (e) {}
}
function webRefreshAll() {
  var st = webLoad_(); if (!st.sources.length) return { ok: true };
  st.sources.forEach(webReset_); webSave_(st);
  return webBuild();
}
// Time-budgeted and resumable: fetch queued URLs, then embed new chunks.
function webBuild(budgetMs) {
  var start = Date.now(), BUDGET = typeof budgetMs === 'number' ? budgetMs : 270000;
  var pr = props(), running = +(pr.getProperty('WEB_RUNNING') || 0);
  if (running && Date.now() - running < 330000) return { ok: true, running: true };
  pr.setProperty('WEB_RUNNING', String(Date.now()));
  var st = null, more = false, daily = false, err = '';
  try {
    st = webLoad_();
    var dirty = 0;
    st.sources.forEach(function (s) {
      var w = s.w; if (!w) return;
      while (w.queue.length && Date.now() - start < BUDGET) {
        var u = w.queue.shift(); if (w.done[u]) continue; w.done[u] = 1;
        try {
          var g = webGet_(u);
          if (w.roots[u]) s.liveOk = Date.now();
          if (!g.pdf && s.follow && w.roots[u]) {
            g.links.forEach(function (a) {
              if (/\.pdf(\?|$)|ftpFileDownload|[?&]fileName=[^&]+\.pdf/i.test(a) && !w.done[a] && w.queue.indexOf(a) < 0 &&
                  w.queue.length + w.pages.length < WEB_MAX_PAGES) w.queue.push(a);
            });
          }
          var ch = webChunks_(g.text);
          if (ch.length && !(g.pdf === false && w.roots[u] && s.follow && ch.join('').length < 200)) {
            var pi = w.pages.length; w.pages.push({ u: u, t: g.title }); webDumpWrite_(s, w.pages[pi], g.text);
            ch.forEach(function (x) { if (w.ch.length < WEB_MAX_CH) w.ch.push({ p: pi, x: x }); });
          } else if (!ch.length) w.errs.push(webTitle_(u) + ': no text on the page');
        } catch (eG) { w.errs.push(webTitle_(u) + ': ' + String(eG.message || eG).slice(0, 160)); }
        if (++dirty % 4 === 0) webSave_(st);
      }
      if (w.queue.length) { more = true; return; }
      s.err = w.errs.slice(0, 10).join('\n');
      // Uploaded PDFs are not on the site: carry them into the new copy.
      (s.pages || []).forEach(function (pg, pi) {
        if (!pg.up) return;
        var ni = w.pages.length; w.pages.push(pg);
        (s.ch || []).forEach(function (x) { if (x.p === pi) w.ch.push({ p: ni, x: x.x }); });
      });
      if (w.ch.length) {
        var h = ragHash_(w.ch.map(function (x) { return x.x; }).join('|'));
        if (s.h !== h) { s.h = h; s.n = 0; s.v = ''; delete s._b; }
        s.pages = w.pages; s.ch = w.ch; s.at = Date.now();
      } else if (!s.ch || !s.ch.length) s.at = Date.now();
      delete s.w; dirty++;
    });
    var qUntil = +(pr.getProperty('RAG_QUOTA_UNTIL') || 0);
    if (qUntil && Date.now() < qUntil) daily = true;
    st.sources.forEach(function (s) {
      if (daily || !s.ch || (s.n || 0) >= s.ch.length) return;
      if (!s._b) { s._b = []; var old = s.v ? Utilities.base64Decode(s.v) : []; for (var q = 0; q < old.length; q++) s._b.push(old[q]); s.n = Math.floor(s._b.length / RAG_DIM); }
      while (s.n < s.ch.length && Date.now() - start < BUDGET) {
        var from = s.n, to = Math.min(s.ch.length, from + 12), inputs = [];
        for (var k = from; k < to; k++) inputs.push(webHead_(s, s.pages[s.ch[k].p]) + s.ch[k].x);
        var r = ragEmbedSome_(inputs), ok = 0;
        while (ok < r.vecs.length && r.vecs[ok]) ok++;
        if (ok) { s._b = s._b.concat(ragBytes_(r.vecs.slice(0, ok))); s.n = from + ok; s.embErr = ''; if (++dirty % 5 === 0) webSave_(st); }
        if (r.daily) { daily = true; break; }
        if (r.err) { s.embErr = String(r.err).slice(0, 200); break; }
        if (!ok && !r.rate) break;
        if (r.rate) { if (Date.now() - start > BUDGET - 40000) break; Utilities.sleep(30000); }
      }
      if (s.n < s.ch.length && !s.embErr) more = true;
    });
    if (daily) more = true;
    webSave_(st);
  } catch (e) { err = String(e.message || e); }
  finally { try { pr.deleteProperty('WEB_RUNNING'); } catch (eP) {} }
  webSchedule_(more ? (daily ? ragUntilReset_() : 60000) : 0);
  return { ok: !err, error: err, continuing: more };
}
function webView_() {
  var st = webLoad_(), running = +(props().getProperty('WEB_RUNNING') || 0);
  return st.sources.map(function (s) {
    var w = s.w;
    return { id: s.id, label: s.label, tag: s.tag || '', urls: s.urls || [], follow: !!s.follow, at: s.at || 0,
      err: s.err || '', embErr: s.embErr || '', pages: (s.pages || []).map(function (p) { return (p.t || p.u) + (p.up ? ' (uploaded)' : ''); }).slice(0, 150),
      chunks: (s.ch || []).length, embedded: s.n || 0, updating: !!w || (running && Date.now() - running < 330000),
      queued: w ? w.queue.length : 0, fetched: w ? w.pages.length : 0 };
  });
}
function webAdmin_(b) {
  var a = b.action;
  if (a === 'daksiWebList') { try { if (webLoad_().sources.length) webEnsureNightly_(); } catch (eN) {} return { ok: true, web: webView_() }; }
  var running = +(props().getProperty('WEB_RUNNING') || 0);
  if (running && Date.now() - running < 330000) return { ok: false, error: 'DakSi is reading the websites right now. Try again in a few minutes.', web: webView_() };
  var st = webLoad_(), run = null;
  if (a === 'daksiWebAdd') {
    var urls = String(b.urls || '').split(/[\s,]+/).filter(function (u) { return /^https?:\/\/\S+\.\S+/i.test(u); });
    urls = urls.filter(function (u, i) { return urls.indexOf(u) === i; }).slice(0, WEB_MAX_PAGES);
    if (!urls.length) return { ok: false, error: 'Paste at least one web address starting with https://' };
    var s = { id: Utilities.getUuid().slice(0, 8), label: String(b.label || '').trim().slice(0, 120) || webTitle_(urls[0]),
      tag: String(b.tag || '').trim().slice(0, 24), urls: urls, follow: b.follow !== false, at: 0, created: Date.now() };
    webReset_(s); st.sources.push(s); webSave_(st); webEnsureNightly_();
    run = webBuild(100000);
  } else if (a === 'daksiWebUpload') {
    var f = b.file || {};
    if (!f.data) return { ok: false, error: 'No file.' };
    if (String(f.data).length > 26 * 1024 * 1024) return { ok: false, error: 'The file is too large (over 18 MB).' };
    var src = st.sources.filter(function (x) { return x.id === b.id; })[0];
    if (!src) return { ok: false, error: 'Website not found. Reload the list.' };
    var blob = Utilities.newBlob(Utilities.base64Decode(String(f.data)), String(f.mime || 'application/pdf'), String(f.name || 'upload.pdf'));
    ocrBlobText_.lastErr = '';
    var text = ocrBlobText_(blob, 'webup', 'en') || '';
    if (!text.replace(/\s+/g, '')) return { ok: false, error: 'No readable text in ' + (f.name || 'the file') + (ocrBlobText_.lastErr ? ' (' + String(ocrBlobText_.lastErr).slice(0, 80) + ')' : '') };
    var title = webTitle_(String(f.name || 'Uploaded PDF')), ch2 = webChunks_(text);
    src.pages = src.pages || []; src.ch = src.ch || [];
    // Same file uploaded again: the old copy is replaced.
    var old = -1; src.pages.forEach(function (pg, i) { if (pg.up && pg.t === title) old = i; });
    if (old >= 0) {
      var keep = []; src.ch.forEach(function (x) { if (x.p !== old) keep.push(x); });
      src.ch = keep; src.n = 0; src.v = ''; delete src._b; src.h = '';
      src.pages[old] = { u: '', t: title, up: 1, at: Date.now() };
      ch2.forEach(function (x) { if (src.ch.length < WEB_MAX_CH) src.ch.push({ p: old, x: x }); });
    } else {
      var pi = src.pages.length; src.pages.push({ u: '', t: title, up: 1, at: Date.now() });
      ch2.forEach(function (x) { if (src.ch.length < WEB_MAX_CH) src.ch.push({ p: pi, x: x }); });
    }
    src.at = Date.now();
    webDumpWrite_(src, { u: 'uploaded by the admin', t: title }, text);
    webSave_(st); webEnsureNightly_(); webSchedule_(60000);
    return { ok: true, web: webView_(), uploaded: title, blocks: ch2.length };
  } else if (a === 'daksiWebDel') {
    st.sources = st.sources.filter(function (s) { return s.id !== b.id; }); webSave_(st);
  } else if (a === 'daksiWebRefresh') {
    st.sources.forEach(function (s) { if (s.id === b.id) webReset_(s); }); webSave_(st);
    run = webBuild(100000);
  }
  return { ok: true, web: webView_(), run: run };
}
// Test mode: read the first address only and report what DakSi would get.
function webTry_(urls) {
  var u = String(urls || '').split(/[\s,]+/).filter(function (x) { return /^https?:\/\//i.test(x); })[0];
  if (!u) return { error: 'No web address.' };
  try {
    var g = webGet_(u), pdfs = (g.links || []).filter(function (a) { return /\.pdf(\?|$)|ftpFileDownload/i.test(a); });
    return { url: u, title: g.title, pdf: g.pdf, chars: g.text.length, sample: g.text.slice(0, 400), pdfLinks: pdfs.length, firstPdfs: pdfs.slice(0, 5).map(webTitle_) };
  } catch (e) { return { url: u, error: String(e.message || e) }; }
}
var WEB_TOPIC = /cghs|hospital|empanel|nabh|nabl|wellness cent|diagnostic|eye cent|dental|package rate|speciality|specialty/i;
function webMatch_(st, qv, cv, tokens, q) {
  var hits = [];
  st.sources.forEach(function (s) {
    if (!s.ch || !s.ch.length) return;
    var b = (qv && s.v) ? Utilities.base64Decode(s.v) : null, n = b ? Math.min(s.n || 0, Math.floor(b.length / RAG_DIM)) : 0;
    s.ch.forEach(function (c, k) {
      var pg = (s.pages || [])[c.p] || {}, hay = ((pg.t || '') + ' ' + c.x).toLowerCase(), kw = 0;
      tokens.forEach(function (t) { if (hay.indexOf(t) >= 0) kw++; });
      var kwS = tokens.length ? kw / tokens.length : 0, vs = null;
      if (k < n) {
        var s1 = 0, s2 = 0, off = k * RAG_DIM;
        for (var d = 0; d < RAG_DIM; d++) { var x = b[off + d]; s1 += x * qv[d]; if (cv) s2 += x * cv[d]; }
        vs = Math.max(s1, cv ? s2 * 0.85 : 0) / 127;
      }
      var sc = (vs != null ? vs + 0.15 * kwS : 0.8 * kwS) + (WEB_TOPIC.test(q) ? 0.08 : 0);
      if (sc > 0) hits.push({ s: s, c: c, pg: pg, sc: sc });
    });
  });
  hits.sort(function (x, y) { return y.sc - x.sc; });
  return hits.filter(function (h) { return h.sc >= 0.58; }).slice(0, 5);
}
// Live read, tried first for every question on a web source's topic: the
// source pages now, plus up to 4 of their listed PDFs whose names match the
// question. Nothing found or the site down → the dump (webMatch_) is used.
function webAbout_(st, tokens, q) {
  if (WEB_TOPIC.test(q)) return true;
  return st.sources.some(function (s) { var l = (s.label + ' ' + (s.tag || '')).toLowerCase(); return tokens.some(function (t) { return t.length > 2 && l.indexOf(t) >= 0; }); });
}
function webLive_(st, tokens, q) {
  if (!st.sources.length || !webAbout_(st, tokens, q)) return [];
  var t0 = Date.now(), hits = [];
  st.sources.forEach(function (s) {
    if (Date.now() - (s.liveOk || 0) > LIVE_OK_MS) return;
    (s.urls || []).slice(0, 3).forEach(function (u) {
      if (Date.now() - t0 > 4000) return;
      var g = null; try { g = webGet_(u, true); } catch (e) { return; }
      var pages = [{ u: u, t: g.title, text: g.text }];
      if (!g.pdf && s.follow) {
        g.links.filter(function (a) { return /\.pdf(\?|$)|ftpFileDownload/i.test(a); })
          .map(function (a) { var t = webTitle_(a).toLowerCase(), n = 0; tokens.forEach(function (k) { if (t.indexOf(k) >= 0) n++; }); return { a: a, n: n }; })
          .filter(function (x) { return x.n > 0; }).sort(function (x, y) { return y.n - x.n; }).slice(0, 4)
          .forEach(function (x) { if (Date.now() - t0 > 4000) return; try { var p = webGet_(x.a, true); pages.push({ u: x.a, t: p.title, text: p.text }); } catch (e2) {} });
      }
      pages.forEach(function (p) {
        webChunks_(p.text).forEach(function (c) {
          var hay = ((p.t || '') + ' ' + c).toLowerCase(), kw = 0;
          tokens.forEach(function (t) { if (hay.indexOf(t) >= 0) kw++; });
          var sc = tokens.length ? kw / tokens.length : 0;
          if (sc >= 0.4) hits.push({ s: s, c: { x: c }, pg: { u: p.u, t: p.t }, sc: sc, live: true });
        });
      });
    });
  });
  hits.sort(function (x, y) { return y.sc - x.sc; });
  return hits.slice(0, 5);
}


// ══ CGHS empanelled hospitals ═════════════════════════════════════════
// The CGHS page (hissso/Login?slug=empanelled-hospitals) loads its table from
// three JSON endpoints under /AHIMSG5/hislogin/: getStatesLgnFtr,
// getCitiesByStateLgnFtr?stateCode=, getEmpanelledHospitalsLgnFtr?stateCode&cityCode&status&tier&category.
// DakSi reads them live (one state per question) and keeps a structured copy,
// __cghs_hospitals.json plus one .txt per state, in "DakSi web dump"
// (blogofrulings2's Drive), refreshed nightly by cghsNightly. When the site
// cannot be reached, the admin can upload the page's own CSV / Excel export.
// Optional relay: Script property CGHS_PROXY_URL (deploy/cghs-proxy-worker.js).
// Large JSON kept in the script cache in 90 KB pieces (Drive reads are slow).
function bigCachePut_(key, str, ttl) {
  try {
    var cache = CacheService.getScriptCache(), n = Math.ceil(str.length / 90000), m = {};
    if (n > 90) { cache.remove(key + '_n'); return; }
    cache.remove(key + '_n');
    for (var i = 0; i < n; i++) m[key + '_' + i] = str.slice(i * 90000, (i + 1) * 90000);
    m[key + '_n'] = String(n);
    cache.putAll(m, ttl || 21600);
  } catch (e) {}
}
function bigCacheGet_(key) {
  try {
    var cache = CacheService.getScriptCache(), n = +(cache.get(key + '_n') || 0);
    if (!n) return null;
    var keys = []; for (var i = 0; i < n; i++) keys.push(key + '_' + i);
    var got = cache.getAll(keys), out = '';
    for (var j = 0; j < n; j++) { if (got[keys[j]] == null) return null; out += got[keys[j]]; }
    return out;
  } catch (e) { return null; }
}
var LIVE_OK_MS = 3 * 86400000;   // live reads only while the site has answered in the last 3 days
var CGHS_HOSTS = ['https://cghs.mohfw.gov.in', 'https://www.cghs.mohfw.gov.in'];
var CGHS_PAGE = 'https://cghs.mohfw.gov.in/AHIMSG5/hissso/Login?slug=empanelled-hospitals';
var CGHS_FILE = '__cghs_hospitals.json';
function cghsFile_(create) {
  var fo = webDumpFolder_() || extractDriveRoot_();
  var it = fo ? fo.getFilesByName(CGHS_FILE) : DriveApp.getFilesByName(CGHS_FILE);
  if (it.hasNext()) return it.next();
  return create ? createOwned_(fo, CGHS_FILE, '{}', 'application/json') : null;
}
var _cghsSt = null;
function cghsLoad_() {
  if (_cghsSt) return _cghsSt;
  var st = null, raw = bigCacheGet_('cghsst');
  if (raw) { try { st = JSON.parse(raw); } catch (e0) { st = null; } }
  if (!st) {
    try { var f = cghsFile_(false); if (f) { raw = f.getBlob().getDataAsString() || '{}'; st = JSON.parse(raw); bigCachePut_('cghsst', raw); } } catch (e) {}
  }
  st = st || {}; st.states = st.states || []; st.cities = st.cities || []; st.recs = st.recs || [];
  return (_cghsSt = st);
}
function cghsSave_(st) { st.updated = new Date().toISOString(); try { props().setProperty('ANS_VER', String(Date.now())); props().setProperty('CGHS_AT', String(+st.at || 0)); } catch (eV) {} var s = JSON.stringify(st); cghsFile_(true).setContent(s); _cghsSt = st; bigCachePut_('cghsst', s); }
function cghsGet_(name, params, live) {
  var cache = CacheService.getScriptCache();
  if (live && cache.get('cghsdown')) throw new Error('the CGHS site was unreachable a few minutes ago');
  var qs = Object.keys(params || {}).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(params[k] == null ? '' : params[k]); }).join('&');
  var urls = CGHS_HOSTS.map(function (h) { return h + '/AHIMSG5/hislogin/' + name; });
  var px = props().getProperty('CGHS_PROXY_URL'); if (px) urls.push(String(px).replace(/\/+$/, '') + '/' + name);
  var lastErr = '';
  for (var i = 0; i < urls.length; i++) {
    try {
      var r = UrlFetchApp.fetch(urls[i] + (qs ? '?' + qs : ''), { muteHttpExceptions: true, followRedirects: true, validateHttpsCertificates: false,
        headers: { 'User-Agent': WEB_UA, 'Accept': 'application/json, text/javascript, */*; q=0.01', 'X-Requested-With': 'XMLHttpRequest', 'Referer': CGHS_PAGE } });
      var code = r.getResponseCode(), txt = r.getContentText();
      if (code !== 200) { lastErr = 'the site answered ' + code; continue; }
      try { var dj = JSON.parse(txt); try { props().setProperty('CGHS_SITE_OK', String(Date.now())); } catch (eP) {} return dj; } catch (eJ) { lastErr = 'the site did not return data'; }
    } catch (e) { lastErr = String(e.message || e); }
  }
  if (live) { try { cache.put('cghsdown', '1', 1800); } catch (eC) {} }
  if (/address unavailable|dns|unknown host|timed? ?out|connect|unreachable/i.test(lastErr))
    lastErr = 'the CGHS site cannot be reached from Google\'s servers (it may only allow visitors from India)';
  throw new Error(lastErr || 'no answer');
}
function cghsClean_(v) { v = (v == null ? '' : String(v)).replace(/\s+/g, ' ').trim(); return /^(null|-|undefined)$/i.test(v) ? '' : v; }
function cghsDate_(v) {
  v = cghsClean_(v); if (!v) return '';
  var d = new Date(v); return isNaN(d.getTime()) ? v : Utilities.formatDate(d, 'Asia/Kolkata', 'd MMM yyyy');
}
function cghsRec_(h) {
  var code = cghsClean_(h.statusCode), sn = cghsClean_(h.statusName);
  return { id: cghsClean_(h.hfrId), n: cghsClean_(h.hospitalName), a: cghsClean_(h.hospCategory), ad: cghsClean_(h.address),
    cs: cghsClean_(h.cityState), ph: cghsClean_(h.contactNo), sp: cghsClean_(h.specialities),
    f: cghsDate_(h.validityStart), t: cghsDate_(h.validityEnd), st: (code === '1' || code === '2') ? 'Empanelled' : (sn || ''), m: cghsClean_(h.mapLink) };
}
function cghsLine_(r) {
  var v = r.f || r.t ? (r.f || '?') + ' to ' + (r.t || '?') : (r.v || '');
  return [r.n, r.a, r.ad, r.cs, r.ph, String(r.sp || '').slice(0, 220), v, r.st].map(function (x) { return x || '-'; }).join(' | ');
}
// One state's hospitals, all statuses when the site allows it.
function cghsFetchState_(stateCode, live) {
  var tries = [{ status: '', category: '0' }, { status: '1', category: '0' }, { status: '1', category: '' }];
  for (var i = 0; i < tries.length; i++) {
    var d = cghsGet_('getEmpanelledHospitalsLgnFtr', { stateCode: stateCode, cityCode: '', status: tries[i].status, tier: '', category: tries[i].category }, live);
    var list = (d && d.hospitalList) || [];
    if (list.length) return list.map(cghsRec_);
  }
  return [];
}
function cghsDumpTxt_(st) {
  var by = {};
  st.recs.forEach(function (r) { var s = (String(r.cs || '').split(',').pop() || 'Other').trim() || 'Other'; (by[s] = by[s] || []).push(r); });
  var fo = webDumpFolder_(); if (!fo) return;
  Object.keys(by).forEach(function (s) {
    var name = ('CGHS hospitals - ' + s).replace(/[\\\/:*?"<>|]+/g, ' ') + '.txt';
    var body = 'CGHS empanelled hospitals — ' + s + '\nSource: ' + CGHS_PAGE + '\nRead: ' + Utilities.formatDate(new Date(st.at || Date.now()), 'Asia/Kolkata', 'd MMM yyyy, h:mm a') +
      '\nColumns: Hospital | Accreditation | Address | City/State | HCO contact | Specialities | Validity | Status\n\n' + by[s].map(cghsLine_).join('\n');
    try { var it = fo.getFilesByName(name); if (it.hasNext()) it.next().setContent(body); else createOwned_(fo, name, body, 'text/plain'); } catch (e) {}
  });
}
// Time-budgeted, resumable full refresh: states → cities → hospitals per state.
function cghsSync(budgetMs) {
  var start = Date.now(), BUDGET = typeof budgetMs === 'number' ? budgetMs : 270000;
  var pr = props(), running = +(pr.getProperty('CGHS_RUNNING') || 0);
  if (running && Date.now() - running < 330000) return { ok: true, running: true };
  pr.setProperty('CGHS_RUNNING', String(Date.now()));
  var st = cghsLoad_(), more = false, err = '';
  try {
    if (!st.job) {
      var s = cghsGet_('getStatesLgnFtr', {});
      var states = ((s && s.stateList) || []).map(function (x) { return { c: String(x.stateCode), n: cghsClean_(x.stateName) }; });
      if (!states.length) throw new Error('the site returned no states');
      st.states = states; st.job = { i: 0, recs: [], cities: [], started: Date.now() };
    }
    var job = st.job, k = 0;
    while (job.i < st.states.length && Date.now() - start < BUDGET) {
      var stt = st.states[job.i];
      try { var cl = cghsGet_('getCitiesByStateLgnFtr', { stateCode: stt.c }); ((cl && cl.cityList) || []).forEach(function (x) { job.cities.push({ id: String(x.cityId), n: cghsClean_(x.cityName), s: stt.c }); }); } catch (eC) {}
      job.recs = job.recs.concat(cghsFetchState_(stt.c, false));
      job.i++;
      if (++k % 4 === 0) cghsSave_(st);
    }
    if (job.i >= st.states.length) {
      if (job.recs.length >= Math.max(100, Math.floor(st.recs.length * 0.6))) { st.recs = job.recs; st.cities = job.cities; st.at = Date.now(); st.src = 'site'; }
      delete st.job; st.err = job.recs.length ? '' : 'The site returned no hospitals.';
      cghsSave_(st);
      if (job.recs.length) cghsDumpTxt_(st);
    } else { more = true; cghsSave_(st); }
  } catch (e) {
    err = String(e.message || e); st.err = err; st.errAt = Date.now();
    if (st.job && !st.job.recs.length) delete st.job;
    try { cghsSave_(st); } catch (eS) {}
  } finally { try { pr.deleteProperty('CGHS_RUNNING'); } catch (eP) {} }
  try {
    ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'cghsSync') ScriptApp.deleteTrigger(t); });
    if (more) ScriptApp.newTrigger('cghsSync').timeBased().after(60000).create();
  } catch (eT) {}
  return { ok: !err, error: err, continuing: more, hospitals: st.recs.length };
}
function cghsNightly() { var st = cghsLoad_(); delete st.job; cghsSave_(st); var r = cghsSync(); nabhMapSafe_(); nablMapSafe_(); nabhCertSchedule_(); nabhDatesLater_(); return r; }
function cghsEnsureNightly_() {
  try {
    var has = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'cghsNightly'; });
    if (!has) ScriptApp.newTrigger('cghsNightly').timeBased().atHour(2).everyDays(1).create();
  } catch (e) {}
}
// Uploaded export of the CGHS table (CSV, or Excel converted through a Sheet).
function cghsRows_(file) {
  var bytes = Utilities.base64Decode(String(file.data || '')), name = String(file.name || ''), mime = String(file.mime || '');
  if (/\.csv$/i.test(name) || /csv|text\/plain/.test(mime)) return Utilities.parseCsv(Utilities.newBlob(bytes).getDataAsString('UTF-8'));
  var blob = Utilities.newBlob(bytes, mime || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', name || 'cghs.xlsx'), id = null;
  var meta = { title: '__tmp_cghs_' + Date.now(), mimeType: 'application/vnd.google-apps.spreadsheet' };
  try {
    var res = (typeof Drive.Files.insert === 'function') ? Drive.Files.insert(meta, blob, { convert: true }) : Drive.Files.create({ name: meta.title, mimeType: meta.mimeType }, blob);
    id = res && res.id;
  } catch (e1) {}
  if (!id) {
    var boundary = 'cghs' + Date.now();
    var payload = [].concat(Utilities.newBlob('--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n').getBytes(),
      Utilities.newBlob(JSON.stringify(meta)).getBytes(), Utilities.newBlob('\r\n--' + boundary + '\r\nContent-Type: ' + blob.getContentType() + '\r\n\r\n').getBytes(),
      blob.getBytes(), Utilities.newBlob('\r\n--' + boundary + '--\r\n').getBytes());
    var r = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v2/files?uploadType=multipart&convert=true',
      { method: 'post', contentType: 'multipart/related; boundary=' + boundary, payload: payload, muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } });
    try { id = JSON.parse(r.getContentText() || '{}').id; } catch (e2) {}
  }
  if (!id) throw new Error('Could not open the Excel file. Export as CSV instead.');
  try { return SpreadsheetApp.openById(id).getSheets()[0].getDataRange().getDisplayValues(); }
  finally { try { deleteForever_(DriveApp.getFileById(id)); } catch (e3) {} }
}
function cghsFromRows_(rows) {
  var hi = -1;
  for (var i = 0; i < Math.min(rows.length, 15); i++) if (rows[i].some(function (x) { return /hospital\s*name/i.test(String(x)); })) { hi = i; break; }
  if (hi < 0) throw new Error('No "Hospital Name" column found. Upload the CSV or Excel exported from the CGHS empanelled hospitals page.');
  var hd = rows[hi].map(function (x) { return String(x).toLowerCase(); });
  var col = function (re) { for (var j = 0; j < hd.length; j++) if (re.test(hd[j])) return j; return -1; };
  var C = { id: col(/hfr/), n: col(/hospital\s*name/), a: col(/accredit|category/), ad: col(/^address/), cs: col(/city/), ph: col(/contact/), sp: col(/special/), v: col(/validity/), st: col(/status/), m: col(/map/) };
  var g = function (r, j) { return j >= 0 ? cghsClean_(r[j]) : ''; };
  return rows.slice(hi + 1).filter(function (r) { return g(r, C.n); }).map(function (r) {
    var v = g(r, C.v).replace(/\s*From:\s*/i, '').replace(/\s*To:\s*/i, ' to ');
    return { id: g(r, C.id), n: g(r, C.n), a: g(r, C.a), ad: g(r, C.ad), cs: g(r, C.cs), ph: g(r, C.ph), sp: g(r, C.sp), v: v, st: g(r, C.st) || 'Empanelled', m: g(r, C.m) };
  });
}
// Automatic updates from the "DakSi CGHS updater" Chrome extension on the
// admin's computer (it can reach the CGHS site; Google's servers cannot).
function cghsPushKey_() {
  var pr = props(), k = pr.getProperty('CGHS_PUSH_KEY');
  if (!k) { k = 'cg-' + Utilities.getUuid().replace(/-/g, '').slice(0, 20); pr.setProperty('CGHS_PUSH_KEY', k); }
  return k;
}
function cghsPush_(b) {
  var k = props().getProperty('CGHS_PUSH_KEY');
  if (!k || String(b.key || '') !== k) return { ok: false, error: 'Wrong key. Copy the key again from Train DakSi → Websites.' };
  var recs = (b.hospitals || []).map(cghsRec_).filter(function (r) { return r.n; });
  var st = cghsLoad_();
  // A short list means the site answered badly: keep the copy we have.
  if (recs.length < Math.max(100, Math.floor(st.recs.length * 0.6))) {
    st.pushErr = 'Update from Chrome rejected: only ' + recs.length + ' hospitals received.'; st.pushAt = Date.now(); cghsSave_(st);
    return { ok: false, error: st.pushErr };
  }
  st.recs = recs; st.at = Date.now(); st.src = 'chrome'; st.err = ''; st.pushErr = ''; st.pushAt = Date.now();
  if ((b.states || []).length) st.states = b.states.map(function (x) { return { c: String(x.stateCode), n: cghsClean_(x.stateName) }; });
  if ((b.cities || []).length) st.cities = b.cities.map(function (x) { return { id: String(x.cityId), n: cghsClean_(x.cityName), s: String(x.stateCode || '') }; });
  delete st.job;
  cghsSave_(st); cghsDumpTxt_(st); nabhMapSafe_();
  return { ok: true, hospitals: recs.length };
}
// The whole list for the app's CGHS hospitals screen (kept on the phone;
// "since" = the copy the phone has, so an unchanged list costs nothing).
// Sent in parts of 400 hospitals: one big reply is often replaced by
// Google's own error page.
var CGHS_PAGE_SIZE = 400;
function cghsList_(b) {
  var st = cghsLoad_(), nm = nabhMapLoad_(), nl = nablMapLoad_(), at0 = +(st.at || 0), at = Math.max(at0, +nm.at || 0, +nl.at || 0);
  var fileAt = +(st.fileAt || at0);
  if (b && b.since && +b.since === at && !b.page) return { ok: true, same: true, at: at, fileAt: fileAt };
  var page = Math.max(0, parseInt(b && b.page, 10) || 0), n = st.recs.length;
  var cl = function (v) { return v == null ? '' : String(v); };
  var rows = st.recs.slice(page * CGHS_PAGE_SIZE, (page + 1) * CGHS_PAGE_SIZE).map(function (r) {
    return [cl(r.id), cl(r.n), cl(r.a), cl(r.ad), cl(r.cs), cl(r.ph), cl(r.sp), cl(r.f), cl(r.t), cl(r.v), cl(r.st), cl(r.m), nabhCertFix_(nm.m[nabhMapKey_(r)], 3), nabhCertFix_(nl.m[nabhMapKey_(r)], 3)];
  });
  return { ok: true, at: at, fileAt: fileAt, page: page, pages: Math.max(1, Math.ceil(n / CGHS_PAGE_SIZE)), total: n, rows: rows };
}
// ── CGHS package rates (cghs.mohfw.gov.in "Rate list"). The site gives one
// list per Tier × NABH/Non-NABH × Ward; the phone/computer updater reads all
// 18 and sends them here in one go. Kept as __cghs_rates.json, plus one CSV per
// combination in the "CGHS Rates" folder of the Drive.
var CGHS_RATE_COLS = (function () { var o = []; ['i', 'ii', 'iii'].forEach(function (t) { ['nabh', 'non_nabh', 'superspeciality'].forEach(function (a) { ['general', 'semi_private', 'private'].forEach(function (w) { o.push('tier_' + t + '_' + a + '_' + w + '_ward'); }); }); }); return o; })();
var CGHS_RATES_FILE = '__cghs_rates.json', CGHS_RATES_FOLDER = 'CGHS Rates';
function cghsRatesFile_(create) {
  var fo = webDumpFolder_() || extractDriveRoot_();
  var it = fo ? fo.getFilesByName(CGHS_RATES_FILE) : DriveApp.getFilesByName(CGHS_RATES_FILE);
  if (it.hasNext()) return it.next();
  return create ? createOwned_(fo, CGHS_RATES_FILE, '{}', 'application/json') : null;
}
var _cghsRt = null;
function cghsRatesLoad_() {
  if (_cghsRt) return _cghsRt;
  var raw = bigCacheGet_('cghsrt'), st = null;
  if (raw) { try { st = JSON.parse(raw); } catch (e) {} }
  if (!st) { try { var f = cghsRatesFile_(false); if (f) { raw = f.getBlob().getDataAsString() || '{}'; st = JSON.parse(raw); bigCachePut_('cghsrt', raw); } } catch (e2) {} }
  st = st || {}; st.cols = st.cols || []; st.items = st.items || [];
  return (_cghsRt = st);
}
function cghsColLabel_(col) {
  var m = /^tier_(i+)_(nabh|non_nabh|superspeciality)_(.+)_ward$/.exec(col) || [];
  return 'Tier ' + String(m[1] || '').toUpperCase() + ' · ' + (m[2] === 'nabh' ? 'NABH' : m[2] === 'superspeciality' ? 'Super Speciality' : 'Non-NABH') + ' · ' + String(m[3] || '').replace(/_/g, '-').replace(/\b[a-z]/g, function (x) { return x.toUpperCase(); }) + ' ward';
}
function cghsRatesPush_(b) {
  var k = props().getProperty('CGHS_PUSH_KEY');
  if (!k || String(b.key || '') !== k) return { ok: false, error: 'Wrong key.' };
  return cghsRatesSave_((b.cols || []).map(String), b.items || [], Date.now(), '');
}
// Saves the rates (from the updater or an uploaded CSV) and writes one CSV per
// Tier × NABH × Ward combination into the "CGHS Rates" Drive folder.
function cghsRatesSave_(cols, items, fileAt, fileName) {
  items = (items || []).filter(function (x) { return x && x[1]; });
  if (!cols.length || items.length < 50) return { ok: false, error: 'Too few rates received (' + items.length + ').' };
  var st = { at: Date.now(), fileAt: +fileAt || Date.now(), fileName: fileName || '', cols: cols, items: items.map(function (x) { return [String(x[0] || ''), String(x[1] || ''), String(x[2] || ''), String(x[3] || ''), (x[4] || []).map(function (v) { return v == null || v === '' ? null : +v; })]; }) };
  var s = JSON.stringify(st);
  cghsRatesFile_(true).setContent(s); _cghsRt = st; bigCachePut_('cghsrt', s);
  var saved = 0;
  try {
    var root = extractDriveRoot_(), it = root.getFoldersByName(CGHS_RATES_FOLDER), fo = it.hasNext() ? it.next() : root.createFolder(CGHS_RATES_FOLDER);
    var q = function (v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    cols.forEach(function (col, ci) {
      var body = 'S.No,Code,Treatment / Procedure / Investigation,Speciality,Rate (Rs)\n' + st.items.filter(function (x) { return x[4][ci] != null; }).map(function (x) { return [x[3], x[0], x[1], x[2], x[4][ci]].map(q).join(','); }).join('\n');
      var name = 'CGHS rates - ' + cghsColLabel_(col).replace(/ · /g, ' - ') + '.csv';
      var f2 = fo.getFilesByName(name);
      if (f2.hasNext()) f2.next().setContent(body); else createOwned_(fo, name, body, 'text/csv');
      saved++;
    });
  } catch (eF) {}
  return { ok: true, items: st.items.length, combos: cols.length, csv: saved };
}
var CGHS_RATES_PAGE = 600;
function cghsRates_(b) {
  var st = cghsRatesLoad_(), at = +(st.at || 0);
  if (b && b.since && +b.since === at && !b.page) return { ok: true, same: true, at: at, fileAt: +(st.fileAt || at) };
  var page = Math.max(0, parseInt(b && b.page, 10) || 0);
  return { ok: true, at: at, fileAt: +(st.fileAt || at), cols: st.cols, page: page, pages: Math.max(1, Math.ceil(st.items.length / CGHS_RATES_PAGE)), total: st.items.length,
    items: st.items.slice(page * CGHS_RATES_PAGE, (page + 1) * CGHS_RATES_PAGE) };
}
function cghsView_() {
  var st = cghsLoad_(), emp = 0, states = {};
  st.recs.forEach(function (r) { if (r.st === 'Empanelled') emp++; states[(String(r.cs || '').split(',').pop() || '').trim()] = 1; });
  return { total: st.recs.length, empanelled: emp, states: Object.keys(states).filter(String).length, at: st.at || 0, src: st.src || '',
    err: st.err || '', errAt: st.errAt || 0, syncing: !!st.job, progress: st.job ? st.job.i + ' of ' + st.states.length + ' states' : '',
    pushKey: cghsPushKey_(), pushAt: st.pushAt || 0, pushErr: st.pushErr || '',
    folder: (function () { try { var fo = webDumpFolder_(); return fo ? fo.getUrl() : ''; } catch (e) { return ''; } })() };
}
function cghsAdmin_(b, dry) {
  if (b.action === 'daksiCghsSync') {
    if (dry) { try { var s = cghsGet_('getStatesLgnFtr', {}); return { ok: true, dryRun: true, cghs: cghsView_(), probe: 'Reached the CGHS site: ' + ((s && s.stateList) || []).length + ' states.' }; } catch (e) { return { ok: true, dryRun: true, cghs: cghsView_(), probe: 'Could not reach: ' + e.message }; } }
    cghsEnsureNightly_();
    var st = cghsLoad_(); delete st.job; cghsSave_(st);
    var r = cghsSync(150000);
    return { ok: true, cghs: cghsView_(), run: r };
  }
  if (b.action === 'daksiCghsUpload') {
    var f = b.file || {};
    if (!f.data) return { ok: false, error: 'No file.' };
    var rows0 = cghsRows_(f);
    // A NABH list (from deploy/nabh-snippet.js): first column "nabh_state".
    if (rows0.length && String(rows0[0][0]).replace(/^\ufeff/, '').trim() === 'nabl_labs') {
      if (dry) return { ok: true, dryRun: true, cghs: cghsView_(), probe: (rows0.length - 1) + ' NABL laboratory rows read from the file (test mode: not saved).' };
      return { ok: true, cghs: cghsView_(), probe: nablImportRows_(rows0) };
    }
    if (rows0.length && String(rows0[0][0]).replace(/^\ufeff/, '').trim() === 'nabh_dates') {
      if (dry) return { ok: true, dryRun: true, cghs: cghsView_(), probe: (rows0.length - 1) + ' NABH accreditation rows read from the file (test mode: not saved).' };
      return { ok: true, cghs: cghsView_(), probe: nabhImportDates_(rows0) };
    }
    if (rows0.length && String(rows0[0][0]).replace(/^\ufeff/, '').trim() === 'nabh_state') {
      if (dry) return { ok: true, dryRun: true, cghs: cghsView_(), probe: (rows0.length - 1) + ' NABH rows read from the file (test mode: not saved).' };
      return { ok: true, cghs: cghsView_(), probe: nabhImportRows_(rows0) };
    }
    // A rates file (from the rate-list snippet): one column per Tier × NABH × Ward.
    var hdr0 = -1;
    for (var h0 = 0; h0 < Math.min(rows0.length, 10); h0++) if (rows0[h0].some(function (x) { return /^tier_i+_(non_nabh|nabh|superspeciality)_/i.test(String(x).trim()); })) { hdr0 = h0; break; }
    if (hdr0 >= 0) {
      var H = rows0[hdr0].map(function (x) { return String(x).trim(); }), low = H.map(function (x) { return x.toLowerCase(); });
      var ix = function (re) { for (var j = 0; j < low.length; j++) if (re.test(low[j])) return j; return -1; };
      var iC = ix(/code/), iN = ix(/treatment|procedure|investigation|name/), iS = ix(/speciality|specialty|classification/), iNo = ix(/s\.?\s*no|serial/);
      var rc = []; H.forEach(function (x, j) { if (/^tier_i+_(non_nabh|nabh|superspeciality)_.+_ward$/i.test(x)) rc.push(j); });
      var items0 = rows0.slice(hdr0 + 1).filter(function (r) { return String(r[iN] || '').trim(); }).map(function (r) {
        return [String(r[iC] || '').trim(), String(r[iN] || '').replace(/&amp;/g, '&').trim(), String(r[iS] || '').trim(), String(iNo >= 0 ? r[iNo] : '').trim(),
          rc.map(function (j) { var v = String(r[j] == null ? '' : r[j]).replace(/[^\d.]/g, ''); return v === '' ? null : +v; })];
      });
      if (dry) return { ok: true, dryRun: true, cghs: cghsView_(), probe: items0.length + ' rates in ' + rc.length + ' lists read from the file (test mode: not saved).' };
      var rr = cghsRatesSave_(rc.map(function (j) { return H[j].toLowerCase(); }), items0, Date.now(), f.name);
      if (!rr.ok) return rr;
      return { ok: true, cghs: cghsView_(), probe: (f.name || 'File') + ': ' + rr.items + ' rates in ' + rr.combos + ' lists saved; ' + rr.csv + ' CSV files written to the "CGHS Rates" folder in Drive.' };
    }
    var recs = cghsFromRows_(rows0);
    if (!recs.length) return { ok: false, error: 'No hospitals found in the file.' };
    if (dry) return { ok: true, dryRun: true, cghs: cghsView_(), probe: recs.length + ' hospitals read from the file (test mode: not saved).' };
    var st2 = cghsLoad_(), key = function (r) { return (r.id || '') + '|' + String(r.n || '').toLowerCase() + '|' + String(r.cs || '').toLowerCase(); };
    var have = {}; recs.forEach(function (r) { have[key(r)] = 1; });
    st2.recs = st2.recs.filter(function (r) { return !have[key(r)]; }).concat(recs);
    // "Updated" in the app/blog = the date the admin uploaded this CSV.
    st2.at = Date.now(); st2.src = 'upload'; st2.err = ''; st2.fileAt = st2.at; st2.fileName = String(f.name || '');
    cghsSave_(st2); cghsDumpTxt_(st2); cghsEnsureNightly_();
    return { ok: true, cghs: cghsView_(), added: recs.length };
  }
  return { ok: true, cghs: cghsView_() };
}
// ── NABH status of CGHS hospitals (nabh.co "Find an accredited healthcare organisation").
// The NABH page loads its list from WordPress admin-ajax.php. The request (action name and
// form fields) is kept in Script property NABH_REQ as JSON, e.g.
//   {"action":"<name>","fields":{"state":"{state}","city":"{city}"}}
// {state} and {city} are replaced with the hospital's own place. Admin → Websites → CGHS
// has a box to save it and a test button; nabhProbe() in the editor lists what the page uses.
var NABH_HOST = 'https://nabh.co', NABH_AJAX = NABH_HOST + '/wp-admin/admin-ajax.php', NABH_PAGE = NABH_HOST + '/find-a-healthcare-organisation/';
var NABH_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';
var NABH_STOP = { hospital: 1, hospitals: 1, pvt: 1, ltd: 1, private: 1, limited: 1, and: 1, the: 1, of: 1, medical: 1, centre: 1, center: 1, clinic: 1, nursing: 1, home: 1, research: 1, institute: 1, sciences: 1, speciality: 1, specialty: 1, super: 1, multi: 1, general: 1, health: 1, healthcare: 1, care: 1 };
function nabhNorm_(s) { return String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim(); }
function nabhToks_(s) { var a = nabhNorm_(s).split(' ').filter(Boolean), b = a.filter(function (w) { return !NABH_STOP[w]; }); return b.length ? b : a; }
function nabhDate_(v) {
  v = String(v == null ? '' : v).trim(); if (!v) return 0;
  var m = /^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/.exec(v); if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3]);
  m = /^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/.exec(v); if (m) return Date.UTC(+m[3], +m[2] - 1, +m[1]);
  m = /^([A-Za-z]{3,9})\.? (\d{1,2}),? (\d{4})/.exec(v);
  if (m) { var mo2 = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(m[1].slice(0, 3).toLowerCase()); if (mo2 >= 0) return Date.UTC(+m[3], mo2, +m[2]); }
  m = /^(\d{1,2})(?:st|nd|rd|th)?[-\/. ,]+([A-Za-z]{3,9})[-\/. ,]+(\d{4})/.exec(v);
  if (m) { var mo = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(m[2].slice(0, 3).toLowerCase()); if (mo >= 0) return Date.UTC(+m[3], mo, +m[1]); }
  return 0;
}
function nabhAbs_(u) { u = String(u || '').trim(); return /^https?:/i.test(u) ? u : (u ? NABH_HOST + (u.charAt(0) === '/' ? '' : '/') + u : ''); }
// One NABH record from any JSON object: name, programme, valid from / to, certificate link.
function nabhRec_(o) {
  var r = { n: '', c: '', pg: '', f: 0, t: 0, cert: '', id: '', ph: '' }, ds = [];
  Object.keys(o).forEach(function (k) {
    var v = o[k]; if (v == null || typeof v === 'object') return; v = String(v).replace(/\s+/g, ' ').trim(); if (!v) return;
    var kl = k.toLowerCase(), d = nabhDate_(v);
    var dm = v.match(/\d{1,2}[-\/. ][A-Za-z0-9]{1,9}[-\/. ,]+\d{4}|\d{4}-\d{2}-\d{2}/g);
    if (dm && dm.length >= 2 && nabhDate_(dm[0]) && nabhDate_(dm[1]) && v.length < 60) { ds.push({ k: kl + '_from', d: nabhDate_(dm[0]) }); ds.push({ k: kl + '_to', d: nabhDate_(dm[1]) }); return; }
    if (d) { ds.push({ k: kl, d: d }); return; }
    if (!r.cert && /cert|pdf|download|file|url|link/.test(kl) && (/\.pdf(\?|$)/i.test(v) || /certificate/i.test(v)) && /^(https?:|\/)/i.test(v)) { r.cert = nabhAbs_(v); return; }
    if (/^https?:/i.test(v)) return;
    if (/address|location/.test(kl) && !r.ad) {
      r.ad = v; var ap = v.split(',').map(function (x) { return x.trim(); }).filter(String);
      if (ap.length && /^\d{6}$/.test(ap[ap.length - 1])) ap.pop();
      if (ap.length && /^india$/i.test(ap[ap.length - 1])) ap.pop();
      if (!r.c && ap.length >= 3) r.c = ap[ap.length - 2];
      return;
    }
    if (!r.ph && /phone|mobile|contact|tel(?!l)|landline/.test(kl) && !/person|name|email|mail/.test(kl) && /\d{6,}/.test(v.replace(/[\s-]/g, ''))) { r.ph = v.replace(/visit website/ig, '').replace(/\s+/g, ' ').trim(); return; }
    if (!r.id && /accr?_?no|accreditation_?(no|number)|certificate_?(no|number)|reg_?no/.test(kl)) { r.id = v; return; }
    if (!r.n && /(hospital|hco|org|facility|company).*name|^name$|^title$|^hospital$|^hco$/.test(kl)) r.n = v;
    else if (!r.c && /^city|city_?name/.test(kl)) r.c = v;
    else if (!r.pg && /programme|program|accreditation|level|category|scheme|certification/.test(kl)) r.pg = v;
    else if (!r.id && /(^id$|_id$|hco.?id|nabh.?id|^code$|reg)/.test(kl)) r.id = v;
  });
  if (!r.ph) { Object.keys(o).some(function (k) { var v = o[k]; if (v == null || typeof v === 'object' || /address|location|name/i.test(k)) return false; var m = /(?:\+91[\s-]?)?\d{5}[\s-]?\d{5}|0\d{2,4}[\s-]\d{6,8}/.exec(String(v)); if (m) { r.ph = m[0].trim(); return true; } return false; }); }
  var tK = /expir|till|until|upto|(^|[^a-z])to([^a-z]|$)|end|todate|valid.*upto/, fK = /from|start|issue|begin|effective|fromdate/;
  ds.forEach(function (x) { if (fK.test(x.k) && !tK.test(x.k)) r.f = r.f || x.d; else if (tK.test(x.k)) r.t = r.t || x.d; });
  if (!r.f && !r.t && ds.length) { var a = ds.map(function (x) { return x.d; }).sort(); r.f = a[0]; r.t = a.length > 1 ? a[a.length - 1] : 0; }
  return r.n && (r.f || r.t || r.cert || r.pg) ? r : null;
}
function nabhHtml_(h, out) {
  var parts = String(h).split(/<(?:div|li|article|tr)\b[^>]*class="[^"]*(?:card|item|hospital|result|row)[^"]*"[^>]*>/i);
  parts.slice(1).forEach(function (p) {
    var txt = p.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, '\n').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').split(/\n+/).map(function (x) { return x.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
    var ds = (txt.join(' ').match(/\d{4}-\d{2}-\d{2}|\d{1,2}[-\/. ](?:\d{1,2}|[A-Za-z]{3,9})[-\/. ,]+\d{4}/g) || []).map(nabhDate_).filter(Boolean);
    var hm = /href="([^"]+(?:\.pdf|certificate)[^"]*)"/i.exec(p);
    if (txt.length && (ds.length || hm)) out.push({ n: txt[0], c: '', pg: '', f: ds[0] || 0, t: ds.length > 1 ? ds[ds.length - 1] : 0, cert: hm ? nabhAbs_(hm[1]) : '', id: '' });
  });
}
function nabhWalk_(v, out, depth) {
  if (depth > 7 || v == null) return;
  if (typeof v === 'string') {
    if (/^\s*[\[{]/.test(v)) { try { nabhWalk_(JSON.parse(v), out, depth + 1); } catch (e) {} } else if (v.length > 80 && v.indexOf('<') >= 0) nabhHtml_(v, out);
    return;
  }
  if (Array.isArray(v)) { v.forEach(function (x) { nabhWalk_(x, out, depth + 1); }); return; }
  if (typeof v === 'object') {
    var r = nabhRec_(v); if (r) out.push(r);
    Object.keys(v).forEach(function (k) { var x = v[k]; if (x && (typeof x === 'object' || (typeof x === 'string' && x.length > 80))) nabhWalk_(x, out, depth + 1); });
  }
}
// Default request, as the NABH page sends it (seen in the browser): get_hospitals with the state, a search text and a page number.
var NABH_DEFAULT_REQ = { action: 'get_hospitals', fields: { q: '{q}', lat: '', long: '', selectState: '{state}', selectedSpecText: '', page: '{page}' } };
function nabhReq_() { var c = {}; try { c = JSON.parse(props().getProperty('NABH_REQ') || '{}'); } catch (e) {} return c.action ? c : NABH_DEFAULT_REQ; }
var _nabhRaw = '', _nabhCode = 0;
function nabhRequest_(state, city, q, page) {
  var cfg = nabhReq_();
  if (!cfg.action) throw new Error('The NABH request is not set up yet. Admin → Websites → CGHS → NABH request.');
  var payload = { action: cfg.action };
  Object.keys(cfg.fields || {}).forEach(function (k) { payload[k] = String(cfg.fields[k]).split('{state}').join(state).split('{city}').join(city).split('{q}').join(q || '').split('{page}').join(String(page || 1)); });
  // nabh.co refuses Google's servers (403). Optional relay: Script property NABH_PROXY_URL
  // (deploy/nabh-proxy-worker.js), tried first when set.
  var px = String(props().getProperty('NABH_PROXY_URL') || '').trim(), targets = (px ? [px] : []).concat([cfg.url || NABH_AJAX]), res, code = 0, txt = '';
  for (var ti = 0; ti < targets.length; ti++) {
    res = UrlFetchApp.fetch(targets[ti], { method: 'post', payload: payload, muteHttpExceptions: true, followRedirects: true,
      headers: { 'Referer': NABH_PAGE, 'Origin': NABH_HOST, 'X-Requested-With': 'XMLHttpRequest', 'User-Agent': NABH_UA, 'Accept': '*/*' } });
    code = res.getResponseCode(); txt = res.getContentText();
    if (code < 400) break;
  }
  _nabhRaw = txt.slice(0, 600); _nabhCode = code;
  if (code >= 400) throw new Error('The NABH site answered ' + code + (px ? ' (also through the relay).' : '. It refuses Google servers: set up the relay (deploy/nabh-proxy-worker.js) and save its address in Script property NABH_PROXY_URL.'));
  var out = [], j = null; try { j = JSON.parse(txt); } catch (e) {}
  if (j !== null) nabhWalk_(j, out, 0); else nabhHtml_(txt, out);
  return out;
}
// All NABH records for a city (kept 6 hours, so many hospitals of one city cost one request).
function nabhList_(state, city, q) {
  var key = 'nabh_' + nabhNorm_(state + ' ' + q).replace(/ /g, '_').slice(0, 80), raw = bigCacheGet_(key);
  if (raw) { try { return JSON.parse(raw); } catch (e) {} }
  var list = [], seen = {};
  for (var pg = 1; pg <= 3; pg++) {
    var part = nabhRequest_(state, city, q, pg), fresh = 0;
    part.forEach(function (r) { var k = nabhNorm_(r.n) + '|' + r.f + '|' + r.pg; if (!seen[k]) { seen[k] = 1; list.push(r); fresh++; } });
    if (!fresh) break;
  }
  if (list.length) bigCachePut_(key, JSON.stringify(list), 21600);
  return list;
}
// NABH records per state, sent by the DakSi Chrome updater (nabh.co refuses Google's servers).
// One Drive file per state: __nabh_<state>.json = { at, recs: [...] }.
function nabhStateKey_(state) { return nabhNorm_(state).replace(/ /g, '_').replace(/_islands$/, '').replace(/^nct_of_/, '').replace(/^orissa$/, 'odisha').replace(/^pondicherry$/, 'puducherry').slice(0, 40); }
function nabhStateFile_(state, create) {
  var fo = webDumpFolder_() || extractDriveRoot_(), name = '__nabh_' + nabhStateKey_(state) + '.json';
  var it = fo ? fo.getFilesByName(name) : DriveApp.getFilesByName(name);
  if (it.hasNext()) return it.next();
  return create ? createOwned_(fo, name, '{}', 'application/json') : null;
}
var _nabhSt = {};
function nabhStateData_(state) {
  var k = nabhStateKey_(state); if (!k) return null;
  if (_nabhSt[k]) return _nabhSt[k];
  var d = null, raw = bigCacheGet_('nabhst_' + k);
  if (raw) { try { d = JSON.parse(raw); } catch (e) {} }
  if (!d) { try { var f = nabhStateFile_(state, false); if (f) { raw = f.getBlob().getDataAsString() || '{}'; d = JSON.parse(raw); if (d && d.recs) bigCachePut_('nabhst_' + k, raw); } } catch (e2) {} }
  return (_nabhSt[k] = d && d.recs ? d : null);
}
function nabhStateRecs_(state) { var d = nabhStateData_(state); return d ? d.recs : null; }
function nabhPush_(b) {
  var key = props().getProperty('CGHS_PUSH_KEY');
  if (!key || String(b.key || '') !== key) return { ok: false, error: 'Wrong key.' };
  var state = String(b.state || '').trim(); if (!state) return { ok: false, error: 'No state.' };
  var d = b.reset ? null : nabhStateData_(state), cur = d ? d.recs : [], seen = {}, added = 0;
  var kf = function (r) { return nabhNorm_(r.n) + '|' + nabhNorm_(r.c) + '|' + r.f + '|' + r.pg; };
  cur.forEach(function (r) { seen[kf(r)] = 1; });
  (b.pages || []).forEach(function (raw) {
    var out = [], j = null; try { j = JSON.parse(raw); } catch (e) {}
    if (j !== null) nabhWalk_(j, out, 0); else nabhHtml_(String(raw), out);
    out.forEach(function (r) { var k = kf(r); if (!seen[k]) { seen[k] = 1; cur.push(r); added++; } });
  });
  var st = { at: Date.now(), recs: cur }, s = JSON.stringify(st), k2 = nabhStateKey_(state);
  nabhStateFile_(state, true).setContent(s); _nabhSt[k2] = st; bigCachePut_('nabhst_' + k2, s);
  nabhCertSchedule_();
  return { ok: true, added: added, total: cur.length };
}
var NABH_STATES = ['Andaman and Nicobar Islands','Andhra Pradesh','Arunachal Pradesh','Assam','Bihar','Chandigarh','Chhattisgarh','Dadra and Nagar Haveli and Daman and Diu','Delhi','Goa','Gujarat','Haryana','Himachal Pradesh','Jammu and Kashmir','Jharkhand','Karnataka','Kerala','Ladakh','Lakshadweep','Madhya Pradesh','Maharashtra','Manipur','Meghalaya','Mizoram','Nagaland','Odisha','Puducherry','Punjab','Rajasthan','Sikkim','Tamil Nadu','Telangana','Tripura','Uttar Pradesh','Uttarakhand','West Bengal'];
// State of a NABH address ("…, City, State, India, PIN"): the last part, else any state name found in the text.
function nabhStateOf_(addr) {
  var ap = String(addr || '').split(',').map(function (x) { return x.trim(); }).filter(String);
  if (ap.length && /^\d{6}$/.test(ap[ap.length - 1])) ap.pop();
  if (ap.length && /^india$/i.test(ap[ap.length - 1])) ap.pop();
  var byKey = {}; NABH_STATES.forEach(function (n) { byKey[nabhStateKey_(n)] = n; });
  if (ap.length) { var k = nabhStateKey_(ap[ap.length - 1]); if (byKey[k]) return byKey[k]; }
  var t = ' ' + nabhNorm_(addr) + ' ', best = '';
  NABH_STATES.concat(['Orissa', 'Pondicherry', 'New Delhi', 'Jammu Kashmir', 'Daman and Diu', 'Andaman']).forEach(function (n) { var m = ' ' + nabhNorm_(n) + ' '; if (t.indexOf(m) >= 0 && n.length > best.length) best = n; });
  if (!best) return '';
  var kk = nabhStateKey_(best); return byKey[kk] || (/delhi/i.test(best) ? 'Delhi' : /orissa/i.test(best) ? 'Odisha' : /pondicherry/i.test(best) ? 'Puducherry' : /andaman/i.test(best) ? 'Andaman and Nicobar Islands' : /daman/i.test(best) ? 'Dadra and Nagar Haveli and Daman and Diu' : /jammu/i.test(best) ? 'Jammu and Kashmir' : best);
}
// NABH CSV made by deploy/nabh-snippet.js: one row per NABH record, "nabh_state" first.
function nabhImportRows_(rows) {
  var H = rows[0].map(function (x, i) { return String(x).replace(/^\ufeff/, '').trim().toLowerCase(); }), by = {}, order = [];
  var ai = H.indexOf('address');
  rows.slice(1).forEach(function (r) {
    var st = String(r[0] || '').trim();
    // NABH answers with the whole list whatever state is asked for: the state is read from the address ("…, City, State, PIN").
    if (ai >= 0) st = nabhStateOf_(r[ai]) || 'Unknown';
    if (!st) return;
    var recs = by[st] || (by[st] = (order.push(st), []));
    var o = {}, raw = '';
    H.forEach(function (h, i) { if (i === 0) return; if (h === 'raw') raw = String(r[i] || ''); else if (r[i] !== '' && r[i] != null) o[h] = r[i]; });
    if (raw) { var j = null; try { j = JSON.parse(raw); } catch (e) {} if (j !== null) nabhWalk_(j, recs, 0); else nabhHtml_(raw, recs); return; }
    var rec = nabhRec_(o); if (rec) recs.push(rec);
  });
  var total = 0, none = [];
  order.forEach(function (st) {
    var seen = {}, recs = by[st].filter(function (r) { var k = nabhNorm_(r.n) + '|' + nabhNorm_(r.c) + '|' + r.f + '|' + r.pg; if (seen[k]) return false; seen[k] = 1; return true; });
    if (!recs.length) { none.push(st); return; }
    var data = { at: Date.now(), recs: recs }, s = JSON.stringify(data), k2 = nabhStateKey_(st);
    nabhStateFile_(st, true).setContent(s); _nabhSt[k2] = data; bigCachePut_('nabhst_' + k2, s);
    total += recs.length;
  });
  if (!total) throw new Error('No NABH hospitals could be read from the file. The columns found: ' + H.join(', ').slice(0, 300));
  var mr = nabhMapSafe_(); nabhCertSchedule_();
  return 'NABH: ' + total + ' records saved for ' + (order.length - none.length) + ' states' + (none.length ? ' (nothing readable for ' + none.join(', ') + ')' : '') + '. ' + (mr.error ? 'Matching CGHS hospitals failed: ' + mr.error : mr.matched + ' of ' + mr.of + ' CGHS hospitals matched to NABH.');
}
// The NABH list gives no validity dates; they are printed on the certificate PDF. Read once with
// Gemini and kept in __nabh_dates.json (certificate address → [from, to]).
function nabhDtFile_(create) {
  var fo = webDumpFolder_() || extractDriveRoot_(), it = fo ? fo.getFilesByName('__nabh_dates.json') : DriveApp.getFilesByName('__nabh_dates.json');
  if (it.hasNext()) return it.next();
  return create ? createOwned_(fo, '__nabh_dates.json', '{}', 'application/json') : null;
}
var _nabhTm = { f: 0, g: 0 };
function nabhDatesFromCert_(url, pre) {
  url = nabhAbs_(url).replace(/ /g, '%20'); if (!url) throw new Error('No certificate link.');
  var key = nabhCertKey_(url), st = {}; try { var f = nabhDtFile_(false); if (f) st = JSON.parse(f.getBlob().getDataAsString() || '{}'); } catch (e) {}
  if (st[key]) return st[key];
  var tf = Date.now(), cb = nabhCertBlob_(url), res = null;
  if (!cb) {
    if (nabhCertExp_(url) && nabhCertExp_(url) < Date.now()) throw new Error('The certificate link has expired. Refresh the NABH list.');
    res = pre || UrlFetchApp.fetch(url, { muteHttpExceptions: true, headers: { 'User-Agent': NABH_UA } });
    if (res.getResponseCode() >= 400) throw new Error('The certificate could not be opened (' + res.getResponseCode() + ').');
  }
  var bytes = (cb || res.getBlob()).getBytes(); _nabhTm.f += pre ? 0 : Date.now() - tf; if (bytes.length > 12 * 1024 * 1024) throw new Error('The certificate file is too large.');
  try { gemKey_(); } catch (eK) { throw new Error('GEMINI_API_KEY is not set.'); }
  var tg = Date.now();
  var g = gemRun_({ systemInstruction: { parts: [{ text: 'You read NABH accreditation / certification certificates. Reply with JSON only: {"from":"YYYY-MM-DD","to":"YYYY-MM-DD"} giving the period for which the certificate is valid (current validity, not older cycles). Use "" for a date that is not printed. No other text.' }] },
    contents: [{ role: 'user', parts: [{ inline_data: { mime_type: 'application/pdf', data: Utilities.base64Encode(bytes) } }, { text: 'Validity of this certificate?' }] }], generationConfig: { temperature: 0, maxOutputTokens: 1024 } }, { fast: true, maxTries: 8, budgetMs: 50000 });
  _nabhTm.g += Date.now() - tg;
  if (g.error) throw new Error(g.error);
  if (!String(g.text || '').trim()) throw new Error('Gemini returned an empty answer (' + (g.model || '') + ', ' + (g.finish || '') + ').');
  var m = /\{[\s\S]*\}/.exec(String(g.text || '')), j = {}; try { j = JSON.parse(m ? m[0] : '{}'); } catch (eJ) { throw new Error('Gemini answer was not JSON: ' + String(g.text).slice(0, 80)); }
  var dt = [nabhDate_(j.from), nabhDate_(j.to)];
  st[key] = dt; try { nabhDtFile_(true).setContent(JSON.stringify(st)); } catch (eS) {}
  return dt;
}
// NABH register with Accr. No., valid from / upto and the certificate link (CSV from deploy/nabh-dates-snippet.js).
var _nabhDl = null;
function nabhDlFile_(create) {
  var fo = webDumpFolder_() || extractDriveRoot_(), it = fo ? fo.getFilesByName('__nabh_datelist.json') : DriveApp.getFilesByName('__nabh_datelist.json');
  if (it.hasNext()) return it.next();
  return create ? createOwned_(fo, '__nabh_datelist.json', '{}', 'application/json') : null;
}
function nabhDlLoad_() {
  if (_nabhDl) return _nabhDl;
  var d = null, raw = bigCacheGet_('nabhdl');
  if (raw) { try { d = JSON.parse(raw); } catch (e) {} }
  if (!d) { try { var f = nabhDlFile_(false); if (f) { raw = f.getBlob().getDataAsString() || '{}'; d = JSON.parse(raw); bigCachePut_('nabhdl', raw); } } catch (e2) {} }
  return (_nabhDl = d && d.byNo ? d : { byNo: {}, byName: {} });
}
function nabhImportDates_(rows) {
  var H = rows[0].map(function (x) { return String(x).replace(/^\ufeff/, '').trim().toLowerCase(); }), ix = function (n) { return H.indexOf(n); };
  var iN = ix('accr_no'), iM = ix('name'), iF = ix('valid_from'), iT = ix('valid_upto'), iC = ix('certificate_url');
  if (iN < 0 || iF < 0 || iT < 0) throw new Error('Columns accr_no, valid_from and valid_upto are needed. Found: ' + H.join(', '));
  var byNo = {}, byName = {}, n = 0;
  rows.slice(1).forEach(function (r) {
    var no = String(r[iN] || '').toUpperCase().replace(/\s+/g, ''), f = nabhDate_(r[iF]), t = nabhDate_(r[iT]); if (!no || !(f || t)) return;
    var rec = [f, t, iC >= 0 ? String(r[iC] || '') : '']; n++;
    if (!byNo[no] || byNo[no][1] < t) byNo[no] = rec;
    var nm = iM >= 0 ? nabhNorm_(r[iM]) : ''; if (nm && (!byName[nm] || byName[nm][1] < t)) byName[nm] = rec;
  });
  if (!n) throw new Error('No rows with an Accr. No. and dates were found.');
  var d = { at: Date.now(), byNo: byNo, byName: byName }, str = JSON.stringify(d);
  nabhDlFile_(true).setContent(str); _nabhDl = d; bigCachePut_('nabhdl', str);
  // Matching every CGHS hospital takes minutes and made the upload time out ("Failed to fetch"): it runs in the background.
  try {
    ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'nabhMapLater_') ScriptApp.deleteTrigger(t); });
    ScriptApp.newTrigger('nabhMapLater_').timeBased().after(60 * 1000).create();
  } catch (eTg) { var mr0 = nabhMapSafe_(); return 'NABH register: ' + n + ' accreditations saved. ' + (mr0.error ? 'Matching failed: ' + mr0.error : mr0.matched + ' of ' + mr0.of + ' CGHS hospitals matched.'); }
  return 'NABH register: ' + n + ' accreditations with valid-from / valid-upto dates saved. Matching them to the CGHS hospitals continues in the background (about a minute).';
}
function nabhMapLater_() {
  try { ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'nabhMapLater_') ScriptApp.deleteTrigger(t); }); } catch (e) {}
  nabhCertSchedule_();
  return nabhMapSafe_();
}
function nabhImportDatesOld_() {
  var n = 0, d = {}, str = '';
  var mr = nabhMapSafe_();
  return 'NABH register: ' + n + ' accreditations with valid-from / valid-upto dates saved. ' + (mr.error ? 'Matching failed: ' + mr.error : mr.matched + ' of ' + mr.of + ' CGHS hospitals matched.');
}
function nabhDatesFor_(r) {
  var d = nabhDlLoad_(), no = String(r.id || '').toUpperCase().replace(/\s+/g, '');
  return (no && d.byNo[no]) || d.byName[nabhNorm_(r.n)] || null;
}
// ── The prepared list (S.No, Accr. No., Name, Valid From, Valid Upto, certificate link) ──
function nabhCertKey_(u) { u = nabhAbs_(u).replace(/ /g, '%20'); return nabhCertExp_(u) ? nabhCertBase_(u) : u; }   // a signed link keeps the same key whenever it is renewed
// The certificate file: the Drive copy when there is one, else the link itself.
function nabhCertBlob_(u) {
  var id = nabhCertCacheLoad_()[nabhCertBase_(u)];
  if (id) { try { return DriveApp.getFileById(id).getBlob(); } catch (e) {} }
  return null;
}
function nabhDtStore_() { try { var f = nabhDtFile_(false); return f ? JSON.parse(f.getBlob().getDataAsString() || '{}') : {}; } catch (e) { return {}; } }
function nabhAllRecs_() {
  var fo = webDumpFolder_() || extractDriveRoot_(), it = fo.searchFiles("title contains '__nabh_'"), out = [];
  while (it.hasNext()) {
    var f = it.next(), nm = f.getName(); if (!/^__nabh_[a-z_]+\.json$/.test(nm) || /^__nabh_(dates|datelist)\.json$/.test(nm)) continue;
    var label = nm.replace(/^__nabh_|\.json$/g, '').replace(/_/g, ' ').replace(/\b[a-z]/g, function (x) { return x.toUpperCase(); });
    try { (JSON.parse(f.getBlob().getDataAsString() || '{}').recs || []).forEach(function (r) { r.s = label; out.push(r); }); } catch (e) {}
  }
  return out;
}
function nabhDatesOf_(r, st) {
  var d = nabhDatesFor_(r); if (d && (d[0] || d[1])) return d;
  var c = r.cert ? st[nabhCertKey_(r.cert)] : null; return c && (c[0] || c[1]) ? c : null;
}
function nabhExport_() {
  var rs = nabhAllRecs_(), st = nabhDtStore_();
  if (!rs.length) return { ok: false, error: 'No NABH data saved yet. Upload the NABH CSV first.' };
  rs.sort(function (a, b) { return String(a.id || '~').localeCompare(String(b.id || '~')) || String(a.n).localeCompare(String(b.n)); });
  var q = function (v) { v = v == null ? '' : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  var fd = function (t) { return t ? Utilities.formatDate(new Date(t), 'UTC', 'MMMM d, yyyy') : ''; }, withDates = 0;
  var lines = ['S.No,Accr. No.,Name,City,State,Phone,Programme,Valid Form,Valid Upto,Certificate'].concat(rs.map(function (r, i) {
    var d = nabhDatesOf_(r, st); if (d) withDates++;
    return [i + 1, r.id, r.n, r.c, r.s, r.ph, r.pg, d ? fd(d[0]) : fd(r.f), d ? fd(d[1]) : fd(r.t), nabhCertOut_(r.cert)].map(q).join(',');
  }));
  return { ok: true, name: 'nabh-hospitals-' + Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd') + '.csv', mime: 'text/csv', count: rs.length, withDates: withDates,
    data: Utilities.base64Encode(Utilities.newBlob('\ufeff' + lines.join('\n')).getBytes()) };
}
// Reads the validity dates from the certificate PDFs, a few at a time (Gemini), until all are done.
function nabhDatesSync(budgetMs) {
  var t0 = Date.now(), B = typeof budgetMs === 'number' && budgetMs > 0 ? budgetMs : 240000, fatal = false, busy = 0, st = nabhDtStore_(), rs = nabhAllRecs_(), done = 0, err = '';
  // Every certificate without dates (the ones that give a CGHS hospital its NABH record first), signed links too, from the Drive copy when there is one.
  var inCghs = {}; try { var mp = nabhMapLoad_().m; Object.keys(mp).forEach(function (k) { if (mp[k][3]) inCghs[nabhCertKey_(mp[k][3])] = 1; }); } catch (eM) {}
  var nowT = Date.now();
  var todo = rs.filter(function (r) {
    if (!r.cert || nabhDatesFor_(r) || st[nabhCertKey_(r.cert)]) return false;
    var ex = nabhCertExp_(r.cert); if (ex) return !!nabhCertCacheLoad_()[nabhCertBase_(r.cert)] || ex > nowT + 120000;
    return /portal\.nabh\.co/i.test(r.cert);
  }).sort(function (a, b) { return (inCghs[nabhCertKey_(b.cert)] ? 1 : 0) - (inCghs[nabhCertKey_(a.cert)] ? 1 : 0); });
  _nabhTm = { f: 0, g: 0 }; var pre = {}, tp = Date.now();
  for (var i = 0; i < todo.length && Date.now() - t0 < B && done < 60; i++) {
    if (i % 6 === 0) {   // download the next 6 certificates at the same time
      var reqs = [], ks = [];
      todo.slice(i, i + 6).forEach(function (x) { var u = nabhAbs_(x.cert).replace(/ /g, '%20'); if (nabhCertBlob_(u)) return; ks.push(nabhCertKey_(u)); reqs.push({ url: u, muteHttpExceptions: true, headers: { 'User-Agent': NABH_UA } }); });
      try { var rr = UrlFetchApp.fetchAll(reqs); ks.forEach(function (u, q) { pre[u] = rr[q]; }); } catch (eP) {}
      _nabhTm.f += Date.now() - tp; tp = Date.now();
    }
    try { nabhDatesFromCert_(todo[i].cert, pre[nabhCertKey_(todo[i].cert)]); done++; }
    catch (e) {
      err = String(e.message || e);
      if (/GEMINI_API_KEY|\(40[13]\)/.test(err)) { fatal = true; break; }
      if (/busy|limit|quota|\(429\)|rate|try again|did not answer/i.test(err)) { if (++busy > 2) break; Utilities.sleep(15000); continue; }   // free-tier limit: wait, then carry on in the next run
    }
    Utilities.sleep(3000);
  }
  var left = Math.max(0, todo.length - done);
  if (done) nabhMapSafe_();
  try {
    ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'nabhDatesSync') ScriptApp.deleteTrigger(t); });
    if (left && !fatal) ScriptApp.newTrigger('nabhDatesSync').timeBased().after(10 * 60000).create();
  } catch (eT) {}
  return { read: done, left: left, error: err, total: todo.length + done, tm: 'download ' + Math.round(_nabhTm.f / 1000) + 's, Gemini ' + Math.round(_nabhTm.g / 1000) + 's' };
}
// ── NABH details of every CGHS hospital, matched in advance and sent with the CGHS list:
// row element 13 = [Accr. No., valid from, valid upto, certificate link, phone, programme, NABH name].
var _nabhMp = null;
function nabhMapFile_(create) {
  var fo = webDumpFolder_() || extractDriveRoot_(), it = fo ? fo.getFilesByName('__nabh_map.json') : DriveApp.getFilesByName('__nabh_map.json');
  if (it.hasNext()) return it.next();
  return create ? createOwned_(fo, '__nabh_map.json', '{}', 'application/json') : null;
}
function nabhMapLoad_() {
  if (_nabhMp) return _nabhMp;
  var d = null, raw = bigCacheGet_('nabhmap');
  if (raw) { try { d = JSON.parse(raw); } catch (e) {} }
  if (!d) { try { var f = nabhMapFile_(false); if (f) { raw = f.getBlob().getDataAsString() || '{}'; d = JSON.parse(raw); bigCachePut_('nabhmap', raw); } } catch (e2) {} }
  return (_nabhMp = d && d.m ? d : { at: 0, m: {} });
}
function nabhMapKey_(r) { return String(r.id || '') || (nabhNorm_(r.n) + '|' + nabhNorm_(r.cs)); }
function nabhIndex_(list) {
  var ix = {}; list.forEach(function (r, i) { nabhToks_(r.n).forEach(function (w) { (ix[w] = ix[w] || []).push(i); }); });
  return ix;
}
function nabhRank_(name, city, list, ix, fixNorm) {
  var tk = nabhToks_(name), nn = nabhNorm_(name), cn = nabhNorm_(city), cand = {}, out = [];
  tk.forEach(function (w) { (ix[w] || []).forEach(function (i) { cand[i] = 1; }); });
  Object.keys(cand).forEach(function (i) {
    var r = list[i], rk = nabhToks_(r.n), common = rk.filter(function (w) { return tk.indexOf(w) >= 0; }).length, sc = common ? 2 * common / (rk.length + tk.length) : 0;
    if (nabhNorm_(r.n) === nn) sc = 1; if (fixNorm && nabhNorm_(r.n) === fixNorm) sc = 2;
    if (sc > 0) out.push({ r: r, s: sc, pen: /cghs|echs|empanel/i.test(r.pg) ? 1 : 0, cm: cn && nabhNorm_(r.c) === cn ? 1 : 0 });
  });
  return out.sort(function (a, c) { return c.s - a.s || c.cm - a.cm || a.pen - c.pen || c.r.t - a.r.t; });
}
function nabhMapAll_() {
  var st = cghsLoad_(), dt = nabhDtStore_(), fix = nabhFixMap_(), by = {}, m = {}, n = 0, hit = 0;
  st.recs.forEach(function (r) {
    var cs = String(r.cs || '').split(',').map(function (x) { return x.trim(); }).filter(String), state = cs.length > 1 ? cs[cs.length - 1] : '', k = nabhStateKey_(state);
    if (!k) return;
    var b = by[k]; if (!b) { var list = nabhStateRecs_(state) || []; b = by[k] = { list: list, ix: nabhIndex_(list) }; }
    if (!b.list.length) return; n++;
    var res = nabhRank_(r.n, cs[0] || '', b.list, b.ix, fix[String(r.id || '') || nabhNorm_(r.n)]);
    if (!res[0] || res[0].s < 0.6) return;
    var rec = res[0].r, d = nabhDatesOf_(rec, dt);
    m[nabhMapKey_(r)] = [rec.id || '', d ? d[0] : (rec.f || 0), d ? d[1] : (rec.t || 0), rec.cert || '', rec.ph || '', rec.pg || '', rec.n]; hit++;
  });
  var d2 = { at: Date.now(), m: m }, str = JSON.stringify(d2);
  nabhMapFile_(true).setContent(str); _nabhMp = d2; bigCachePut_('nabhmap', str);
  try { props().setProperty('ANS_VER', String(Date.now())); } catch (e) {}
  return { matched: hit, of: n };
}
function nabhMapSafe_() { try { return nabhMapAll_(); } catch (e) { return { error: String(e.message || e) }; } }
// ── NABH certificate links are signed S3 addresses (X-Amz-...) that stop working after about 6 days.
// Each one is copied to Drive while it still works (nabhCertCacheRun) and the Drive link is sent instead.
function nabhCertExp_(u) {
  u = String(u || ''); if (!/X-Amz-Signature=/i.test(u)) return 0;
  var d = /X-Amz-Date=(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z/i.exec(u), e = /X-Amz-Expires=(\d+)/i.exec(u);
  return d && e ? Date.UTC(+d[1], +d[2] - 1, +d[3], +d[4], +d[5], +d[6]) + (+e[1]) * 1000 : 0;
}
function nabhCertBase_(u) { return String(u || '').split('?')[0]; }
var _nabhCc = null;
function nabhCertCacheLoad_() {
  if (_nabhCc) return _nabhCc;
  var d = null, raw = bigCacheGet_('nabhcc');
  if (raw) { try { d = JSON.parse(raw); } catch (e) {} }
  if (!d) { try { var f = nablFile_('__nabhcc.json', false); if (f) { raw = f.getBlob().getDataAsString() || '{}'; d = JSON.parse(raw); bigCachePut_('nabhcc', raw); } } catch (e2) {} }
  return (_nabhCc = d || {});
}
// The link to give out: normal links as they are; a signed link as its Drive copy, else as itself while valid, else nothing.
function nabhCertOut_(u) {
  u = String(u || ''); if (!u) return '';
  var exp = nabhCertExp_(u); if (!exp) return u;
  var id = nabhCertCacheLoad_()[nabhCertBase_(u)];
  if (id) return 'https://drive.google.com/file/d/' + id + '/view';
  return exp > Date.now() + 3600000 ? u : '';
}
function nabhCertFix_(row, i) {
  if (!row || !row[i]) return row || '';
  var c = nabhCertOut_(row[i]); if (c === row[i]) return row;
  var o = row.slice(); o[i] = c; return o;
}
function nabhCertFolder_() {
  var fo = webDumpFolder_() || extractDriveRoot_(), it = fo.getFoldersByName('NABH certificates');
  return it.hasNext() ? it.next() : fo.createFolder('NABH certificates');
}
function nabhCertCacheRun() {
  var t0 = Date.now(), cc = nabhCertCacheLoad_(), seen = {}, todo = [], saved = 0, fail = 0, now = Date.now();
  var add = function (u) { var b = nabhCertBase_(u), ex = nabhCertExp_(u); if (!u || !ex || ex < now + 60000 || cc[b] || seen[b]) return; seen[b] = 1; todo.push(u); };
  nabhAllRecs_().forEach(function (r) { add(r.cert); });
  try { var fl = nablFile_('__nabl_labs.json', false); if (fl) (JSON.parse(fl.getBlob().getDataAsString() || '{}').labs || []).forEach(function (x) { add(x[6]); }); } catch (eL) {}
  var fo = todo.length ? nabhCertFolder_() : null;
  for (var i = 0; fo && i < todo.length && Date.now() - t0 < 230000; i += 6) {
    var batch = todo.slice(i, i + 6), rr;
    try { rr = UrlFetchApp.fetchAll(batch.map(function (u) { return { url: u, muteHttpExceptions: true, headers: { 'User-Agent': NABH_UA } }; })); } catch (eF) { fail += batch.length; continue; }
    batch.forEach(function (u, q) {
      try {
        if (rr[q].getResponseCode() !== 200) { fail++; return; }
        var bl = rr[q].getBlob().setName((nabhCertBase_(u).split('/').pop() || 'certificate.pdf').replace(/[^\w.\-]/g, '_')), f = fo.createFile(bl);
        try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (eS) {}
        cc[nabhCertBase_(u)] = f.getId(); saved++;
      } catch (e) { fail++; }
    });
  }
  var left = Math.max(0, todo.length - saved - fail);
  if (saved) {
    nabhDatesLater_();
    var str = JSON.stringify(cc); nablFile_('__nabhcc.json', true).setContent(str); _nabhCc = cc; bigCachePut_('nabhcc', str);
    nabhMapSafe_(); nablMapSafe_();
  }
  try {
    ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'nabhCertCacheRun') ScriptApp.deleteTrigger(t); });
    if (left > 0) ScriptApp.newTrigger('nabhCertCacheRun').timeBased().after(60000).create();
  } catch (eT) {}
  return { saved: saved, failed: fail, left: left, total: todo.length };
}
function nabhDatesLater_() {
  try {
    ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'nabhDatesSync') ScriptApp.deleteTrigger(t); });
    ScriptApp.newTrigger('nabhDatesSync').timeBased().after(2 * 60000).create();
  } catch (e) {}
}
function nabhCertSchedule_() {
  try {
    ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'nabhCertCacheRun') ScriptApp.deleteTrigger(t); });
    ScriptApp.newTrigger('nabhCertCacheRun').timeBased().after(60000).create();
  } catch (e) {}
}
// ── NABL (medical laboratory) accreditation of CGHS hospitals / diagnostic centres. The list comes from
// deploy/nabl-snippet.js (CSV, first column "nabl_labs"); validity is "dd/mm/yyyy - dd/mm/yyyy".
// Row element 14 sent with the CGHS list = [Cert. No., valid from, valid upto, certificate link, NABL lab name, status].
function nablFile_(nm, create) {
  var fo = webDumpFolder_() || extractDriveRoot_(), it = fo ? fo.getFilesByName(nm) : DriveApp.getFilesByName(nm);
  if (it.hasNext()) return it.next();
  return create ? createOwned_(fo, nm, '{}', 'application/json') : null;
}
var _nablMp = null;
function nablMapLoad_() {
  if (_nablMp) return _nablMp;
  var d = null, raw = bigCacheGet_('nablmap');
  if (raw) { try { d = JSON.parse(raw); } catch (e) {} }
  if (!d) { try { var f = nablFile_('__nabl_map.json', false); if (f) { raw = f.getBlob().getDataAsString() || '{}'; d = JSON.parse(raw); bigCachePut_('nablmap', raw); } } catch (e2) {} }
  return (_nablMp = d && d.m ? d : { at: 0, m: {} });
}
function nablDay_(s) { var m = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(String(s || '')); return m ? Date.UTC(+m[3], +m[2] - 1, +m[1]) : 0; }
function nablImportRows_(rows) {
  var H = rows[0].map(function (x) { return String(x).replace(/^\ufeff/, '').trim().toLowerCase(); }), ix = function (n) { return H.indexOf(n); };
  var iN = ix('cab_name'), iC = ix('certificate_no'), iV = ix('validity'), iCt = ix('city'), iS = ix('state'), iL = ix('certificate_link'), iA = ix('application_status');
  if (iN < 0 || iV < 0) throw new Error('Columns cab_name and validity are needed. Found: ' + H.join(', '));
  var labs = [];
  rows.slice(1).forEach(function (r) {
    var v = String(r[iV] || '').split(/\s+-\s+/), f = nablDay_(v[0]), t = nablDay_(v[1]), nm = String(r[iN] || '').trim(); if (!nm || !(f || t)) return;
    labs.push([String(r[iC] || '').trim(), nm, f, t, String(r[iCt] || '').trim(), String(r[iS] || '').trim(), String(r[iL] || '').trim(), String(r[iA] || '').trim()]);
  });
  if (!labs.length) throw new Error('No laboratories with a name and validity were found.');
  nablFile_('__nabl_labs.json', true).setContent(JSON.stringify({ at: Date.now(), labs: labs }));
  try {
    ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'nablMapLater_') ScriptApp.deleteTrigger(t); });
    ScriptApp.newTrigger('nablMapLater_').timeBased().after(60 * 1000).create();
  } catch (e) { var r0 = nablMapSafe_(); return 'NABL list: ' + labs.length + ' laboratories saved. ' + (r0.error ? 'Matching failed: ' + r0.error : r0.matched + ' CGHS hospitals matched.'); }
  return 'NABL list: ' + labs.length + ' laboratories with validity saved. Matching them to the CGHS hospitals continues in the background (about a minute).';
}
function nablMapLater_() {
  try { ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'nablMapLater_') ScriptApp.deleteTrigger(t); }); } catch (e) {}
  return nablMapSafe_();
}
function nablMapAll_() {
  var f = nablFile_('__nabl_labs.json', false); if (!f) return { matched: 0, of: 0 };
  var labs = (JSON.parse(f.getBlob().getDataAsString() || '{}').labs || []), by = {};
  labs.forEach(function (x) { var k = nabhStateKey_(x[5]); if (!k) return; (by[k] = by[k] || { list: [] }).list.push({ n: x[1], c: x[4], pg: '', f: x[2], t: x[3], cert: x[6], id: x[0], st: x[7] }); });
  Object.keys(by).forEach(function (k) { by[k].ix = nabhIndex_(by[k].list); });
  var st = cghsLoad_(), m = {}, n = 0, hit = 0;
  st.recs.forEach(function (r) {
    var cs = String(r.cs || '').split(',').map(function (x) { return x.trim(); }).filter(String), state = cs.length > 1 ? cs[cs.length - 1] : '', b = by[nabhStateKey_(state)];
    if (!b) return; n++;
    var res = nabhRank_(r.n, cs[0] || '', b.list, b.ix, ''), x = res[0];
    if (!x || !(x.s >= 0.8 || (x.s >= 0.6 && x.cm))) return;
    m[nabhMapKey_(r)] = [x.r.id || '', x.r.f || 0, x.r.t || 0, x.r.cert || '', x.r.n, x.r.st || '']; hit++;
  });
  var d2 = { at: Date.now(), m: m }, str = JSON.stringify(d2);
  nablFile_('__nabl_map.json', true).setContent(str); _nablMp = d2; bigCachePut_('nablmap', str);
  try { props().setProperty('ANS_VER', String(Date.now())); } catch (e) {}
  return { matched: hit, of: n };
}
function nablMapSafe_() { try { return nablMapAll_(); } catch (e) { return { error: String(e.message || e) }; } }
function nabhFixMap_() { try { return JSON.parse(props().getProperty('NABH_FIX') || '{}'); } catch (e) { return {}; } }
// Match a CGHS hospital (name + "City, State") to the NABH record of the same hospital.
function nabhLookup_(b) {
  var cs = String(b.cs || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean), city = cs[0] || '', state = cs.length > 1 ? cs[cs.length - 1] : '';
  var name = String(b.name || ''); if (!name) return { ok: false, error: 'No hospital name.' };
  var key = String(b.id || '') || nabhNorm_(name), fix = nabhFixMap_()[key], tk = nabhToks_(name), nn = nabhNorm_(name);
  // The NABH search takes the state and a text: the first words of the name, then the first word alone.
  var list = nabhStateRecs_(state);
  if (!list) {
    if (!props().getProperty('NABH_PROXY_URL')) return { ok: false, error: 'NABH data for ' + (state || 'this state') + ' is not loaded yet. Open the DakSi Chrome updater and press Update now.' };
    var qw = nabhNorm_(name).split(' ').filter(function (w) { return w && !/^(the|dr|pvt|ltd)$/.test(w); });
    list = nabhList_(state, city, qw.slice(0, 3).join(' '));
    if (!list.length && qw.length > 1) list = nabhList_(state, city, qw[0]);
  }
  var cn = nabhNorm_(city);
  var sc = list.map(function (r) {
    var rk = nabhToks_(r.n), common = rk.filter(function (w) { return tk.indexOf(w) >= 0; }).length, s = common ? 2 * common / (rk.length + tk.length) : 0;
    if (nabhNorm_(r.n) === nn) s = 1; if (fix && nabhNorm_(r.n) === fix) s = 2;
    var pen = /cghs|echs|empanel/i.test(r.pg) ? 1 : 0;
    var cm = cn && nabhNorm_(r.c) === cn ? 1 : 0;
    return { r: r, s: s, pen: pen, cm: cm };
  }).filter(function (x) { return x.s > 0; }).sort(function (a, c) { return c.s - a.s || c.cm - a.cm || a.pen - c.pen || c.r.t - a.r.t; });
  var best = sc[0] && sc[0].s >= 0.6 ? sc[0] : null, seen = {}, cands = [];
  sc.forEach(function (x) { var k = nabhNorm_(x.r.n) + '|' + x.r.f; if (!seen[k] && cands.length < 6) { seen[k] = 1; cands.push(x.r); } });
  var dateErr = '';
  if (best) { var dd = nabhDatesFor_(best.r); if (dd) { best.r.f = dd[0]; best.r.t = dd[1]; if (!best.r.cert && dd[2]) best.r.cert = nabhAbs_(dd[2]); } }
  if (best && !best.r.f && !best.r.t && best.r.cert) { try { var dt = nabhDatesFromCert_(best.r.cert); best.r.f = dt[0]; best.r.t = dt[1]; } catch (eD) { dateErr = String(eD.message || eD); } }
  return { ok: true, dateErr: dateErr, found: !!best, rec: best ? best.r : null, fixed: !!(best && best.s === 2), cands: cands, total: list.length, at: Date.now(), link: NABH_PAGE };
}
function nabhAdmin_(b) {
  if (b.action === 'daksiNabhSetReq') {
    var q = {}; try { q = JSON.parse(String(b.req || '')); } catch (e) { return { ok: false, error: 'That is not valid JSON.' }; }
    if (!q.action) return { ok: false, error: 'The JSON needs an "action".' };
    props().setProperty('NABH_REQ', JSON.stringify(q));
  }
  if (b.action === 'daksiNabhFix') {
    var m = nabhFixMap_(); m[String(b.id || '') || nabhNorm_(b.name)] = nabhNorm_(b.pick);
    props().setProperty('NABH_FIX', JSON.stringify(m));
    nabhMapSafe_();
    return nabhLookup_(b);
  }
  if (b.action === 'daksiNabhExport') return nabhExport_();
  if (b.action === 'daksiNabhCerts') { var cr = nabhCertCacheRun(); return { ok: true, report: cr.saved + ' certificates copied to Drive' + (cr.failed ? ', ' + cr.failed + ' could not be opened (link expired)' : '') + (cr.left ? ', ' + cr.left + ' left, they continue in the background.' : '.') }; }
  if (b.action === 'daksiNabhMap') { var mp = nabhMapAll_(); return { ok: true, report: mp.matched + ' of ' + mp.of + ' CGHS hospitals matched to a NABH record.' }; }
  if (b.action === 'daksiNabhDates') {
    var r = nabhDatesSync(45000);
    return { ok: true, report: r.read + ' certificates read now' + (r.left ? '; ' + r.left + ' left, they continue in the background every 10 minutes.' : '; none left.') + (r.error ? ' Last message: ' + r.error : '') + ' [' + r.tm + ']' };
  }
  return { ok: true, report: nabhProbe_(b.state || 'Tamil Nadu', b.city || 'Chennai'), req: props().getProperty('NABH_REQ') || '' };
}
// Test: runs the saved request for one city; without a saved request lists what the NABH page uses.
function nabhProbe_(state, city) {
  var cfg = nabhReq_(), L = [];
  try {
    var fo = webDumpFolder_() || extractDriveRoot_(), it = fo.searchFiles("title contains '__nabh_'"), n = 0, tot = 0, last = 0;
    while (it.hasNext()) { var f = it.next(); try { var d = JSON.parse(f.getBlob().getDataAsString() || '{}'); n++; tot += (d.recs || []).length; last = Math.max(last, d.at || 0); } catch (e) {} }
    L.push(n ? 'NABH data from the Chrome updater: ' + tot + ' records in ' + n + ' states, last sent ' + Utilities.formatDate(new Date(last), 'Asia/Kolkata', 'd MMM yyyy, h:mm a') + '.' : 'No NABH data received yet. In the DakSi Chrome updater press Update now.');
  } catch (eF) { L.push('Could not list the NABH files: ' + (eF.message || eF)); }
  if (!props().getProperty('NABH_PROXY_URL')) return L.join('\n');
  if (cfg.action) {
    L.push(props().getProperty('NABH_REQ') ? 'Using the saved NABH request.' : 'Using the built-in request (get_hospitals).');
    try {
      var out = nabhRequest_(state, city, 'apollo', 1);
      L.push('Request "' + cfg.action + '" for "apollo" in ' + state + ': ' + out.length + ' NABH records read (site answered ' + _nabhCode + ').');
      out.slice(0, 3).forEach(function (r) { var f = function (t) { return t ? Utilities.formatDate(new Date(t), 'UTC', 'd MMM yyyy') : '?'; }; L.push('· ' + r.n + ' | ' + (r.pg || '-') + ' | ' + f(r.f) + ' to ' + f(r.t) + ' | ' + (r.cert ? 'certificate link found' : 'no certificate link')); });
      if (!out.length) L.push('Reply began: ' + _nabhRaw.slice(0, 300));
    } catch (e) { L.push('Request failed: ' + (e.message || e) + (_nabhRaw ? ' | Reply began: ' + _nabhRaw.slice(0, 200) : '')); }
    return L.join('\n');
  }
  var pg = UrlFetchApp.fetch(NABH_PAGE, { muteHttpExceptions: true, headers: { 'User-Agent': NABH_UA } }), html = pg.getContentText(), srcs = [];
  html.replace(/<script[^>]+src="([^"]+)"/gi, function (x, u) { u = nabhAbs_(u.replace(/^\/\//, 'https://')); if (u.indexOf('nabh.co') >= 0 && !/jquery|wp-includes|recaptcha|gtag/i.test(u)) srcs.push(u); return x; });
  var acts = {}, flds = {}, nonces = {}, scan = function (t) {
    t.replace(/['"]action['"]\s*[:,]\s*['"]([\w-]+)['"]/g, function (x, a) { acts[a] = 1; return x; });
    t.replace(/action=([\w-]+)/g, function (x, a) { acts[a] = 1; return x; });
    t.replace(/append\(\s*['"]([\w-]+)['"]/g, function (x, a) { flds[a] = 1; return x; });
    t.replace(/['"]([\w-]*nonce[\w-]*)['"]\s*:\s*['"](\w+)['"]/gi, function (x, a, v) { nonces[a] = v; return x; });
  };
  scan(html);
  srcs.slice(0, 12).forEach(function (u) { try { scan(UrlFetchApp.fetch(u, { muteHttpExceptions: true }).getContentText()); } catch (e) {} });
  return 'The page uses actions: ' + (Object.keys(acts).join(', ') || 'none found') + '. Form fields: ' + (Object.keys(flds).join(', ') || 'none found') + '. Nonce fields: ' + (Object.keys(nonces).join(', ') || 'none') + '.';
}
function nabhProbe() { var r = nabhProbe_('Tamil Nadu', 'Chennai'); Logger.log(r + '\n\nRaw reply head:\n' + _nabhRaw); }
var CGHS_Q = /cghs|hospital|empanel|nabh|nabl|wellness cent|diagnostic|eye (cent|hosp)|dental|speciality|specialty|\bhco\b/i;
var CGHS_STOP = { cghs: 1, hospital: 1, hospitals: 1, empanelled: 1, empaneled: 1, empanelment: 1, list: 1, under: 1, which: 1, what: 1, near: 1, city: 1, state: 1, available: 1, approved: 1, show: 1, give: 1, tell: 1, there: 1, are: 1, the: 1, for: 1, and: 1, with: 1 };
// Instant reply for "hospitals in <place>" questions: built straight from the
// list (complete, no Gemini call). The source opens the app's CGHS screen
// filtered to that place.
function cghsReply_(a) {
  var MAX = 150, recs = a.recs.slice(0, MAX);
  var asOf = a.live ? 'as read live from the CGHS site just now' : (a.at ? 'as per the CGHS list of ' + Utilities.formatDate(new Date(a.at), 'Asia/Kolkata', 'd MMM yyyy') : 'as per the CGHS list');
  var answer = 'There ' + (a.total === 1 ? 'is 1 CGHS empanelled hospital' : 'are ' + a.total + ' CGHS empanelled hospitals') + (a.narrowed ? ' matching your question' : '') + ' in ' + a.place + ', ' + asOf + ' [1].' +
    (a.total > MAX ? ' The first ' + MAX + ' are listed below; tap the source for the full list with filters.' : '');
  var groups = {}, order = [];
  recs.forEach(function (r) {
    var cn = a.cityName ? '' : (String(r.cs || '').split(',')[0].trim() || 'Other');
    if (!groups[cn]) { groups[cn] = []; order.push(cn); }
    var acc = r.a && r.a !== '-' ? r.a : '';
    groups[cn].push([r.n, acc, r.ph ? 'Ph ' + r.ph : ''].filter(String).join(' · '));
  });
  if (!a.cityName) order.sort(function (x, y) { return groups[y].length - groups[x].length || x.localeCompare(y); });
  var sections = order.map(function (cn) { return { heading: cn ? cn + ' (' + groups[cn].length + ')' : 'Hospitals', style: 'bullets', items: groups[cn] }; });
  var d = a.live ? 'read live just now' : 'CGHS list of ' + (a.at ? Utilities.formatDate(new Date(a.at), 'Asia/Kolkata', 'd MMM yyyy') : '');
  return { ok: true, covered: true, tags: ['CGHS'], answer: answer, sections: sections, quotes: [], instant: true,
    sources: [{ n: 1, web: true, tag: 'CGHS', cghs: { state: a.stateName || '', city: a.cityName || '' }, url: CGHS_PAGE,
      title: 'CGHS empanelled hospitals — ' + a.place, category: 'CGHS', date: d }] };
}
// Hospitals for a question. The place is taken from the "City/State" column
// itself: every part of it ("Visakhapatnam", "Andhra Pradesh") is a place name;
// the longest one found in the question wins. The last part is the state.
// Live for that state when the site has answered lately, else the saved copy.
// Returns null when it is not a CGHS question.
function cghsNorm_(s) { return ' ' + String(s || '').toLowerCase().replace(/[^a-z0-9\u0900-\u0D7F]+/g, ' ').replace(/\s+/g, ' ').trim() + ' '; }
function cghsParts_(cs) {
  var p = String(cs || '').split(',').map(function (x) { return cghsNorm_(x); }).filter(function (x) { return x.trim(); });
  return { city: p.length ? p[0] : '', state: p.length > 1 ? p[p.length - 1] : '', all: p };
}
var CGHS_PLACE_FIX = { ' ap ': ' andhra pradesh ', ' tn ': ' tamil nadu ', ' up ': ' uttar pradesh ', ' mp ': ' madhya pradesh ', ' hyd ': ' hyderabad ', ' vizag ': ' visakhapatnam ',
  ' bangalore ': ' bengaluru ', ' bombay ': ' mumbai ', ' madras ': ' chennai ', ' calcutta ': ' kolkata ', ' new delhi ': ' delhi ', ' trivandrum ': ' thiruvananthapuram ', ' orissa ': ' odisha ' };
function cghsAnswer_(q, tokens) {
  if (!CGHS_Q.test(q)) return null;
  var st = cghsLoad_(), ql = cghsNorm_(q);
  Object.keys(CGHS_PLACE_FIX).forEach(function (k) { if (ql.indexOf(k) >= 0) ql = ql.split(k).join(CGHS_PLACE_FIX[k]); });
  // Every place name in the list, with its kind and display form.
  var places = {};
  st.recs.forEach(function (r) {
    var raw = String(r.cs || '').split(',').map(function (x) { return x.trim(); }).filter(String);
    raw.forEach(function (x, i) {
      var k = cghsNorm_(x); if (k.trim().length < 3) return;
      var isState = raw.length > 1 && i === raw.length - 1;
      var pl = places[k] || (places[k] = { name: x, city: 0, state: 0, of: {} });
      if (pl.name === pl.name.toUpperCase() && x !== x.toUpperCase()) pl.name = x;
      if (isState) pl.state++; else { pl.city++; if (raw.length > 1) pl.of[cghsNorm_(raw[raw.length - 1])] = raw[raw.length - 1]; }
    });
  });
  // Spaces are optional: "tamilnadu", "andhrapradesh", "westbengal" match too.
  var qc = ql.replace(/\s+/g, '');
  var found = Object.keys(places).filter(function (k) { var kc = k.replace(/\s+/g, ''); return ql.indexOf(k) >= 0 || (kc.length >= 6 && qc.indexOf(kc) >= 0); }).sort(function (x, y) { return y.length - x.length; });
  // A state and a city both named: the city narrows within the state.
  var stateK = '', cityK = '';
  found.forEach(function (k) {
    var p = places[k];
    if (p.state >= p.city) { if (!stateK) stateK = k; } else if (!cityK) cityK = k;
  });
  if (cityK && stateK && cityK.indexOf(stateK) >= 0) stateK = '';
  var stateName = stateK ? places[stateK].name : '';
  if (cityK && !stateK) { var of = places[cityK].of, ok = Object.keys(of); if (ok.length === 1) stateName = of[ok[0]]; }
  var cityName = cityK ? places[cityK].name : '';
  // Live read of that state (only when the CGHS site has answered lately).
  var recs = st.recs, live = false;
  var siteOk = Date.now() - +(props().getProperty('CGHS_SITE_OK') || 0) < LIVE_OK_MS;
  if (siteOk && stateName) {
    var sc = (st.states || []).filter(function (s) { return cghsNorm_(s.n) === cghsNorm_(stateName); })[0];
    if (sc) { try { var lv = cghsFetchState_(sc.c, true); if (lv.length) { recs = lv; live = true; } } catch (eL) {} }
  }
  var list = recs;
  if (stateK || (stateName && cityK)) { var sk = cghsNorm_(stateName); list = list.filter(function (r) { return cghsParts_(r.cs).state === sk; }); }
  if (cityK) list = list.filter(function (r) { var p = cghsParts_(r.cs); return p.all.slice(0, Math.max(1, p.all.length - 1)).indexOf(cityK) >= 0; });
  if (!/suspend|de-?empanel|blacklist|withdraw|status|still|expired|revok/i.test(q)) {
    var emp = list.filter(function (r) { return !r.st || r.st === 'Empanelled' || /re-?empanel|revoked/i.test(r.st); });
    if (emp.length) list = emp;
  }
  var tc = function (s) { return s && s === s.toUpperCase() ? s.toLowerCase().replace(/\b[a-z]/g, function (m) { return m.toUpperCase(); }) : s; };
  cityName = tc(cityName); stateName = tc(stateName);
  var place = cityName || stateName;
  // Other words (speciality, NABH, hospital name) narrow the list only when
  // they actually pick out hospitals; "how many", "list all" etc. do not.
  var placeToks = (cghsNorm_(cityName) + cghsNorm_(stateName)).split(/\s+/);
  var rest = (tokens || []).filter(function (t) { return t.length > 2 && !CGHS_STOP[t] && placeToks.indexOf(t) < 0; });
  var scored = list.map(function (r) {
    var hay = (r.n + ' ' + r.a + ' ' + r.sp + ' ' + r.ad + ' ' + r.cs).toLowerCase(), n = 0;
    rest.forEach(function (t) { if (hay.indexOf(t) >= 0) n++; });
    return { r: r, n: n };
  });
  var hit = scored.filter(function (x) { return x.n > 0; });
  var narrow = hit.length > 0 && (!place || hit.length < list.length * 0.9);
  if (narrow) list = hit.sort(function (x, y) { return y.n - x.n || String(x.r.n).localeCompare(String(y.r.n)); }).map(function (x) { return x.r; });
  else if (!place) return null;
  else list = list.slice().sort(function (x, y) { return String(x.n).localeCompare(String(y.n)); });
  if (!list.length) return null;
  var full = list.length <= 25, rows = list.slice(0, 80).map(function (r) { return full ? cghsLine_(r) : [r.n, r.a, r.cs, r.ph].map(function (x) { return x || '-'; }).join(' | '); });
  return { place: place, total: list.length, lines: rows, compact: !full, live: live, at: st.at || 0, recs: list,
    cityName: cityName, stateName: stateName, narrowed: narrow };
}


// ══ DakSi training ════════════════════════════════════════════════════
// __daksi_training.json (extracted-posts Drive) holds:
//   notes: answers the admin taught { id, q, a, sources:[{id,title}], v, at }
//          v = embedding of the question, so similar wordings match too.
//   log:   questions to review { id, kind:'unanswered'|'down', q, answer, comment, n, at }
var DAKSI_FILE = '__daksi_training.json';
function daksiFile_(create) {
  var root = extractDriveRoot_();
  var it = root ? root.getFilesByName(DAKSI_FILE) : DriveApp.getFilesByName(DAKSI_FILE);
  if (it.hasNext()) return it.next();
  return create ? createOwned_(root, DAKSI_FILE, '{"notes":[],"log":[]}', 'application/json') : null;
}
function daksiLoad_() {
  var st = null;
  try { var f = daksiFile_(false); if (f) st = JSON.parse(f.getBlob().getDataAsString() || '{}'); } catch (e) {}
  st = st || {}; st.notes = st.notes || []; st.log = st.log || [];
  return st;
}
function daksiSave_(st) {
  st.updated = new Date().toISOString();
  try { props().setProperty('ANS_VER', String(Date.now())); } catch (eV) {}
  daksiFile_(true).setContent(JSON.stringify(st));
}
function daksiMatch_(notes, qv, tokens) {
  var out = [];
  (notes || []).forEach(function (nt) {
    var e = 0, k = 0;
    if (qv && nt.v && nt.v.length === qv.length) { for (var i = 0; i < qv.length; i++) e += nt.v[i] * qv[i]; }
    if (tokens && tokens.length) {
      var hay = String(nt.q || '').toLowerCase(), n = 0;
      tokens.forEach(function (t) { if (hay.indexOf(t) >= 0) n++; });
      k = n / tokens.length;
    }
    var s = Math.max(e, k * 0.8);
    if (s >= 0.7) out.push({ note: nt, s: s });
  });
  out.sort(function (a, b) { return b.s - a.s; });
  return out.slice(0, 2);
}
// ── FAQ: questions DakSi answered from the rulings, with the reply and the
// time it took. Kept in its own Drive file; added to by faqLog after an answer
// reaches a reader, using the saved reply (never text sent by the phone).
var FAQ_FILE = '__faq.json';
function faqFile_(create) {
  var fo = extractFolder_(), it = fo.getFilesByName(FAQ_FILE);
  if (it.hasNext()) return it.next();
  return create ? createOwned_(fo, FAQ_FILE, '[]', 'application/json') : null;
}
function faqLoad_() {
  var raw = bigCacheGet_('faq_all');
  if (raw) { try { return JSON.parse(raw); } catch (e) {} }
  var list = [];
  try { var f = faqFile_(false); if (f) list = JSON.parse(f.getBlob().getDataAsString() || '[]'); } catch (e2) {}
  try { bigCachePut_('faq_all', JSON.stringify(list), 21600); } catch (e3) {}
  return list;
}
function faqSave_(list) {
  var s = JSON.stringify(list);
  try { faqFile_(true).setContent(s); } catch (e) {}
  try { bigCachePut_('faq_all', s, 21600); } catch (e2) {}
}
function faqLog_(b) {
  try {
    var q = String((b && b.q) || '').trim().slice(0, 1200); if (!q) return { ok: true };
    var hit = CacheService.getScriptCache().get(askKey_(q)); if (!hit) return { ok: true, skipped: 'no saved reply' };
    var r = JSON.parse(hit);
    if (!r || !r.ok || r.covered === false || r.busy || !String(r.answer || '').trim()) return { ok: true, skipped: 'not a full answer' };
    var ms = Math.max(0, Math.min(120000, parseInt(b.ms, 10) || 0)), cached = !!b.cached;
    var lock = LockService.getScriptLock(); if (!lock.tryLock(3000)) return { ok: true, skipped: 'busy' };
    try {
      var list = faqLoad_(), key = q.toLowerCase().replace(/[^\w\u0900-\u0DFF]+/g, ' ').trim();
      var e = list.filter(function (x) { return x.k === key; })[0];
      var rec = { answer: String(r.answer).slice(0, 2500), sections: (r.sections || []).slice(0, 5).map(function (s) { return { heading: String(s.heading || '').slice(0, 120), items: (s.items || []).slice(0, 12).map(function (t) { return String(t).slice(0, 500); }) }; }),
        src: (r.sources || []).filter(function (s) { return !s.note; }).slice(0, 4).map(function (s) { return String(s.title || '').slice(0, 120); }).filter(String) };
      if (e) { e.n = (e.n || 1) + 1; e.at = Date.now(); e.answer = rec.answer; e.sections = rec.sections; e.src = rec.src; if (!cached && ms) e.ms = ms; if (!e.ms && r.ms && r.ms.total) e.ms = r.ms.total; }
      else list.push({ id: Utilities.getUuid().slice(0, 8), k: key, q: q, n: 1, at: Date.now(), ms: (!cached && ms) ? ms : ((r.ms && r.ms.total) || 0), answer: rec.answer, sections: rec.sections, src: rec.src });
      list.sort(function (a, b2) { return (b2.n || 1) - (a.n || 1) || b2.at - a.at; });
      faqSave_(list.slice(0, 150));
    } finally { lock.releaseLock(); }
    return { ok: true };
  } catch (err) { return { ok: false }; }
}
function daksiLogAdd_(x) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(4000)) return;
  try {
    var st = daksiLoad_(), key = String(x.q || '').toLowerCase().replace(/\s+/g, ' ').trim();
    if (!key) return;
    var hit = st.log.filter(function (l) { return l.kind === x.kind && String(l.q || '').toLowerCase().replace(/\s+/g, ' ').trim() === key; })[0];
    if (hit) { hit.n = (hit.n || 1) + 1; hit.at = Date.now(); if (x.answer) hit.answer = x.answer; if (x.comment) hit.comment = x.comment; }
    else st.log.push({ id: Utilities.getUuid().slice(0, 8), kind: x.kind, q: String(x.q).slice(0, 1200),
      answer: String(x.answer || '').slice(0, 1500), comment: String(x.comment || '').slice(0, 600), n: 1, at: Date.now() });
    st.log.sort(function (a, b) { return b.at - a.at; });
    st.log = st.log.slice(0, 300);
    daksiSave_(st);
  } catch (e) {} finally { lock.releaseLock(); }
}
function daksiFeedback_(b) {
  if (b.vote === 'down' && b.q) daksiLogAdd_({ kind: 'down', q: b.q, answer: b.answer, comment: b.comment });
  return { ok: true };
}
function daksiView_(st) {
  return { ok: true,
    notes: st.notes.map(function (n) { return { id: n.id, q: n.q, a: n.a, sources: n.sources || [], at: n.at, matched: !!(n.v && n.v.length) }; })
      .sort(function (a, b) { return b.at - a.at; }),
    log: st.log, web: (function () { try { return webView_(); } catch (e) { return []; } })(),
    cghs: (function () { try { cghsEnsureNightly_(); return cghsView_(); } catch (e) { return null; } })() };
}
function daksiAdmin_(b) {
  if (/^daksiWeb/.test(String(b.action || ''))) return webAdmin_(b);
  if (/^daksiNabh/.test(String(b.action || ''))) { try { return nabhAdmin_(b); } catch (eNb) { return { ok: false, error: String(eNb.message || eNb) }; } }
  if (/^daksiCghs/.test(String(b.action || ''))) { try { return cghsAdmin_(b, false); } catch (eCg) { return { ok: false, error: String(eCg.message || eCg) }; } }
  if (b.action === 'daksiFaqDel') { var fl = faqLoad_().filter(function (e) { return e.id !== b.id; }); faqSave_(fl); return { ok: true, items: fl }; }
  if (b.action === 'daksiAdmin') return daksiView_(daksiLoad_());
  if (b.action === 'daksiDraft') return daksiDraft_(b);
  var v = null, pending = false;
  if (b.action === 'daksiTeach') {
    var nt = b.note || {}, q = String(nt.q || '').trim().slice(0, 1200), a = String(nt.a || '').trim().slice(0, 6000);
    if (!q || !a) return { ok: false, error: 'Type both the question and the answer.' };
    // Embedded before taking the lock: the call can wait on the rate limit.
    try { v = gemEmbed_([q], 'RETRIEVAL_QUERY')[0].map(function (x) { return Math.round(x * 1000) / 1000; }); } catch (eE) { pending = true; }
  }
  var lock = LockService.getScriptLock();
  try { lock.waitLock(15000); } catch (eL) { return { ok: false, error: 'busy, try again' }; }
  try {
    var st = daksiLoad_();
    if (b.action === 'daksiTeach') {
      var id = String((b.note || {}).id || '') || Utilities.getUuid().slice(0, 8);
      var rec = { id: id, q: q, a: a, at: Date.now(), v: v,
        sources: ((b.note || {}).sources || []).filter(function (s) { return s && s.id; }).slice(0, 5).map(function (s) { return { id: String(s.id), title: String(s.title || '').slice(0, 300) }; }) };
      var i = st.notes.map(function (n) { return n.id; }).indexOf(id);
      if (i >= 0) { if (!rec.v && st.notes[i].q === q) rec.v = st.notes[i].v; st.notes[i] = rec; } else st.notes.push(rec);
      var drop = b.logIds || [];
      st.log = st.log.filter(function (l) { return drop.indexOf(l.id) < 0; });
    } else if (b.action === 'daksiForget') {
      st.notes = st.notes.filter(function (n) { return n.id !== b.id; });
    } else if (b.action === 'daksiDismiss') {
      st.log = st.log.filter(function (l) { return l.id !== b.id; });
    }
    daksiSave_(st);
    var out = daksiView_(st); out.pendingEmbed = pending;
    return out;
  } finally { lock.releaseLock(); }
}

// Teach window: drafts the answer from an uploaded PDF and/or the chosen rulings.
// Output uses the editor's format: "## Heading", "- bullet", "1. step", "> quote".
function daksiDraft_(b) {
  try { gemKey_(); } catch (eK) { return { ok: false, error: 'GEMINI_API_KEY is not set in Script properties.' }; }
  var q = String(b.q || '').trim().slice(0, 1200);
  var parts = [], names = [];
  var pdf = b.pdf || null;
  if (pdf && pdf.data) {
    if (String(pdf.data).length > 24 * 1024 * 1024) return { ok: false, error: 'The PDF is too large (over 18 MB).' };
    parts.push({ inline_data: { mime_type: String(pdf.mime || 'application/pdf'), data: String(pdf.data) } });
    names.push(String(pdf.name || 'Uploaded PDF'));
  }
  (b.sources || []).slice(0, 5).forEach(function (s) {
    if (!s || !s.id) return;
    var t = '';
    try { var o = getOverrides()[s.id]; if (o && o.text) t = o.text; } catch (e0) {}
    if (t.replace(/\s+/g, '').length < 80) { try { var tc = getTextCache()[s.id]; if (tc) t = typeof tc === 'string' ? tc : (tc.text || ''); } catch (e1) {} }
    if (t.replace(/\s+/g, '').length < 80) { try { var ex = extractText(s.id); t = (ex && ex.text) || ''; } catch (e2) {} }
    t = String(t).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/[ \t]+/g, ' ').trim().slice(0, 30000);
    if (t) { parts.push({ text: 'RULING: ' + (s.title || s.id) + '\n\n' + t }); names.push(String(s.title || 'Ruling')); }
  });
  if (!parts.length) return { ok: false, error: 'Upload a PDF or choose a ruling first.' };
  var sys = 'You help an admin teach DakSi, the India Post rulings assistant, a correct answer. ' +
    'Read the WHOLE document(s) supplied, including annexures and tables. ' +
    (q ? 'Answer the question asked, using only those documents. ' : 'No question was given: write a summary of the document(s) that answers what postal staff would most likely ask. ') +
    'Write in formal English for postal staff. Format, one item per line: start with one short paragraph that answers directly; then use "## " for a short heading, "- " for a bullet point, "1. ", "2. " for procedure steps, and "> " for an exact short quotation from the order. ' +
    'Give exact rates, amounts, limits, conditions, effective dates and the order number and date. Never invent figures or references. No bold markers or other markdown.';
  parts.push({ text: q ? 'QUESTION: ' + q : 'Summarise the document(s) above.' });
  var g = gemRun_({ systemInstruction: { parts: [{ text: sys }] }, contents: [{ role: 'user', parts: parts }], generationConfig: { temperature: 0.1, maxOutputTokens: 4096 } }, { maxTries: 3, budgetMs: 120000 });
  if (g.error) return { ok: false, error: g.error };
  var a = String(g.text || '').replace(/\*\*/g, '').replace(/^\s*[\*•]\s+/gm, '- ').replace(/^#{1,6}\s*/gm, '## ').trim();
  if (!a) return { ok: false, error: 'No answer came back. Try again.' };
  return { ok: true, a: a.slice(0, 6000), from: names };
}

// ══ Extract with layout ═══════════════════════════════════════════════
// Gemini reads the original PDF / image and returns the document as simple
// HTML that keeps its layout: numbered and bulleted items (with their level),
// indents, alignment, bold/underline and tables. The app turns the list items
// into its own auto-numbered paragraphs. The result is only shown in the
// editor; nothing is saved until the admin presses Save.
var LAYOUT_PROMPT = [
  'Convert this Government of India office document (order, circular, office memorandum) into HTML for a web page.',
  'TEXT: copy every word exactly as printed, in the original order and language. Do not correct spelling, do not summarise, translate, add or leave out anything (keep page headers only once, drop page numbers and repeated running headers/footers). Keep numbers, amounts, dates and file numbers exactly.',
  'OUTPUT only HTML, no markdown fences, no explanations. Allowed tags: p, b, u, i, br, table, tr, td, th, a. No other tags, no class, no CSS except the attributes below.',
  'Every line or paragraph is one <p>. Alignment: add style="text-align:center" (letterhead, titles), "text-align:right" (date, place, signature block) or "text-align:justify" (body paragraphs). Leave left-aligned lines without style.',
  'Indented paragraphs that are not list items: add data-indent="1" (or 2, 3 for deeper).',
  'List items (a paragraph that starts with a number, letter, roman numeral or bullet): put the marker ONLY in attributes and leave it OUT of the text: <p data-list="STYLE" data-level="N" data-num="K">text</p>. data-level is 0 for the outermost list, 1 for items nested under it, and so on. data-num is the number the item shows (1, 2, 3 … also for letters and roman numerals: a=1, b=2, iv=4).',
  'STYLE is exactly one of: decimal "1.", paren "1)", bracket "(1)", alpha "a.", alpha-paren "a)", alpha-bracket "(a)", upper-alpha "A.", upper-alpha-paren "A)", roman "i.", roman-rparen "i)", roman-paren "(i)", upper-roman "I.", upper-roman-paren "(I)", disc (bullet •), dash (–).',
  'FORMATTING: most of the text in these documents is regular weight. Use <b>…</b> ONLY for words printed clearly heavier than the body text around them — typically the title, "OFFICE MEMORANDUM", the Subject line, a bold paragraph heading, or a few bold words inside a sentence. Ordinary body paragraphs, list items, addresses and the signature block are NOT bold unless they are visibly heavier. When unsure, do not bold. Underlined text goes in <u>…</u>, italic in <i>…</i>. Use only <b>, <u>, <i> for this, never CSS, <strong> or font tags.',
  'TABLES: anything printed in rows and columns is a <table> — with or without ruling lines, including rate charts, schedules, statements, annexures (Annexure I, Annexure II …), proformas and forms, and "S.No. / Item / Rate" style lists. Every table in an annexure must come out as a <table>, even on a scanned or landscape page. First row of column headings as <th>, every cell its own <td> (one row per <tr>, never merge rows into one cell), empty cells as <td></td>, merged cells with colspan / rowspan. Never write a table as paragraphs, tabs or spaces. Text inside a cell may use <b> and <br>.',
  'Keep "To", "Copy to" address lines one per <p>.'
].join('\n');

function layoutExtract_(id) {
  try { gemKey_(); } catch (e0) { return { ok: false, error: 'GEMINI_API_KEY is not set in Script properties.' }; }
  var f; try { f = DriveApp.getFileById(id); } catch (e) { return { ok: false, error: 'File not found in Drive.' }; }
  var mime = f.getMimeType(), blob;
  try {
    if (mime === MimeType.GOOGLE_DOCS) blob = f.getAs(MimeType.PDF);
    else if (/pdf|image\//.test(mime)) blob = f.getBlob();
    else return { ok: false, error: 'Only PDF, image or Google Doc files can be read this way (' + mime + ').' };
  } catch (e1) { return { ok: false, error: 'Could not read the file: ' + e1 }; }
  var bytes = blob.getBytes();
  if (bytes.length > 18 * 1024 * 1024) return { ok: false, error: 'The file is too large (over 18 MB).' };
  var payload = {
    contents: [{ role: 'user', parts: [
      { inline_data: { mime_type: blob.getContentType() || mime, data: Utilities.base64Encode(bytes) } },
      { text: LAYOUT_PROMPT } ] }],
    generationConfig: { temperature: 0, maxOutputTokens: 32768 } };
  var g = gemRun_(payload, { maxTries: 2, budgetMs: 150000 });
  if (g.error) return { ok: false, error: g.error };
  var html = String(g.text || '').replace(/^\s*```(?:html)?\s*/i, '').replace(/\s*```\s*$/, '')
    .replace(/<(script|style|iframe|object)[\s\S]*?<\/\1>/gi, '').replace(/\son\w+="[^"]*"/gi, '');
  if (!/<p[\s>]/i.test(html)) return { ok: false, error: 'Gemini did not return a document.' };
  // Kept short on purpose: the Gemini call is the slow part and Apps Script
  // stops a request after 6 minutes. The first extraction (with its bold runs
  // and PDF links) is fetched separately with action "layoutOrig".
  return { ok: true, html: html, model: g.model, truncated: g.finish === 'MAX_TOKENS' };
}

// The first extraction of a file (Drive conversion / OCR, with the PDF's link
// annotations already attached), read straight from its cache file.
function layoutOrig_(id) {
  var orig = '';
  try { var cf = docCacheFolder_().getFilesByName(id + '.json'); if (cf.hasNext()) { var cd = JSON.parse(cf.next().getBlob().getDataAsString() || 'null'); orig = (cd && cd.html) || ''; } } catch (eO) {}
  if (!orig) { try { var r = extractTextRaw_(id); orig = (r && r.html) || ''; } catch (eR) {} }
  if (orig.length > 400000) orig = '';
  return { ok: true, html: orig };
}

// Last "Extract with layout" result per file, for the app to collect when the
// reply itself did not arrive.
function layoutSave_(id, r, kind) {
  var fo = docCacheFolder_(), name = id + '.' + (kind || 'layout') + '.json';
  var data = JSON.stringify({ at: Date.now(), r: r });
  var it = fo.getFilesByName(name);
  if (it.hasNext()) it.next().setContent(data); else fo.createFile(name, data, 'application/json');
}
function layoutResult_(id, since, kind) {
  try {
    var it = docCacheFolder_().getFilesByName(id + '.' + (kind || 'layout') + '.json');
    if (!it.hasNext()) return { ok: true, pending: true };
    var d = JSON.parse(it.next().getBlob().getDataAsString() || 'null');
    if (!d || !d.r || (since && d.at < since)) return { ok: true, pending: true };
    return { ok: true, result: d.r, at: d.at };
  } catch (e) { return { ok: true, pending: true }; }
}


// ── Google Search Console: indexing status of every post ──────────────
// Google allows no automatic "index this" for blog posts. What can be
// automated is the check: gscCheckIndex() asks Search Console's URL Inspection
// API for each post's status, keeps the results in the "__rulings_google_index"
// sheet, and emails the admin the ten posts most worth a manual "Request
// indexing" today. Setup (once):
//   1. Apps Script › Project Settings › Google Cloud Platform project: link a
//      standard project, and in that project enable "Google Search Console API".
//   2. The deploying account (<project account>) must be an owner or full
//      user of the property https://postalrulings.blogspot.com/ in Search Console.
//   3. Run installGscTrigger() once from the editor (approve the new permission).
// Quota: 2,000 inspections a day per property; each run checks up to 150.
var GSC_SITE  = 'https://postalrulings.blogspot.com/';
var GSC_SHEET = '__rulings_google_index';
var GSC_COLS  = ['URL', 'Title', 'Google status', 'Verdict', 'Last crawled', 'Checked on', 'Google canonical'];

function gscSheet_() {
  var ss = null, it = DriveApp.getFilesByName(GSC_SHEET);
  if (it.hasNext()) ss = SpreadsheetApp.open(it.next());
  if (!ss) ss = SpreadsheetApp.create(GSC_SHEET);
  var sh = ss.getSheets()[0];
  if (sh.getLastRow() < 1) { sh.appendRow(GSC_COLS); sh.setFrozenRows(1); sh.getRange(1, 1, 1, GSC_COLS.length).setFontWeight('bold'); }
  return sh;
}

function gscInspect_(url) {
  var res = UrlFetchApp.fetch('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    payload: JSON.stringify({ inspectionUrl: url, siteUrl: GSC_SITE, languageCode: 'en-IN' })
  });
  var code = res.getResponseCode(), body = res.getContentText();
  if (code === 429) return { retry: true };
  if (code < 200 || code >= 300) throw new Error('Search Console API ' + code + ': ' + body.slice(0, 300));
  var r = (JSON.parse(body || '{}').inspectionResult || {}).indexStatusResult || {};
  return { status: r.coverageState || 'Unknown', verdict: r.verdict || '', crawled: r.lastCrawlTime || '', canonical: r.googleCanonical || '' };
}

// Order of priority for a manual "Request indexing".
function gscRank_(status) {
  var s = String(status || '').toLowerCase();
  if (s.indexOf('indexed') >= 0 && s.indexOf('not indexed') < 0) return 9;
  if (s.indexOf('unknown') >= 0) return 0;
  if (s.indexOf('discovered') >= 0) return 1;
  if (s.indexOf('crawled') >= 0) return 2;
  return 3;
}

// Tells Google about every post: the blog's own sitemap plus its feed in pages
// of 500 posts. Google reads a submitted sitemap again each time it changes,
// so new and edited posts are found without waiting to be discovered by links.
// Runs every morning with the index check, and after each publish (at most once
// an hour). Needs the "webmasters" permission (appsscript.json).
function gscSubmitSitemaps_(force) {
  var cache = CacheService.getScriptCache();
  if (!force && cache.get('GSC_SM')) return { skipped: true };
  var n = 0; try { n = allBloggerPosts_(false).length; } catch (e) {}
  var paths = ['sitemap.xml', 'atom.xml?redirect=false&start-index=1&max-results=500'];
  for (var s = 501; s <= n; s += 500) paths.push('atom.xml?redirect=false&start-index=' + s + '&max-results=500');
  var done = [], failed = [];
  paths.forEach(function (p) {
    var res = UrlFetchApp.fetch('https://www.googleapis.com/webmasters/v3/sites/' + encodeURIComponent(GSC_SITE) + '/sitemaps/' + encodeURIComponent(GSC_SITE + p), {
      method: 'put', muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } });
    var c = res.getResponseCode();
    if (c >= 200 && c < 300) done.push(p); else failed.push(p + ' (' + c + ')');
  });
  if (done.length) cache.put('GSC_SM', '1', 3600);
  props().setProperty('GSC_SITEMAPS', JSON.stringify({ at: Date.now(), done: done.length, failed: failed }));
  return { done: done, failed: failed };
}

function gscCheckIndex() {
  try { gscSubmitSitemaps_(true); } catch (eSm) {}
  var t0 = Date.now(), sh = gscSheet_();
  var posts = [{ url: GSC_SITE, title: 'Home page' }].concat(allBloggerPosts_(true).map(function (x) { return { url: x.url, title: x.title }; }));
  var data = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, GSC_COLS.length).getValues() : [];
  var row = {}; data.forEach(function (r, i) { row[r[0]] = i; });
  posts.forEach(function (p) { if (!(p.url in row)) { row[p.url] = data.length; data.push([p.url, p.title, '', '', '', '', '']); } else data[row[p.url]][1] = p.title; });
  var live = {}; posts.forEach(function (p) { live[p.url] = 1; });
  data = data.filter(function (r) { return live[r[0]]; });
  // Never checked first, then not-indexed by oldest check, then indexed posts
  // not checked for a week.
  var week = Date.now() - 7 * 86400000;
  var queue = data.filter(function (r) { return !r[5] || gscRank_(r[2]) < 9 || new Date(r[5]).getTime() < week; })
    .sort(function (a, b) { return (a[5] ? 1 : 0) - (b[5] ? 1 : 0) || (new Date(a[5] || 0) - new Date(b[5] || 0)); });
  var done = 0, err = '';
  for (var i = 0; i < queue.length && done < 150 && Date.now() - t0 < 300000; i++) {
    try {
      var g = gscInspect_(queue[i][0]);
      if (g.retry) { Utilities.sleep(5000); i--; continue; }
      queue[i][2] = g.status; queue[i][3] = g.verdict; queue[i][4] = g.crawled ? new Date(g.crawled) : '';
      queue[i][5] = new Date(); queue[i][6] = g.canonical; done++;
    } catch (e) { err = String(e.message || e); break; }
  }
  data.sort(function (a, b) { return gscRank_(a[2]) - gscRank_(b[2]) || String(a[1]).localeCompare(String(b[1])); });
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, GSC_COLS.length).clearContent();
  if (data.length) sh.getRange(2, 1, data.length, GSC_COLS.length).setValues(data);
  var sum = gscSummary_(data);
  sum.checkedThisRun = done; if (err) sum.error = err;
  try { gscMail_(sum); } catch (eM) {}
  props().setProperty('GSC_LAST', JSON.stringify({ at: Date.now(), checked: done, error: err }));
  return sum;
}

function gscSummary_(data) {
  if (!data) { var sh = gscSheet_(); data = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, GSC_COLS.length).getValues() : []; }
  var counts = {}, indexed = 0;
  data.forEach(function (r) { var s = r[2] || 'Not checked yet'; counts[s] = (counts[s] || 0) + 1; if (gscRank_(r[2]) === 9) indexed++; });
  var todo = data.filter(function (r) { return r[2] && gscRank_(r[2]) < 9; }).slice(0, 10).map(function (r) { return { url: r[0], title: r[1], status: r[2] }; });
  var last = {}; try { last = JSON.parse(props().getProperty('GSC_LAST') || '{}'); } catch (e) {}
  var url = ''; try { url = gscSheet_().getParent().getUrl(); } catch (e2) {}
  return { ok: true, total: data.length, indexed: indexed, counts: counts, requestToday: todo, lastRun: last.at || null, lastError: last.error || '', sheet: url };
}

function gscMail_(s) {
  var lines = ['Google index status for ' + GSC_SITE, '', 'Indexed: ' + s.indexed + ' of ' + s.total + ' pages', ''];
  Object.keys(s.counts).forEach(function (k) { lines.push(k + ': ' + s.counts[k]); });
  lines.push('', 'Request indexing for these today (Search Console › URL Inspection › paste the address › Request indexing):', '');
  s.requestToday.forEach(function (t, i) { lines.push((i + 1) + '. ' + t.title + ' (' + t.status + ')', '   ' + t.url); });
  if (s.error) lines.push('', 'The check stopped with an error: ' + s.error);
  lines.push('', 'Full list: ' + s.sheet);
  MailApp.sendEmail(ADMIN_EMAIL, 'Postal Rulings: ' + s.indexed + ' of ' + s.total + ' pages on Google', lines.join('\n'));
}

// Run once from the editor: checks every morning at 6 and emails the summary.
function installGscTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'gscCheckIndex') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('gscCheckIndex').timeBased().atHour(6).everyDays(1).create();
  return gscCheckIndex();
}
