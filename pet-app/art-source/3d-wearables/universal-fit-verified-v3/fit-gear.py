from pathlib import Path
import runpy,json


import math
api=runpy.run_path(str(Path(__file__).with_name("check-tripo-fit.py")))
root=Path.cwd()/"pet-app"
output=root/"src/coast/gear-fit.json"
fits={}
# These profiles are seated on the coat. Moving the entire garment until no
# triangle touches fur creates an air gap, especially below a large chin.
profiles=Path(__file__).parent
caps=json.loads((profiles/"cap-profiles.json").read_text())
body=json.loads((profiles/"body-profiles.json").read_text())
assert set(caps)==set(body)==set(api["PETS"])
for pid in api["PETS"]:
 assert set(body[pid])=={"02","04","05","06","07","08","09","10"}
 fits[pid]={"01":caps[pid],**body[pid]}
 for item in fits[pid].values():
  assert min(item["size"])>0 and all(math.isfinite(x) for x in item["center"])
for d in ("11","12"):
 glb=api["glb_geometry"](root/"public/gear3d"/(d+".glb"),0)
 for row in api["check_orbit"](glb,d,api["PETS"],None):
  fits[row["pet"]][d]=dict(center=row["center"],size=row["dimensionsBlender"],radius=row["radiusToUse"])
output.write_text(json.dumps(fits,indent=2))
