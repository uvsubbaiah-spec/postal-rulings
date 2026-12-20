import json, os, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "nabl_pages")
URL = "https://nabl-india.org/wp-admin/admin-ajax.php"
NONCE = "79eb1d2dbc"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"
TOTAL = int(sys.argv[1]) if len(sys.argv) > 1 else 469
def fetch(page):
    fn = os.path.join(OUT, "%04d.json" % page)
    if os.path.exists(fn) and os.path.getsize(fn) > 100:
        return "skip"
    body = urllib.parse.urlencode({"action": "nabl_rds_frontend_search", "nonce": NONCE, "page": page,
                                   "per_page": 25, "include_markers": 0, "country": "India"}).encode()
    last = ""
    for attempt in range(4):
        try:
            req = urllib.request.Request(URL, data=body, headers={
                "User-Agent": UA, "Referer": "https://nabl-india.org/lab-accreditation/",
                "Origin": "https://nabl-india.org", "X-Requested-With": "XMLHttpRequest",
                "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8"})
            with urllib.request.urlopen(req, timeout=90) as r:
                raw = r.read().decode("utf-8", "replace")
            d = json.loads(raw)
            if d.get("success") and d.get("data", {}).get("items") is not None:
                with open(fn, "w", encoding="utf-8") as f: f.write(raw)
                return "ok"
            last = raw[:150]
        except Exception as e:
            last = str(e)[:120]
        time.sleep(1.5 * (attempt + 1))
    return "FAIL %d: %s" % (page, last)
if __name__ == "__main__":
    fails = []
    done = 0
    with ThreadPoolExecutor(max_workers=3) as ex:
        for res in ex.map(fetch, range(1, TOTAL + 1)):
            done += 1
            if res.startswith("FAIL"): fails.append(res)
            if done % 50 == 0: print("progress", done, flush=True)
            time.sleep(0.2)
    print("done", done, "fails", len(fails), fails[:5], flush=True)
