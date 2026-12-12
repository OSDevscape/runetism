"""Writes out/art_index.json: every out/<category>/manifest*.json, so gltf_art.js finds categories that ship several
manifests. Rerun whenever a lane delivers (python out/integration/make_index.py).

--committed: list only manifests and model files that git tracks, so the index committed to the repo never points
the client at art that is not in the repo. A category with no tracked manifest gets [] (gltf_art.js then fetches
nothing for it and keeps his drawn art); without the flag it is left out and the adapter falls back to manifest.json."""
import json, os, glob, subprocess, sys
OUT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COMMITTED = "--committed" in sys.argv
TRACKED = None
if COMMITTED:
    r = subprocess.run(["git", "ls-files", "-z", "out"], cwd=os.path.dirname(OUT), capture_output=True, text=True, check=True)
    TRACKED = {os.path.normpath(os.path.join(os.path.dirname(OUT), f)) for f in r.stdout.split(chr(0)) if f}
    if not TRACKED: sys.exit("--committed: git lists no tracked files under out/ - refusing to write an empty index")
ok = lambda path: TRACKED is None or os.path.normpath(path) in TRACKED
CATS = ["hero", "held", "worn", "monsters", "pets", "npcs", "world"]
idx = {"about": "Made by out/integration/make_index.py" + (" --committed (only art tracked in the repo)" if COMMITTED else "") +
       ". manifests: category -> manifest files (gltf_art.js reads these).", "manifests": {}, "counts": {}}
for c in CATS:
    fs = sorted(os.path.basename(p) for p in glob.glob(os.path.join(OUT, c, "manifest*.json")) if ok(p))
    if not fs:
        if COMMITTED: idx["manifests"][c] = []; idx["counts"][c] = 0
        continue
    idx["manifests"][c] = fs; n = 0
    for f in fs:
        m = json.load(open(os.path.join(OUT, c, f), encoding="utf-8"))
        e = ({"hero": m["hero"]} if c == "hero" and isinstance(m.get("hero"), dict) else
             m.get("items") or m.get("assets") or m.get("entries") or m.get(c) or ({"hero": m} if c == "hero" else {}))
        n += sum(1 for k, v in e.items() if isinstance(v, dict) and v.get("file") and v.get("status") != "draft"
                 and not v["file"].replace("\\", "/").startswith("wip/") and "/wip/" not in v["file"] and os.path.exists(os.path.join(OUT, c, v["file"])) and ok(os.path.join(OUT, c, v["file"])))
    idx["counts"][c] = n
json.dump(idx, open(os.path.join(OUT, "art_index.json"), "w"), indent=1)
print(json.dumps(idx["counts"]))
