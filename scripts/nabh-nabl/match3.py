import json, re, sys, html, os, glob
from difflib import SequenceMatcher
from collections import defaultdict, Counter
sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
STATES = ["andhra pradesh","arunachal pradesh","assam","bihar","chhattisgarh","goa","gujarat","haryana","himachal pradesh","jharkhand","karnataka","kerala","madhya pradesh","maharashtra","manipur","meghalaya","mizoram","nagaland","odisha","punjab","rajasthan","sikkim","tamil nadu","telangana","tripura","uttar pradesh","uttarakhand","west bengal","delhi","jammu and kashmir","ladakh","puducherry","chandigarh","andaman and nicobar islands","andaman and nicobar","dadra and nagar haveli","daman and diu","lakshadweep","new delhi"]
STOP = set("pvt private ltd limited llp the of and a an unit india inc".split())
GEN = set("hospital hospitals clinic clinics centre center centres centers speciality specialty superspeciality multispeciality multi super medical".split())
def norm(s):
    s = html.unescape(str(s or "")).lower().replace("&", " and ").replace("'", "")
    s = re.sub(r"[^a-z0-9]+", " ", s)
    return " ".join(s.split())
def name_key(s):
    return " ".join(t for t in norm(s).split() if t not in STOP)
def toks(s):
    return {t for t in norm(s).split() if len(t) >= 3 and t not in STOP and t not in GEN}
def sim(a, b):
    if not a or not b: return 0.0
    return max(SequenceMatcher(None, a, b).ratio(), SequenceMatcher(None, " ".join(sorted(a.split())), " ".join(sorted(b.split()))).ratio())
def state_in(text):
    t = " " + norm(text) + " "
    found = None
    for s in STATES:
        i = t.rfind(" " + s + " ")
        if i >= 0 and (found is None or i > found[0]): found = (i, s)
    return found[1] if found else ""
class Dir:
    def __init__(self, recs):
        self.recs = recs
        self.idx = defaultdict(list)
        for i, r in enumerate(recs):
            r["_nk"] = name_key(r["name"]); r["_at"] = toks(r["name"]); r["_addr"] = norm(r["addr"])
            r["_st"] = norm(r.get("state") or state_in(r["addr"]))
            for t in r["_at"]: self.idx[t].append(i)
    def candidates(self, nk, nt):
        seen = set()
        for t in nt:
            for i in self.idx.get(t, ()): seen.add(i)
        return seen
def match_all(units, D):
    out = []
    for u in units:
        unk = name_key(u["name"]); nt = toks(u["name"])
        ust = norm(u.get("state") or "")
        ust = norm(state_in(ust)) if ust else ""
        ucity = norm(u.get("city") or "")
        uaddr_t = toks(" ".join([u.get("addr") or "", u.get("city") or ""]))
        if not nt:
            out.append({**u, "status": "NONE", "why": "no name tokens"}); continue
        cands = []
        for i in D.candidates(unk, nt):
            r = D.recs[i]
            if ust and r["_st"] and r["_st"] != ust: continue
            ns = sim(unk, r["_nk"])
            if ns < 0.85: continue
            inter = len(uaddr_t & set(r["_addr"].split()))
            aj = inter / max(1, len(uaddr_t)) if uaddr_t else 0.0
            cb = 1.0 if (ucity and (" " + ucity + " ") in (" " + r["_addr"] + " ")) else 0.0
            cands.append((ns + 0.10 * min(1.0, aj * 2) + 0.05 * cb, ns, aj, cb, i))
        if not cands:
            out.append({**u, "status": "NONE", "why": "no candidate"}); continue
        cands.sort(key=lambda x: -x[0])
        t0, ns0, aj0, cb0, i0 = cands[0]
        rival = [c for c in cands[1:] if c[1] >= 0.95 and c[0] >= t0 - 0.03]
        has_info = bool(uaddr_t) or bool(ucity)
        r0 = D.recs[i0]
        exact_state = ns0 >= 0.98 and bool(ust) and r0["_st"] == ust
        if ns0 >= 0.95 and not rival and (aj0 > 0 or cb0 or not has_info or exact_state):
            status = "AUTO"
        elif ns0 >= 0.95 and rival:
            status = "AMBIG"
        elif ns0 >= 0.90 and (aj0 > 0 or cb0):
            status = "REVIEW"
        else:
            status = "WEAK"
        r = D.recs[i0]
        group = [c for c in cands if c[1] >= 0.95 and c[0] >= t0 - 0.03]
        same_name = all(D.recs[c[4]]["_nk"] == D.recs[i0]["_nk"] for c in group)
        out.append({**u, "status": status, "ns": round(ns0, 3), "aj": round(aj0, 2), "cb": cb0, "rivals": len(rival),
                    "d_name": r["name"], "d_addr": r["addr"][:160], "d_idx": i0,
                    "group": [{"idx": c[4], "ns": round(c[1], 3), "aj": round(c[2], 2), "cb": c[3]} for c in group],
                    "same_name": same_name})
    return out
