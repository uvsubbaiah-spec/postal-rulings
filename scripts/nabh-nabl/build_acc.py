import json, sys, os, re, datetime, calendar
sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = "E:/UVS/postal-rulings/cghs-hospitals.json"
TODAY = datetime.date.today()
IST = 19800000
def nkey(s):
    s = str(s or "").lower().replace("&", " and ").replace("'", "")
    return " ".join(re.sub(r"[^a-z0-9]+", " ", s).split())
def ms_from(y, m, d): return calendar.timegm((y, m, d, 0, 0, 0)) * 1000 - IST
def ms_to(y, m, d): return calendar.timegm((y, m, d, 0, 0, 0)) * 1000 + 86400000 - IST - 1
def iso_ms(iso, end):
    if not iso: return None
    y, m, d = map(int, iso.split("-"))
    return ms_to(y, m, d) if end else ms_from(y, m, d)
def parse_nabl_validity(v):
    m = re.match(r"\s*(\d{2})-(\d{2})-(\d{4})\s+to\s+(\d{2})-(\d{2})-(\d{4})", v or "")
    if not m: return None, None
    a, b = m.groups()[:3], m.groups()[3:]
    return ms_from(int(a[2]), int(a[1]), int(a[0])), ms_to(int(b[2]), int(b[1]), int(b[0]))
def pick(cands):
    # cands: list of (certNo, fromMs, toMs, link, name, status); choose valid with latest toMs, else latest expired
    now = calendar.timegm(TODAY.timetuple()) * 1000
    cands = [c for c in cands if c[2]]
    if not cands: return None
    valid = [c for c in cands if c[2] >= now]
    pool = valid or cands
    return sorted(pool, key=lambda c: (c[2], c[1] or 0), reverse=True)[0]
static = json.load(open(SRC, encoding="utf-8"))
srv = {r[0]: r for r in json.load(open(os.path.join(HERE, "server_rows.json"), encoding="utf-8"))}
V = json.load(open(os.path.join(HERE, "validity.json"), encoding="utf-8"))
NH = json.load(open(os.path.join(HERE, "m3_nabh.json"), encoding="utf-8"))
NL = json.load(open(os.path.join(HERE, "m3_nabl.json"), encoding="utf-8"))
def srv_has(key, idx):
    s = srv.get(key)
    return bool(s and len(s) > idx and s[idx])
acc, stats = {}, {"nabh": 0, "nabh_listed_only": 0, "nabh_expired": 0, "nabh_unverified": 0, "nabh_withdrawn": 0, "nabl": 0, "nabl_expired": 0}
unverified = []
for u in NH:
    key = u["key"]
    if u.get("id") and srv_has(u["id"], 12): continue
    if u["status"] == "AUTO":
        cands_src = [{"acc": u["d_acc"], "cert": u["d_cert"], "remarks": u.get("d_remarks", ""), "name": u["d_name"]}]
    elif u["status"] == "AMBIG" and u.get("same_name") and len(u["group"]) <= 4 and all(g["aj"] > 0 or g["cb"] for g in u["group"]):
        cands_src = [{"acc": g["acc"], "cert": g["cert"], "remarks": "", "name": g["name"]} for g in u["group"]]
    else:
        continue
    verified, unver = [], []
    for c in cands_src:
        if "withdraw" in (c["remarks"] or "").lower():
            stats["nabh_withdrawn"] += 1; continue
        v = V.get(c["cert"])
        fm, tm = (iso_ms(v.get("from"), False), iso_ms(v.get("to"), True)) if (v and v.get("ok")) else (None, None)
        if tm:
            verified.append((c["acc"], fm, tm, c["cert"], c["name"], "NABH directory" + (" · " + c["remarks"] if c["remarks"] else "")))
        else:
            unver.append(c)
    best = pick(verified)
    if best:
        acc.setdefault(key, {})["n"] = [best[0], best[1], best[2], best[3], "", best[5], best[4]]
        stats["nabh"] += 1
        if best[2] < calendar.timegm(TODAY.timetuple()) * 1000: stats["nabh_expired"] += 1
    elif unver:
        c = unver[0]
        link = c["cert"] if c["cert"].startswith("https://portal.nabh.co/") else ""
        acc.setdefault(key, {})["n"] = [c["acc"], None, None, link, "", "NABH listed on nabh.co; validity not published", c["name"]]
        stats["nabh_listed_only"] += 1

for u in NL:
    key = u["key"]
    if u.get("id") and srv_has(u["id"], 13): continue
    if u["status"] != "AUTO":
        continue
    srcs = [u["d_raw"]]
    cands = []
    for raw in srcs:
        fm, tm = parse_nabl_validity(raw.get("validity"))
        if not tm: continue
        cands.append((raw["certificate_no"], fm, tm, raw.get("certificate_link", ""), raw["cab_name"], "NABL directory · " + raw.get("field", "")))
    best = pick(cands)
    if not best: continue
    acc.setdefault(key, {})["l"] = list(best)
    stats["nabl"] += 1
    if best[2] < calendar.timegm(TODAY.timetuple()) * 1000: stats["nabl_expired"] += 1
json.dump(unverified, open(os.path.join(HERE, "unverified.json"), "w", encoding="utf-8"), ensure_ascii=False)
print("keys with accreditation:", len(acc), stats)
out = dict(static)
out["accAt"] = TODAY.isoformat()
out["accNote"] = "NABH: nabh.co directory + NABH certificate PDF validity. NABL: nabl-india.org labs directory validity. Keyed by CGHS id, or n:<name>|<city> for rows without an id."
out["acc"] = acc
json.dump(out, open(os.path.join(HERE, "cghs-hospitals.with-acc.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print("written", os.path.join(HERE, "cghs-hospitals.with-acc.json"))
