# Blender 4.5 --background --python this-file -- <folder containing normalized, textured GLBs>
import runpy,sys
from pathlib import Path
kit=runpy.run_path(str(Path(__file__).with_name('rig-npcs.py')))
root=Path(sys.argv[sys.argv.index('--')+1]).resolve()
profiles=kit['PROFILES']
# name, neck, torso depth, hip height, half stance, shoulder, hand, stride, tail
actors=[
('swallow-aeronaut',.51,.008,.189,.077,(.146, .462),(.242,.26),.149,None),
('lion-sunwarden',.49,-.03,.177,.093,(.131,.473),(.197,.31),.14,((.06,.218),(.14,.35))),
('chinchilla-orchardist',.536,-.211,.168,.08,(.119,.47),(.204,.32),.128,((-.093,.21),(.31,.357))),
('turtle-mechanic',.55,-.05,.18,.092,(.136,.48),(.248,.31),.139,None),
('axolotl-curator',.52,-.005,.17,.079,(.145,.44),(.219,.275),.128,None),
('clownfish-reefkeeper',.511,.008,.204,.077,(.134,.478),(.242,.293),.155,None),
('seal-sailmaker',.533,-.015,.202,.087,(.134,.49),(.24,.293),.152,None),
('beaver-lanternmaker',.54,-.036,.199,.091,(.15,.497),(.234,.333),.15,((.07,.29),(.245,.38))),
('fennec-cartographer',.52,-.123,.195,.073,(.109,.436),(.188,.259),.15,((-.009,.245),(.202,.327))),
('puffin-tidewatcher',.542,.017,.147,.09,(.128,.484),(.252,.28),.113,None)]
original=kit['skin_weights']
def skin(name,p,point):
    x,y,z=point
    if 'tail' in p:
        start=p['tail'][0][0]
        factor=kit['smooth'](start,start+.084,y)*(1-kit['smooth'](.45,.51,z))
        if name=='lion-sunwarden' and x<-.195 and z<.44: factor=max(factor,kit['smooth'](.015,.085,y))
    else:factor=0
    weights=original(name,p,point)
    if factor:
        weights={k:v*(1-factor) for k,v in weights.items() if k!='Tail'}
        weights['Tail']=factor
    return weights
kit['bind_mesh'].__globals__['skin_weights']=skin
for name,neck,y,h,x,shoulder,hand,stride,tail in actors:
    p=dict(neck=neck,center_y=y,leg=(x,y,h,y-.021),shoulder=(shoulder[0],y,shoulder[1]),hand=(hand[0],y-.018,hand[1]),stride=stride)
    if tail:p['tail']=tail
    profiles[name]=p
    sys.argv=['blender','--',name,str(root/(name+'.glb')),str(root/(name+'-anim.glb'))]
    kit['main']()
