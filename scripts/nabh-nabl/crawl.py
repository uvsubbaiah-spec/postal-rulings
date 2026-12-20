import json, os, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "pages")
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"
URL = "https://nabh.co/wp-admin/admin-ajax.php"
def fetch(p):
    fn = os.path.join(OUT, f"{p:04d}.json")
    if os.path.exists(fn) and os.path.getsize(fn) > 1000:
        return p, "cached"
    body = urllib.parse.urlencode({"action": "get_hospitals", "page": p}).encode()
    for attempt in range(4):
        try:
            req = urllib.request.Request(URL, data=body, headers={"User-Agent": UA, "Referer": "https://nabh.co/find-a-healthcare-organisation/", "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8"})
            with urllib.request.urlopen(req, timeout=60) as r:
                raw = r.read()
            json.loads(raw.decode("utf-8"))  # validate
            with open(fn, "wb") as f: f.write(raw)
            time.sleep(0.2)
            return p, "ok"
        except Exception as e:
            err = str(e)[:80]
            time.sleep(2 * (attempt + 1))
    return p, "FAIL " + err
if __name__ == "__main__":
    total = int(sys.argv[1]) if len(sys.argv) > 1 else 870
    with ThreadPoolExecutor(max_workers=4) as ex:
        results = list(ex.map(fetch, range(1, total + 1)))
    fails = [r for r in results if r[1].startswith("FAIL")]
    print("done", len(results), "fails", len(fails), fails[:10], flush=True)
