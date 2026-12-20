import json, os, re, sys, html
sys.stdout.reconfigure(encoding="utf-8")
from html.parser import HTMLParser
PAGES = os.path.join(os.path.dirname(os.path.abspath(__file__)), "pages")
def text(s):
    s = re.sub(r"<[^>]+>", " ", s); return re.sub(r"\s+", " ", html.unescape(s)).strip()
def parse_card(c):
    def col(cls):
        m = re.search(r'<div class="hs-col ' + cls + r'"[^>]*>(.*?)</div>\s*(?=<div class="hs-col|\s*</div>\s*</div>\s*$|\Z)', c, re.S)
        return m.group(1) if m else ""
    name_m = re.search(r'<a title="Download Certificate and Scope" href="([^"]+)"[^>]*>(.*?)</a>', c, re.S)
    cert = html.unescape(name_m.group(1)) if name_m else ""
    name = text(name_m.group(2)) if name_m else ""
    addr_m = re.search(r'<div class="hs-col hs-col-2">(.*?)</div>', c, re.S)
    addr = text(addr_m.group(1)) if addr_m else ""
    web_m = re.search(r'<div class="d-none d-lg-block">.*?<a href="([^"]+)"', c, re.S)
    web = web_m.group(1) if web_m else ""
    acc_m = re.search(r'<div class="hs-col hs-col-4">.*?>\s*([^<]*?)\s*</a>', c, re.S)
    acc = text(acc_m.group(1)) if acc_m else ""
    rem_m = re.search(r'<div class="accreditation-remarks">(.*?)</div>', c, re.S)
    rem = text(rem_m.group(1)) if rem_m else ""
    return dict(name=name, addr=addr, web=web, acc=acc, cert=cert, remarks=rem)
def load_all():
    out = []
    for fn in sorted(os.listdir(PAGES)):
        d = json.load(open(os.path.join(PAGES, fn), encoding="utf-8"))
        h = d.get("html", "")
        cards = re.findall(r'<div class="card organisation-list.*?(?=<div class="card organisation-list|\Z)', h, re.S)
        for c in cards:
            out.append(parse_card(c))
    return out
if __name__ == "__main__":
    recs = load_all()
    print("records:", len(recs))
    from collections import Counter
    print("acc prefixes:", Counter(re.match(r"[A-Za-z]*", r["acc"]).group(0) for r in recs).most_common(12))
    print("with cert:", sum(1 for r in recs if r["cert"]), " with remarks:", sum(1 for r in recs if r["remarks"]))
    print("remark samples:", Counter(r["remarks"][:60] for r in recs if r["remarks"]).most_common(15))
    for r in recs[:2]: print(r)
