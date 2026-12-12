# Downloads the CGHS hospital list from the app's Apps Script endpoint (config.json), pages 1..N,
# and writes all rows to server_rows.json (or the path given as the first argument).
import json, os, sys, time, urllib.request, urllib.error
sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
ENDPOINT = json.load(open(os.path.join(ROOT, "config.json"), encoding="utf-8"))["endpoint"]
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None
def get_page(page):
    body = json.dumps({"action": "cghsList", "page": page}).encode("utf-8")
    req = urllib.request.Request(ENDPOINT, data=body, method="POST",
                                 headers={"Content-Type": "text/plain;charset=utf-8", "User-Agent": UA})
    opener = urllib.request.build_opener(NoRedirect)
    try:
        raw = opener.open(req, timeout=300).read()
    except urllib.error.HTTPError as e:
        loc = e.headers.get("Location")
        if e.code not in (301, 302, 303, 307, 308) or not loc:
            raise
        raw = urllib.request.urlopen(urllib.request.Request(loc, headers={"User-Agent": UA}), timeout=300).read()
    return json.loads(raw.decode("utf-8"))
def fetch_with_retry(page):
    last = None
    for attempt in range(3):
        try:
            return get_page(page)
        except Exception as e:
            last = e
            time.sleep(10 * (attempt + 1))
    raise last
if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "server_rows.json")
    first = fetch_with_retry(1)
    pages = int(first.get("pages") or 1)
    rows = list(first.get("rows") or [])
    for p in range(2, pages + 1):
        rows += fetch_with_retry(p).get("rows") or []
    json.dump(rows, open(out, "w", encoding="utf-8"), ensure_ascii=False)
    print("pages", pages, "rows", len(rows), "written", out)
