# Builds nabh_pdf_list.json: unique NABH certificate PDFs still needing a validity check.
# Uses m3_nabh.json (from run_match.py nabh) and server_rows.json (from fetch_server.py).
import json, os, sys
sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__))
R = json.load(open(os.path.join(HERE, "m3_nabh.json"), encoding="utf-8"))
srv = {r[0]: r for r in json.load(open(os.path.join(HERE, "server_rows.json"), encoding="utf-8"))}
def has_srv_nabh(u):
    x = srv.get(u["id"]) if u.get("id") else None
    return bool(x and len(x) > 12 and x[12])
need = {}
for u in R:
    if u["status"] == "AUTO":
        if has_srv_nabh(u): continue
        if "withdraw" in (u.get("d_remarks") or "").lower(): continue
        need.setdefault(u["d_cert"], u["key"])
    elif u["status"] == "AMBIG" and u.get("same_name") and len(u["group"]) <= 4 and all(g["aj"] > 0 or g["cb"] for g in u["group"]):
        if has_srv_nabh(u): continue
        for g in u["group"]:
            need.setdefault(g["cert"], u["key"])
items = [{"id": k, "url": url} for url, k in need.items() if url]
json.dump(items, open(os.path.join(HERE, "nabh_pdf_list.json"), "w", encoding="utf-8"), ensure_ascii=False)
print("items", len(items))
