"""cuts.py の場面をまとめて録る：python tools/promo/record_cuts.py [名前の一部]"""
import json, os, subprocess, sys
from cuts import BASE, CUTS
HERE = os.path.dirname(os.path.abspath(__file__))
only = sys.argv[1] if len(sys.argv) > 1 else ""
os.makedirs(os.path.join(HERE, "clips"), exist_ok=True)
for name, sec, turn, resume, line, pick, during in CUTS:
    if only not in name:
        continue
    state = {**BASE, "turn": turn, "homeSeen": turn}
    js = (f"await boot({json.dumps(state, ensure_ascii=False)}, {json.dumps(resume, ensure_ascii=False)});\n"
          f"await until({json.dumps(line, ensure_ascii=False)}, {json.dumps(pick, ensure_ascii=False)});\n{"await sl(1500);" if during else ""}\n//---RECORD---\n{during}\n")
    path = os.path.join(HERE, "clips", name + ".js")
    open(path, "w", encoding="utf-8").write(js)
    subprocess.run([sys.executable, "-X", "utf8", os.path.join(HERE, "record.py"), path, str(sec + 0.2), name], check=True)
