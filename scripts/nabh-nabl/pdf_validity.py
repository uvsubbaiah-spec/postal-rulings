import json, os, re, subprocess, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__))
TMP = os.path.join(HERE, "certs"); os.makedirs(TMP, exist_ok=True)
OUT = os.path.join(HERE, "validity.json")
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"
MON = {m: i for i, m in enumerate("jan feb mar apr may jun jul aug sep oct nov dec".split(), 1)}
DATE = r"([A-Za-z]{3,9}\.?\s+\d{1,2}(?:st|nd|rd|th)?,?\s*\d{4}|\d{1,2}\s*[-./]\s*\d{1,2}\s*[-./]\s*\d{4}|\d{1,2}\s+[A-Za-z]{3,9}\.?,?\s+\d{4})"
def iso(s):
    s = " ".join(s.strip().replace(",", " ").split())
    m = re.match(r"([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?\s+(\d{4})$", s)
    if m and m.group(1)[:3].lower() in MON:
        return f"{m.group(3)}-{MON[m.group(1)[:3].lower()]:02d}-{int(m.group(2)):02d}"
    m = re.match(r"(\d{1,2})\s+([A-Za-z]{3,9})\.?\s+(\d{4})$", s)
    if m and m.group(2)[:3].lower() in MON:
        return f"{m.group(3)}-{MON[m.group(2)[:3].lower()]:02d}-{int(m.group(1)):02d}"
    m = re.match(r"(\d{1,2})\s*[-./]\s*(\d{1,2})\s*[-./]\s*(\d{4})$", s)
    if m:
        return f"{m.group(3)}-{int(m.group(2)):02d}-{int(m.group(1)):02d}"
    return None
def parse_text(t):
    frm = re.search(r"Valid\s*from\s*[:\-]?\s*" + DATE, t, re.I)
    thr = re.search(r"Valid\s*(?:thru|through|till|upto|up\s*to|to|until)\s*[:\-]?\s*" + DATE, t, re.I)
    return (iso(frm.group(1)) if frm else None, iso(thr.group(1)) if thr else None,
            (frm.group(0) if frm else "") + " | " + (thr.group(0) if thr else ""))
def work(item):
    url = item["url"]
    fn = os.path.join(TMP, re.sub(r"[^A-Za-z0-9]+", "_", url)[-120:] + ".pdf")
    for attempt in range(3):
        try:
            req = urllib.request.Request(url.replace(" ", "%20"), headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=90) as r, open(fn, "wb") as f:
                f.write(r.read())
            break
        except Exception as e:
            err = str(e)[:100]; time.sleep(2 * (attempt + 1))
    else:
        return {"id": item["id"], "url": url, "ok": False, "error": "download: " + err}
    try:
        txt = subprocess.run(["pdftotext", "-layout", "-l", "2", fn, "-"], capture_output=True, encoding="utf-8", errors="replace", timeout=60).stdout or ""
    except Exception as e:
        txt = ""
    frm, thr, raw = parse_text(txt)
    try: os.remove(fn)
    except Exception: pass
    ok = bool(thr)
    return {"id": item["id"], "url": url, "from": frm, "to": thr, "raw": raw.strip()[:200], "ok": ok, "chars": len(txt)}
if __name__ == "__main__":
    src = sys.argv[1]
    items = json.load(open(src, encoding="utf-8"))
    done = json.load(open(OUT, encoding="utf-8")) if os.path.exists(OUT) else {}
    todo = [i for i in items if i["url"] not in done]
    print("to fetch", len(todo), "already", len(done), flush=True)
    with ThreadPoolExecutor(max_workers=3) as ex:
        for k, res in enumerate(ex.map(work, todo), 1):
            done[res["url"]] = res
            if k % 25 == 0 or k == len(todo):
                json.dump(done, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=0)
                print("progress", k, "/", len(todo), flush=True)
    json.dump(done, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=0)
    ok = sum(1 for v in done.values() if v.get("ok"))
    print("parsed with valid-to:", ok, "of", len(done), flush=True)
