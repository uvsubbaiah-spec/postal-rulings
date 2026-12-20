import json, glob, sys, os
sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from parse import load_all
from match3 import Dir, match_all, norm
from collections import Counter
SRC = "E:/UVS/postal-rulings/cghs-hospitals.json"
kind = sys.argv[1]
cg = json.load(open(SRC, encoding="utf-8"))["rows"]
srv = json.load(open(os.path.join(HERE, "server_rows.json"), encoding="utf-8"))
srv_by_id = {r[0]: r for r in srv}
units, seen = [], set()
for o in cg:
    rid = o[6] if len(o) > 6 else ""
    sr = srv_by_id.get(rid) if rid else None
    if rid: seen.add(rid)
    units.append({"key": rid or ("n:" + norm(o[0]) + "|" + norm(o[3])), "id": rid or "", "name": o[0], "cat": o[1], "tier": o[2],
                  "city": (sr and sr[4].split(",")[0] if sr else o[3]), "state": (o[4] or ""),
                  "addr": (sr[3] if sr else ""), "src": "both" if sr else "cghs"})
for r in srv:
    if r[0] in seen: continue
    cs = r[4] or ""
    parts = cs.split(",")
    units.append({"key": r[0], "id": r[0], "name": r[1], "cat": r[2], "tier": "",
                  "city": ",".join(parts[:-1]).strip() if len(parts) > 1 else "", "state": parts[-1].strip() if len(parts) > 1 else "",
                  "addr": r[3], "src": "server"})
if kind == "nabh":
    recs = [dict(name=d["name"], addr=d["addr"], acc=d.get("acc",""), cert=d.get("cert",""), remarks=d.get("remarks",""), state="") for d in load_all() if d.get("name")]
else:
    recs = []
    for fn in sorted(glob.glob(os.path.join(HERE, "nabl_pages", "*.json"))):
        for it in json.load(open(fn, encoding="utf-8"))["data"]["items"]:
            recs.append(dict(name=it["cab_name"], addr=(it.get("address") or "") + ", " + (it.get("city") or "") + ", " + (it.get("state") or "") + " " + (it.get("pincode") or ""),
                             acc=it.get("certificate_no",""), cert=it.get("certificate_link",""), remarks=it.get("field",""), state=it.get("state",""), raw=it))
print(kind, "units", len(units), "dir records", len(recs), flush=True)
D = Dir(recs)
res = match_all(units, D)
for r in res:
    if r.get("d_idx") is not None:
        d = recs[r["d_idx"]]
        r["d_acc"] = d["acc"]; r["d_cert"] = d["cert"]; r["d_remarks"] = d["remarks"]
        r["group"] = [dict(g, acc=recs[g["idx"]]["acc"], cert=recs[g["idx"]]["cert"], name=recs[g["idx"]]["name"], addr=recs[g["idx"]]["addr"][:200]) for g in r.get("group", [])]
        if kind == "nabl": r["d_raw"] = d["raw"]
    r.pop("d_idx", None)
json.dump(res, open(os.path.join(HERE, "m3_%s.json" % kind), "w", encoding="utf-8"), ensure_ascii=False)
print(kind, Counter(r["status"] for r in res), flush=True)
print(kind, "AUTO by src", Counter(r["src"] for r in res if r["status"] == "AUTO"), flush=True)
