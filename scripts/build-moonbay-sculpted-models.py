"""Author original Moonbay glTF props with Blender.

Run in Blender background mode from the repository root. The model dimensions
are kept in the shared 3D art handoff manifest.
"""
import bpy
import bmesh
import json
import math
import random
import sys
from pathlib import Path
from mathutils import Euler, Vector

PI = math.pi
TAU = math.tau
ROOT = Path(__file__).resolve().parents[1]
ASSETS = json.loads((ROOT / "artifacts/moonbay-3d/manifest.json").read_text(encoding="utf-8"))["objects"]
DEST = ROOT / "pet-app/src/coast3d/generated-models"
DEST.mkdir(parents=True, exist_ok=True)
STONE = (0.76, 0.55, 0.36)
CREAM = (0.91, 0.74, 0.48)
WOOD = (0.26, 0.126, 0.057)
TEAL = (0.045, 0.38, 0.36)
GOLD = (0.83, 0.46, 0.103)
GLASS = (0.11, 0.40, 0.48)
VINE = (0.145, 0.29, 0.065)
MIDGREEN = (0.255, 0.48, 0.095)


def shade(col, f):
    return tuple(max(0.012, min(1, v*f)) for v in col[:3])


def srgb(v):
    return v / 12.92 if v < .04045 else ((v + .055)/1.055)**2.4


def material(rgb, roughness=.75, metallic=0):
    key = tuple(round(v,3) for v in (*rgb,roughness,metallic))
    m = bpy.data.materials.get(str(key))
    if m is None:
        m=bpy.data.materials.new(str(key))
        m.diffuse_color=(*rgb,1)
        m.use_nodes=True
        bs=next(n for n in m.node_tree.nodes if n.type=="BSDF_PRINCIPLED")
        bs.inputs["Base Color"].default_value=(*(srgb(v) for v in rgb),1)
        bs.inputs["Roughness"].default_value=roughness
        bs.inputs["Metallic"].default_value=metallic
    return m


class Part:
    def __init__(self, name, rng):
        self.name=name
        self.rng=rng
        self.vertices=[]
        self.faces=[]
        self.styles=[]

    def mesh(self, vertices, faces, color, smooth=False, rough=.75, metallic=0):
        start=len(self.vertices)
        self.vertices.extend(tuple(v) for v in vertices)
        self.faces.extend(tuple(start+i for i in f) for f in faces)
        self.styles.extend([(tuple(color),smooth,rough,metallic)]*len(faces))

    def box(self, x,y,z,w,d,h,c, bevel=.045, rz=0, rx=0, ry=0):
        if min(w,d,h)<=.001: return
        bm=bmesh.new()
        bmesh.ops.create_cube(bm,size=1)
        for v in bm.verts:
            v.co.x*=w
            v.co.y*=d
            v.co.z*=h
        inset=min(bevel,w*.21,d*.21,h*.21)
        if inset>.002:
            bmesh.ops.bevel(bm,geom=list(bm.edges),offset=inset,segments=2,affect="EDGES")
        bm.verts.index_update()
        basis=Euler((rx,ry,rz)).to_matrix()
        p=Vector((x,y,z))
        verts=[basis@v.co+p for v in bm.verts]
        faces=[tuple(v.index for v in f.verts) for f in bm.faces]
        bm.free()
        self.mesh(verts,faces,c)

    def ball(self, x,y,z,w,d,h,c, detail=1, tilt=0, rough=.76):
        bm=bmesh.new()
        bmesh.ops.create_icosphere(bm,subdivisions=detail,radius=1)
        bm.verts.index_update()
        angle=Euler((0,tilt,0)).to_matrix()
        p=Vector((x,y,z))
        verts=[angle@Vector((v.co.x*w/2,v.co.y*d/2,v.co.z*h/2))+p for v in bm.verts]
        faces=[tuple(v.index for v in f.verts) for f in bm.faces]
        bm.free()
        self.mesh(verts,faces,c,detail>1,rough)

    def tube(self, points, radii, c, sides=10, rough=.73, metallic=0):
        points=list(map(Vector,points))
        if isinstance(radii,(float,int)):
            radii=[radii]*len(points)
        verts=[]
        for i,p in enumerate(points):
            n=(points[min(len(points)-1,i+1)]-points[max(0,i-1)]).normalized()
            ref=Vector((0,0,1)) if abs(n.z)<.87 else Vector((0,1,0))
            a=n.cross(ref).normalized()
            b=n.cross(a).normalized()
            verts.extend(p+radii[i]*(a*math.cos(j*TAU/sides)+b*math.sin(j*TAU/sides)) for j in range(sides))
        faces=[tuple(reversed(range(sides)))]
        for i in range(len(points)-1):
            for j in range(sides):
                a=i*sides+j;b=i*sides+(j+1)%sides
                faces.append((a,b,b+sides,a+sides))
        faces.append(tuple((len(points)-1)*sides+j for j in range(sides)))
        self.mesh(verts,faces,c,True,rough,metallic)

    def col(self,x,y,z,top,r0,r1,c,sides=13):
        self.tube([(x,y,z),(x,y,top)],[r0,r1],c,sides)

    def ring(self,x,y,z,r,thick,c,y_scale=1,turn=0,sides=48,metallic=0):
        points=[]
        for i in range(sides+1):
            a=i*TAU/sides
            p=Vector((r*math.cos(a),r*math.sin(a)*y_scale,0))
            p.rotate(Euler((turn,0,0)))
            points.append(Vector((x,y,z))+p)
        self.tube(points,thick,c,8,.57,metallic=metallic)

    def extrusion(self,outline,depth,origin,c,yaw=0):
        x,y,z=origin
        area=sum(a*v-u*b for (a,b),(u,v) in zip(outline,outline[1:]+outline[:1]))
        if area<0: outline=list(reversed(outline))
        verts=[]
        for side in [-1,1]:
            for a,b in outline:
                q=Vector((a,side*depth/2,b))
                q.rotate(Euler((0,0,yaw)))
                verts.append(q+Vector((x,y,z)))
        n=len(outline)
        self.mesh(verts,[tuple(range(n)),tuple(reversed(range(n,n*2)))]+[
            (i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)],c)

    def build(self):
        if not self.faces: return None
        m=bpy.data.meshes.new(self.name)
        m.from_pydata(self.vertices,[],self.faces)
        m.update()
        obj=bpy.data.objects.new(self.name,m)
        bpy.context.collection.objects.link(obj)
        slots={}
        for polygon,(color,smooth,rough,metallic) in zip(m.polygons,self.styles):
            mat=material(color,rough,metallic)
            if mat.name not in slots:
                slots[mat.name]=len(m.materials)
                m.materials.append(mat)
            polygon.material_index=slots[mat.name]
            polygon.use_smooth=smooth
        return obj


def arch_outline(w,h):
    r=w/2
    return [(-r,0),(r,0)]+[(math.cos(PI*i/18)*r,h-r+r*math.sin(PI*i/18)) for i in range(19)]


def opening(part, x,y,z,w,h,rot,door=False,accent=WOOD,glass=GLASS):
    normal=Vector((math.sin(rot),-math.cos(rot),0))
    side=Vector((math.cos(rot),math.sin(rot),0))
    centre=Vector((x,y,z))
    part.extrusion(arch_outline(w+.19,h+.14),.17,centre,CREAM,rot)
    part.extrusion(arch_outline(w,h),.135,centre+normal*.105,accent if door else glass,rot)
    trim=[centre+side*u+normal*.182+Vector((0,0,v)) for u,v in arch_outline(w+.03,h+.04)]
    part.tube(trim,.044,shade(CREAM,.91),7)
    if door:
        for u in [-.32,0,.32]:
            p=centre+side*(u*w)+normal*.188
            part.tube([p+Vector((0,0,.08)),p+Vector((0,0,h*.79-abs(u)*.16))],.011,shade(wood_color(accent),.82),5)
        k=centre+side*w*.27+normal*.24+Vector((0,0,h*.48))
        part.ball(*k,.10,.075,.10,GOLD,2)
    else:
        for a,b in [((0,.05),(0,h-.07)),((-.47*w,h*.44),(.47*w,h*.44))]:
            p=centre+normal*.195
            part.tube([p+side*a[0]+Vector((0,0,a[1])),p+side*b[0]+Vector((0,0,b[1]))],.029,shade(CREAM,1.02),6)
        base=centre+normal*.15
        part.box(*base,w+.22,.29,.10,CREAM,rz=rot)


def wood_color(c): return tuple(max(.02,v) for v in c)


def blossom(part,x,y,z,r,color,petals=5):
    for j in range(petals):
        a=j*TAU/petals
        part.ball(x+r*.63*math.cos(a),y+r*.63*math.sin(a),z,r*.90,r*.80,r*.40,
                  shade(color,.88+.05*j),1)
    part.ball(x,y,z+r*.11,r*.72,r*.7,r*.54,(.99,.71,.20),2)


def rosette_vine(part,points,seed=0):
    part.tube(points,.025,VINE,7)
    for i,p in enumerate(points):
        x,y,z=p
        s=1 if i%2 else -1
        part.ball(x+s*.11,y-.02,z,.24,.09,.17,shade(MIDGREEN,.85+(i%5)*.08),1,tilt=s*.4)
        if (i+seed)%3==0:blossom(part,x,y-.10,z,.08,(1,.78,.81))


def roof(part,w,d,h0,h1,color,gable_round=1):
    # Curved cross section, individual overlapping clay/shingle courses.
    def level(t): return h0+(h1-h0)*(1-t**1.6)
    rows,columns=9,max(7,math.ceil(d/.47))
    for sign in [-1,1]:
        for i in range(rows):
            t=(i+.49)/rows
            shelf=w*.5/rows
            angle=sign*math.atan2(level(min(1,t+.035))-level(max(0,t-.035)),w*.035)
            for j in range(columns):
                y=((j+.48+.23*(i%2))/columns-.5)*d
                width=d/columns+.027
                part.box(sign*t*w*.495,y,level(t),shelf*1.20,width,.135,
                         shade(color,.79+.21*part.rng.random()+.14*(j%4)/3),.046,ry=-angle)
        part.tube([(-w*.5*sign,-d*.5,h0),(-w*.5*sign,d*.5,h0)],.113,shade(color,.69),12)
    part.tube([(0,-d*.51,h1+.025),(0,0,h1+.04),(0,d*.51,h1+.025)],.126,shade(color,1.12),12)
    for y in [-d/2,d/2]:
        points=[(w*.5*t/10,y,level(abs(t)/10)-.045) for t in range(-10,11)]
        part.tube(points,.089,shade(color,.63),10)


def house(part,w,d,h,asset):
    variants={
        "market-coral":((.87,.55,.40),(.72,.31,.19),(.30,.60,.59)),
        "market-salmon":((.91,.66,.50),(.75,.41,.26),(.23,.64,.55)),
        "boathouse":((.68,.77,.78),(.235,.47,.71),(.29,.63,.82)),
    }
    wall,tile,sash=variants[asset]
    eave=h*.64
    part.box(0,0,.21,w*.93,d*.92,.42,shade(STONE,.85),.11)
    part.box(0,0,(eave+.24)/2,w*.82,d*.82,eave-.24,wall,.20)
    for z in [.38,eave-.19]:
        part.box(0,0,z,w*.85,d*.86,.135,shade(CREAM,.98),.05)
    for x in [-w*.362,w*.362]:
        for y in [-d*.371,d*.371]:
            part.box(x,y,eave*.49,.22,.22,eave*.79,shade(sash,.72),.062)
            for z in [.43,eave-.45]:
                part.box(x,y,z,.32,.33,.16,CREAM,.045)
    for y in [-d*.399,d*.399]:
        part.extrusion([(-w*.40,eave-.13),(w*.40,eave-.13),(.31*w,eave+.27),
                        (0,h*.91),(-.31*w,eave+.27)],.18,(0,y,0),wall)
    roof(part,w,d,eave,h*.95,tile)
    front=-d*.416
    opening(part,-w*.066,front,.28,min(1.19,w*.23),min(1.93,eave*.74),0,True,sash)
    for x in [-w*.265,w*.24]:
        opening(part,x,front,.93,min(1.08,w*.17),1.29,0)
        part.box(x,front-.21,.84,1.1,.33,.19,shade(sash,.88),.065)
        for i in range(5):
            blossom(part,x+(i-2)*.16,front-.26,.97,.08,[(.98,.67,.34),(.94,.72,.81),(.96,.90,.59)][i%3])
    for x,rot in [(-w*.415,-PI/2),(w*.415,PI/2)]:
        opening(part,x,d*.14,.94,.90,1.1,rot)
        opening(part,x,-d*.17,.94,.90,1.1,rot)
    for x in [-w*.22,w*.22]:
        opening(part,x,d*.418,.94,.91,1.22,PI)
    part.ring(0,front-.14,h*.79,.30,.063,CREAM,turn=PI/2)
    part.ball(0,front-.06,h*.79,.52,.17,.52,GLASS,2)
    part.box(0,front-.22,h*.79,.05,.04,.51,CREAM)
    part.box(0,front-.22,h*.79,.51,.04,.05,CREAM)
    for j in range(3):
        part.box(-w*.06,front-.46-j*.15,.204-j*.07,1.53,.36,.13,shade(STONE,1.05-.04*j))
    chimney_x=w*.29
    part.box(chimney_x,d*.20,eave*.97,.68,.75,h*.31,shade(wall,.82),.10)
    for j in range(6):
        part.box(chimney_x,d*.20+(-1)**j*.14,eave*.94+j*.102,.73,.71,.09,shade(STONE,.79+j*.038))
    part.box(chimney_x,d*.20,eave*1.22,.91,.96,.15,shade(CREAM,.93))
    if asset.startswith("market") or asset=="boathouse":
        # Valance follows a curved, striped shop canopy and has real support rods.
        length=w*.52
        for j in range(12):
            x=(j/11-.5)*length+w*.13
            c=sash if j%2 else CREAM
            part.tube([(x,front,eave*.79),(x,front-.55,eave*.70),(x,front-1.18,eave*.58)],.09,c,8)
            part.box(x,front-.57,eave*.69,length/11+0.01,1.2,.04,c,.015,rx=.24)
        for x in [-length*.5+w*.13,length*.5+w*.13]:
            part.tube([(x,front,.92),(x,front-1.17,eave*.58)],.043,shade(WOOD,.76),8)
    if asset=="market-coral":
        # A rounded coral corner tower changes the west shop's silhouette.
        x,y=-w*.389,-d*.245
        r=w*.153
        part.col(x,y,.16,eave*.73,r,r,(.85,.50,.36),30)
        part.col(x,y,eave*.72,eave*.81,r*1.06,r*1.07,shade(CREAM,.98),30)
        part.col(x,y,eave*.82,eave*.91,r*1.08,r*.99,shade(tile,.96),30)
        for edge in [0,1]:
            q=(-1 if edge==0 else 1)*.53
            opening(part,x+math.sin(q)*r,y-math.cos(q)*r,.73,.61,1.14,q)
    elif asset=="boathouse":
        # Seaward end has the curved blue pediment rather than a plain gable.
        curve=[(w*.29*t/14,front-.10,eave+.33+h*.17*(1-(t/14)**2)) for t in range(-14,15)]
        part.tube(curve,.125,shade(tile,1.21),13)
        part.tube([(x,y-.145,z-.145) for x,y,z in curve],.069,CREAM,9)
        for x in [-w*.35,w*.35]:
            part.box(x,front-.20,eave*.70,.26,.23,eave*.54,shade(CREAM,1.06),.058)
    vines=[(-w*.378-.02,front-.18,.4+eave*.69*i/11) for i in range(12)]
    rosette_vine(part,vines)


def shingle_roof(part,w,d,eave,peak,profile,tiles,centre=0,front_offset=0,moss=False):
    columns,rows=12,max(6,math.ceil(d/.51))
    def point(t,y,extra=0):
        curl=abs(t)
        bend=.06*math.sin((y/d+.5)*PI)*math.copysign(1,t or 1)
        z=eave+(peak-eave)*(1-curl**profile)+.18*curl**7+.12*(1-4*(y/d)**2)
        return (centre+(.5*w+bend)*t,front_offset+y,z+extra)
    lattice=[point(-1+2*i/24,d*(j/12-.5)) for j in range(13) for i in range(25)]
    part.mesh(lattice,[(j*25+i,j*25+i+1,(j+1)*25+i+1,(j+1)*25+i) for j in range(12) for i in range(24)],shade(tiles,.65),True)
    for i in range(columns):
        left=-1+2*i/columns;right=left+2/columns
        for j in range(rows):
            y0=max(-d*.5,d*((j+(.28 if i%2 else -.18))/rows-.5))
            y1=min(d*.5,d*((j+1.05+(.28 if i%2 else -.18))/rows-.5))
            if y1-y0<.10:continue
            mid=(left+right)/2
            cut=.029
            ends=[(left+cut,y0),(right-cut,y0),(right-.007,y0+.072),(right-.007,y1-.067),
                  (right-cut,y1),(left+cut,y1),(left+.007,y1-.067),(left+.007,y0+.072)]
            tile=[point(t,y,.045+(.054 if y==y0 else .018)) for t,y in ends]
            foot=[point(t,y,-.017) for t,y in ends]
            ap=shade(tiles,.85+.043*part.rng.randrange(7))
            part.mesh(foot+tile,[tuple(range(8,16))]+[(i,(i+1)%8,(i+1)%8+8,i+8) for i in range(8)],ap,True,.79)
            if (i*5+j*7)%17==2:
                start=point(mid,y0+.065,.124);end=point(mid,y0+.114,.113)
                part.tube([start,end],.018,shade(ap,.82),6)
    for y in [-d*.516,d*.516]:
        outline=[point((i/26)*2-1,y,-.020) for i in range(27)]
        part.tube(outline,.100,(.51,.29,.136),10)
        part.tube([(x,ty-.019 if y<0 else ty+.019,z+.061) for x,ty,z in outline],.046,(.83,.54,.265),9)
    ridge=[point(0,((i/15)-.5)*d,.075) for i in range(16)]
    part.tube(ridge,.12,shade(tiles,.77),11)
    if moss:
        for i in range(98):
            t=part.rng.uniform(-.96,.96);y=part.rng.uniform(-d*.51,d*.49)
            if i%4!=0 and abs(t)<.32 and -.31*d<y:continue
            x,y,z=point(t,y,.126)
            part.ball(x,y,z,.36+.21*(i%5)/5,.36,.092,shade((.35,.52,.185),.77+.09*(i%6)),2,tilt=.16*math.copysign(1,t))
            for j in range(3):
                leaf(part,x+(j-1)*.086,y+.086*math.cos(i),z+.028,.17+(i%3)*.043,.052,shade(MIDGREEN,1.11+.10*j),i*2.4+j*2.1,.52)
            if i%12==1:blossom(part,x,y,z+.065,.056,(.99,.88,.62))
    return point


def plaster_flashes(part,x,y,z,w,h,bias=0):
    for i in range(21):
        tx=x+(part.rng.random()-.5)*w*.92
        tz=z+part.rng.random()*h
        if abs(tx-x)<w*.19 and tz<z+h*.74:continue
        tint=[(.835,.687,.46),(.876,.735,.52),(.91,.774,.58),(.945,.825,.64)][(i+bias)%4]
        part.box(tx,y,tz,.19+part.rng.random()*.29,.066,.079+part.rng.random()*.061,tint,.012,rz=(i%3-1)*.09)


def village_cottage(part,w,d,h,key):
    finish={
        'cottage-teal':(.89,.99,.42,1.28,(.46,.62,.236),(.126,.54,.45),-.31,.071),
        'cottage-moss':(.92,1.03,.48,1.00,(.61,.64,.257),(.60,.285,.097),.28,.042),
        'cottage-clay-annex':(.89,.92,.51,1.48,(.76,.40,.209),(.40,.199,.105),-.30,.115),
        'cottage-clay':(.87,.95,.49,1.20,(.83,.49,.247),(.54,.297,.122),.27,.08),
    }[key]
    roof_w,roof_d,eave,profile,tiles,door,chimney,door_x=finish
    eave*=h
    front=-d*.348
    moss=key in ('cottage-teal','cottage-moss')
    wall=(.93,.81,.61) if key!='cottage-clay-annex' else (.93,.76,.57)
    frame=(.93,.70,.417)
    honey=(.91,.66,.24)
    part.box(0,0,.20,w*.755,d*.751,.40,(.70,.51,.35),.18)
    part.box(0,0,(eave+.26)/2,w*.718,d*.70,eave-.25,wall,.24)
    ridgeline=shingle_roof(part,roof_w*w,roof_d*d,eave,h*.89,profile,tiles,moss=moss)
    gable=[(-w*.357,eave-.14),(w*.357,eave-.14)]
    gable.extend((x,z-.19) for x,_,z in [ridgeline(.83-1.66*i/26,-d*.354) for i in range(27)])
    for y in [front,d*.342]:part.extrusion(gable,.115,(0,y,0),wall)
    plaster_flashes(part,0,front-.029,.3,w*.70,eave-.45)
    plaster_flashes(part,0,d*.350,.3,w*.70,eave-.45,2)
    for y in [front-.062,d*.354]:
        part.box(0,y,.36,w*.70,.118,.20,shade(frame,.83),.052)
    if moss:
        # A projected curved gable carries the round window above the porch.
        front-=d*.079
        arch_width=w*(.53 if key=='cottage-teal' else .48)
        crest_height=h*(.76 if key=='cottage-teal' else .79)
        crest=arch_outline(arch_width,crest_height)
        part.extrusion(crest,d*.19,(0,front+d*.095,.192),shade(wall,1.035))
        edge=[(x,front-.124,z+.235) for x,z in crest[2:]]
        part.tube(edge,.095,(.82,.536,.294),10)
        for i,(x,y,z) in enumerate(edge):
            droop=.032+abs(x/arch_width)*.14
            part.ball(x,y+.058,z-droop,.31+.029*(i%3),.32,.22,
                      shade((.37,.56,.194),.90+.05*(i%4)),2,tilt=.09*math.sin(i))
            leaf(part,x,y-.09,z-droop*.39,.20,.071,shade(MIDGREEN,1.18+.11*(i%3)),i*1.8,.35)
            if i in [3,11,16]:blossom(part,x,y-.106,z+.04,.069,(.99,.85,.60))
    x=door_x*w
    if key=='cottage-clay-annex':
        # Recessed porch with a planted arch over the round wooden door.
        front-=d*.122
        porch=d*.27
        part.extrusion(arch_outline(w*.46,h*.585),porch,(x,front+porch*.50,.18),wall)
        arc=[(x+math.cos(i*PI/22)*w*.261,front-.255,h*(.45+math.sin(i*PI/22)*.175)) for i in range(23)]
        part.tube(arc,.115,shade(frame,.81),11)
        for i,(a,y,z) in enumerate(arc):
            part.ball(a,y+.11,z+.10,.33,.24,.24,shade(MIDGREEN,1.03+i%4*.06),2)
            if i%2==0:blossom(part,a,y-.014,z+.193,.138,[(.95,.86,.77),(.71,.55,.90),(.89,.64,.73)][(i//2)%3])
    opening(part,x,front-.077,.34,w*.226,h*.325,0,True,door)
    for side in [-1,1]:
        wx=side*w*.263 if side<0 else w*.271
        if abs(wx-x)<w*.17:continue
        opening(part,wx,-d*.363,eave*.42,w*.146,h*.186,0,glass=honey)
        part.box(wx,-d*.398,eave*.402,w*.185,.32,.15,shade(WOOD,1.24),.05)
        for j in range(7):blossom(part,wx+.13*(j-3),-d*.405,eave*.460,.071,[(.99,.88,.74),(.85,.66,.82),(1.,.79,.35)][j%3])
    for side in [-1,1]:
        opening(part,side*w*.36,-d*.10,eave*.353,w*.154,h*.199,side*PI/2,glass=honey)
        opening(part,side*w*.36,d*.208,eave*.38,w*.128,h*.174,side*PI/2,glass=(.73,.62,.35))
        opening(part,side*w*.199,d*.355,eave*.37,w*.138,h*.191,PI,glass=honey)
        for j in range(5):
            part.box(side*(w*.336+j%2*.035),-d*.345,j*.22+.31,.17+j%2*.11,.12,.117,frame,.032)
    rosette=h*(.701 if key=='cottage-moss' else .682)
    radius=w*(.066 if key in ('cottage-teal','cottage-clay') else .057)
    port=front-.039 if moss else -d*.382
    part.ball(0,port,rosette,radius*1.92,.151,radius*1.92,(.29,.56,.43),3)
    part.ring(0,port-.055,rosette,radius,.055,frame,turn=PI*.5)
    part.ring(0,port-.089,rosette,radius*.79,.025,shade(CREAM,1.10),turn=PI*.5)
    part.box(0,port-.106,rosette,.051,.054,radius*1.63,frame,.015)
    part.box(0,port-.124,rosette,radius*1.67,.049,.048,frame,.014)
    for i in range(3):
        front_step=front-.29-i*.185
        part.box(x,front_step,.28-i*.084,w*(.28+i*.048),.49,.14,shade((.94,.81,.60),1.01-i*.055),.10)
    for side in [-1,1]:
        ox=x+side*w*.163
        part.box(ox,front-.155,h*.291,.112,.142,.108,GOLD,.023)
        part.box(ox,front-.189,h*.259,.154,.149,h*.045,(.98,.71,.273),.055)
        part.box(ox,front-.183,h*.229,.159,.151,.044,WOOD,.015)
    cx=w*chimney; cy=d*(.154 if moss else .239); start=h*.71
    shaft=.46 if key=='cottage-clay-annex' else .64
    total=h*(.249 if key=='cottage-clay' else .207)
    part.box(cx,cy,start+total*.45,shaft,.61,total,(.90,.80,.67),.083,ry=chimney*.20)
    for i in range(5):
        part.box(cx+(i%2-.5)*.041,cy-.317,start+total*(.20+i*.145),shaft*.83,.067,.095,
                 shade((.92,.835,.694),.85+(i%3)*.073),.020)
    part.box(cx,cy,start+total,shaft+.135,.745,.169,shade(CREAM,1.05),.047)
    part.box(cx,cy,start+total+.085,shaft*.66,.429,.037,(.43,.37,.29),.023)
    vine_x=w*(-.28 if key!='cottage-clay' else .286)
    vine=[(vine_x+.116*math.sin(i*.84),front-.16-.012*i,.34+i*eave*.064) for i in range(17)]
    rosette_vine(part,vine,2 if moss else 0)
    if key=='cottage-moss':
        # Lower annex forms a second eave and closes the rear cabin's silhouette.
        annex=-w*.359; ay=d*.105
        part.box(annex,ay,eave*.33,w*.278,d*.61,eave*.61,shade(wall,.98),.19)
        shingle_roof(part,w*.343,d*.714,eave*.64,h*.58,1.42,tiles,annex,ay,True)
        opening(part,annex,ay-d*.315,eave*.27,w*.139,h*.178,0,glass=honey)


def dome(part,r,base,rise,col):
    vertices=[];levels=12;sides=48
    for j in range(levels+1):
        beta=(PI/2-.012)*j/levels
        vertices.extend((r*math.cos(beta)*math.cos(a*TAU/sides),r*math.cos(beta)*math.sin(a*TAU/sides),
                         base+rise*math.sin(beta)) for a in range(sides))
    faces=[]
    for j in range(levels):
        for i in range(sides):
            a=j*sides+i;b=j*sides+(i+1)%sides
            faces.append((a,b,b+sides,a+sides))
    for i in range(0,sides,4):
        panel=[face for j,face in enumerate(faces) if i<=j%sides<i+4]
        part.mesh(vertices,panel,shade(col,.79+(i//4%5)*.075),True,.30)
    for i in range(12):
        a=i*TAU/12
        coords=[]
        for j in range(15):
            p=PI/2*j/14
            coords.append(((r+.03)*math.cos(p)*math.cos(a),(r+.03)*math.cos(p)*math.sin(a),base+(rise+.045)*math.sin(p)))
        part.tube(coords,.047,GOLD,10,.46,.26)
    for k in [0,.21,.43]:
        p=PI/2*k;part.ring(0,0,base+rise*math.sin(p),r*math.cos(p)+.047,.052,GOLD,metallic=.22)
    part.col(0,0,base+rise-.01,base+rise+.23,.17,.11,GOLD)
    part.ball(0,0,base+rise+.30,.33,.33,.39,shade(GOLD,1.2),2)


def rotunda(part,w,d,h,solid,platform=None,columns=None):
    r=min(w,d)*.432
    if solid:
        # The lower western loggia is attached and open along the front.
        wing_x=-r*1.20
        wing_y=-r*.39
        span=r*1.43
        part.box(wing_x,wing_y,.19,span,r*1.14,.36,shade(STONE,1.09),.06)
        for i in range(3):
            x=wing_x+(i-1)*span*.43
            for y in [wing_y-r*.48,wing_y+r*.48]:
                part.col(x,y,.37,.57,.19,.175,STONE)
                part.col(x,y,.55,h*.41,.13,.106,shade(CREAM,1.10))
                part.col(x,y,h*.408,h*.45,.14,.18,CREAM)
        half=span*.21
        for i in [-.5,.5]:
            x=wing_x+i*span*.43
            band=[(x+half*math.cos(a),wing_y-r*.49,h*.36+half*.82*math.sin(a))
                  for a in [j*PI/24 for j in range(25)]]
            part.tube(band,.095,shade(CREAM,1.08),9)
        part.box(wing_x,wing_y,h*.46,span*1.047,r*1.07,.17,shade(CREAM,1.16),.066)
        part.box(wing_x,wing_y,h*.49,span*1.018,r*1.04,.15,shade(STONE,.94),.062)
        for i in range(6):
            x=wing_x+(i-2.5)*span*.162
            part.col(x,wing_y-r*.49,h*.49,h*.566,.049,.065,CREAM)
        part.box(wing_x,wing_y-r*.49,h*.562,span*.994,.17,.085,CREAM,.033)
        rosette_vine(part,[(wing_x-span*.41+.16*math.sin(i),wing_y-r*.53,.61+i*h*.028) for i in range(15)],2)
    floor=platform or part
    step=.13 if solid else .095
    for i in range(3 if solid else 4):
        floor.col(0,0,i*step,(i+1)*step,r*1.12-i*.13,r*1.10-i*.13,shade(CREAM,.91+.058*i),48)
    if solid:
        part.col(0,0,.36,h*.59,r*.92,r*.92,(.91,.73,.53),48)
        for j in range(3):
            part.ring(0,0,.58+j*h*.175,r*.925,.055,shade(CREAM,.96+.05*j))
    for i in range(10):
        a=i*TAU/10; x,y=math.sin(a)*r*.956,-math.cos(a)*r*.956
        if solid:
            if i:
                opening(part,math.sin(a-.31)*r*.933,-math.cos(a-.31)*r*.933,h*.23,r*.41,h*.227,a-.31)
            continue
        posts=columns or part
        posts.col(x,y,.38,.65,.186,.16,CREAM)
        posts.col(x,y,.64,h*.62,.104,.078,shade(CREAM,1.08))
        posts.col(x,y,h*.56,h*.64,.132,.153,CREAM)
        points=[(x*.98+math.sin(j*.73)*.12,y*.98+math.cos(j*.73)*.12,.49+h*.47*j/14) for j in range(15)]
        rosette_vine(part,points,i)
    if solid:
        front=-r*.97
        opening(part,0,front,.49,1.80,2.31,0,True,(.25,.34,.27))
        for x in [-1.45,1.45]:
            part.col(x,front-.24,.37,h*.63,.18,.11,CREAM)
            part.col(x,front-.24,.37,.54,.27,.25,STONE)
    base=.60 if solid else .67
    for z,color in [(h*(base-.055),CREAM),(h*(base-.024),shade(STONE,.93)),(h*(base-.006),CREAM)]:
        part.col(0,0,z,z+.085,r*1.03,r*1.03,color,48)
    dome(part,r*.97,h*base,h*(.36 if solid else .28),(.15,.52,.55) if solid else (.20,.46,.35))


def crescent(part,w,d,h):
    inner=Vector((.47,.065));r=.90
    axis=math.atan2(inner.y,inner.x)
    tip=math.acos((1.-r*r+inner.length_squared)/(2*inner.length))
    upper,lower=axis+tip,axis-tip
    def point(angle):return Vector((math.cos(angle),math.sin(angle)))
    arc=[point(upper+(TAU+lower-upper)*i/48) for i in range(49)]
    lower_inside,upper_inside=point(lower)-inner,point(upper)-inner
    a=math.atan2(lower_inside.y,lower_inside.x);b=math.atan2(upper_inside.y,upper_inside.x)-TAU
    arc.extend(inner+r*point(a+(b-a)*i/48) for i in range(1,48))
    shape=[(p.x*w*.60+w*.16,h*(.54+p.y*.415)) for p in arc]
    vertices=[]
    for depth,scale in [(-.355,.957),(-.208,1),(.208,1),(.355,.957)]:
        vertices.extend((x*scale,depth*d,h*.54+(z-h*.54)*scale) for x,z in shape)
    count=len(shape)
    part.mesh(vertices,[tuple(range(count)),tuple(reversed(range(count*3,count*4)))],(.97,.72,.29),False,.49,.17)
    for i in range(3):
        loop=[(i*count+j,(i+1)*count+j,(i+1)*count+(j+1)%count,i*count+(j+1)%count) for j in range(count)]
        part.mesh(vertices,loop,[(.99,.79,.39),(.91,.64,.26),(.99,.79,.39)][i],True,.46,.22)
    for depth in [-.365,.365]:
        part.tube([(x*.95,depth*d,h*.54+(z-h*.54)*.95) for x,z in shape+[shape[0]]],.039,(1.,.875,.54),9,.52,.19)
        for x,z,radius,turn in [(-.29,.60,.119,.8),(-.23,.77,.093,-.48),(-.25,.39,.10,1.95),(-.15,.24,.074,2.57)]:
            spiral=[]
            for i in range(26):
                t=i/25;a=turn+TAU*t*1.14
                factor=radius*(1-.96*t)
                spiral.append((w*(x+factor*math.cos(a)),depth*d,h*(z+factor*math.sin(a))))
            part.tube(spiral,[.05-i*.0013 for i in range(26)],(1.,.855,.45),8,.44,.23)
    for i in range(3):
        part.col(0,0,i*h*.043,(i+1)*h*.043,w*(.245-i*.033),w*(.235-i*.028),shade(STONE,.90+i*.13),28)


def fountain(part,w,d,h):
    r=w*.5-.125
    part.col(0,0,0,h*.25,r,r,shade(STONE,.78),72)
    for i in range(36):
        a=(i+.5)*TAU/36
        r0=r*.968
        part.box(math.sin(a)*r0,-math.cos(a)*r0,h*.275,r*TAU/36-.018,.27,h*.40,
                 shade(CREAM,.87+(i%6)*.046),.07,rz=a)
        part.ball(math.sin(a)*r*.996,-math.cos(a)*r*.996,h*.276,.18,.099,.13,shade(GOLD,.84),2)
    part.ring(0,0,h*.48,r*.975,.125,CREAM,metallic=.05)
    part.ring(0,0,h*.095,r,.109,shade(STONE,.95))
    part.col(0,0,h*.245,h*.28,w*.444,w*.444,(.31,.59,.57),72)
    part.col(0,0,h*.27,h*.88,w*.127,w*.103,CREAM,48)
    part.col(0,0,h*.82,h,w*.129,w*.133,shade(CREAM,.92),48)
    part.ring(0,0,h*.927,w*.129,.053,CREAM)


def bridge(part,w,d,h):
    def crown(t):return h*(.72+.27*(1-t*t))
    def arch(t):return max(.04,h*.78*math.sqrt(max(0,1-(t/.69)**2)))
    n=50
    arch_shape=[(d*.5*(2*i/n-1),crown(2*i/n-1)) for i in range(n+1)]
    arch_shape += [(d*.5*(2*i/n-1),arch(2*i/n-1)) for i in reversed(range(n+1))]
    part.extrusion(arch_shape,w,(0,0,0),shade(CREAM,.90),PI/2)
    for side in [-1,1]:
        x=w*.511*side
        caps=[(x,-d*.5*(2*i/24-1),crown(2*i/24-1)-.135) for i in range(25)]
        part.tube(caps,.104,CREAM,10)
        lower=[(x,-d*.5*(2*i/32-1),arch(2*i/32-1)+.07) for i in range(33)]
        part.tube(lower,.121,shade(CREAM,1.08),10)
        for i in range(17):
            t=(i+.5)/17*2-1
            z=arch(t)+.105
            part.box(x,-d*t*.5,z,.115,d/17*.84,.21,shade(STONE,.81+(i%6)*.053),.03)
        for i in range(13):
            t=(i+.5)/13*2-1
            z=crown(t)-.29
            part.box(x,-d*t*.50,z,.092,d/13*.84,.19,shade(CREAM,.86+(i%4)*.052),.029)
    for s in [-1,1]:
        for i in range(3):
            part.box(0,s*d*.455,h*(.15+i*.15),w*(1.12-i*.03),d*(.11-i*.009),h*.146,shade(STONE,1.06+i*.06),.090)


def decorated_rail(part,w,d,h,col,style):
    posts=[-w*.455,w*.455]
    for x in posts:
        for z,wd,hd in [(h*.15,.245,.20),(h*.52,.176,.62),(h*.866,.20,.14)]:
            part.box(x,0,z,wd,d*.83,hd*h,CREAM,.036)
        part.ball(x,0,h*.93,.20,.20,.17,shade(CREAM,1.06),2)
    for z,cap in [(h*.21,shade(STONE,.90)),(h*.75,shade(CREAM,1.03))]:
        part.box(0,0,z,w,d*.80,h*.15,cap,.047)
    if style.startswith("village"):
        for z in [.43,.68]:part.box(0,0,z*h,w,d*.59,.115,shade(WOOD,.94+z),.035)
        return
    clr=col
    for i in range(7):
        x=w*((i+.5)/7-.5)
        part.col(x,0,h*.24,h*.72,.046,.051,shade(clr,.92+i%3*.07),11)
        part.ball(x,0,h*.49,.14,.145,.21,shade(clr,1.06),2)
    if 'west' in style or 'east' in style:
        for y in [-d*.40,d*.40]:
            for i in range(3):
                x=w*(i/3-.33)
                points=[(x+j*.023-.115,y,h*(.37+.13*math.sin(j*PI/10))) for j in range(11)]
                part.tube(points,.015,GOLD,6,.53,.20)
                part.ball(x,y,h*.52,.069,.032,.069,CREAM,1)


def steps(part,w,d,h):
    for i in range(5):
        y=d*(.4-i*.2);top=h*(i+1)/5
        part.box(0,y,top/2,w,d/5+.012,top,shade(STONE,.91+i*.045),.035)
        for j in range(6):
            x=(j/5-.5)*w*.85
            part.box(x,y-d*.054,top-.012,w/6-.019,d*.055,.031,shade(CREAM,.93+(j+i)%4*.035),.011)


def leaf(part,x,y,z,length,width,color,yaw,tilt=.4):
    points=[(0,0,0),(-width*.77,length*.26,.03),(0,length*.50,.145*length),(width*.77,length*.26,.025),
            (width*.65,length*.66,.045),(0,length,0),(-width*.65,length*.66,.049),(0,length*.52,-.014)]
    rotation=Euler((tilt,0,yaw)).to_matrix()
    verts=[rotation@Vector(p)+Vector((x,y,z)) for p in points]
    part.mesh(verts,[(0,1,2),(0,2,3),(1,6,2),(3,2,4),(2,6,5),(2,5,4),(0,7,1),(0,3,7),(1,7,6),(3,4,7),(4,5,7),(6,7,5)],color)


def vegetation(part,crown,w,d,h,key):
    if key=="pine":
        part.col(0,0,0,h*.77,.18,.077,WOOD)
        for i in range(5):
            r=w*(.45-.069*i);z=h*(.21+i*.143)
            crown.col(0,0,z,z+h*.37,r,r*.08,shade((.15,.35,.25),.90+i*.094),20)
            for j in range(11):
                a=j*TAU/11+i*1.21
                points=[(0,0,z+h*.20),(r*.69*math.cos(a),r*.69*math.sin(a),z+h*.07),(r*math.cos(a),r*math.sin(a),z)]
                crown.tube(points,[r*.21,r*.17,.028],shade((.23,.45,.29),.79+(j+i)%5*.092),8)
        return
    if key=="palm":
        points=[(.44*(i/16)**2, .15*math.sin(i*PI/28),h*.82*i/16) for i in range(17)]
        part.tube(points,[.218-i*.006 for i in range(17)],(.55,.38,.26),13)
        for i,(x,y,z) in enumerate(points[1:-1]):part.ring(x,y,z,.222-i*.006,.023,shade(WOOD,1.4),sides=12)
        x,y,z=points[-1]
        for i in range(10):
            a=i*2.399
            dx,dy=math.sin(a),math.cos(a)
            crown.tube([(x+dx*t*w*.42,y+dy*t*d*.42,z+h*(.18*math.sin(PI*t)-.18*t)) for t in [0,.2,.4,.6,.8,1]],.043,shade(MIDGREEN,1.16),8)
            for j in range(1,8):
                t=j/8;p=(x+dx*t*w*.42,y+dy*t*d*.42,z+h*(.18*math.sin(PI*t)-.18*t))
                for s in [-1,1]:leaf(crown,*p,w*(1-t)*.17+.13,w*.024,shade(MIDGREEN,.97+i%5*.088),-a+s*.72,-.30)
        return
    color={"pink-tree":(.94,.62,.71),"gold-tree":(.89,.73,.24),"green-tree":(.48,.66,.23)}[key]
    part.tube([(0,0,0),(.13,-.07,h*.32),(-.09,.04,h*.65)],[w*.059,w*.037,w*.014],
              (.43,.27,.18),13)
    for i in range(8):
        a=i*2.399;iheight=h*(.67+.035*(i%5))
        x,y=math.cos(a)*w*.24,math.sin(a)*d*.26
        part.tube([(.04,0,h*.36),(x*.40,y*.45,h*.52),(x,y,iheight)],[.16,.10,.043],shade(WOOD,1.32),9)
        crown.ball(x,y,iheight,w*.42,d*.44,h*.255,shade(color,.78+(i%5)*.11),2,tilt=.21*math.sin(i))
        for j in range(6):
            t=a+j*2.399
            px=x+math.cos(t)*w*(.14+(j%2)*.035)
            py=y+math.sin(t)*d*.16
            pz=iheight+h*(.014+(j%4)*.045)
            crown.ball(px,py,pz,w*.17,d*.165,h*.125,shade(color,.82+((j+i)%6)*.085),2,tilt=.4*math.sin(t))
            for k in range(7):
                a2=t+k*2.399
                spread=w*(.024+.008*(k%4))
                leaf(crown,px+math.cos(a2)*spread,py+math.sin(a2)*spread,pz+h*(.037+k%3*.009),
                     w*(.047+(k%4)*.009),w*(.019+(k%4)*.004),
                     shade(color,.85+((j+i+k)%6)*.10),a2,.27+k%3*.20)
            if key=="pink-tree" and j%2==0:
                blossom(crown,px+.05,py-.045,pz+h*.058,w*.052,(1,.79,.86))


def flower_cluster(part,w,d,h,key):
    clr={"lavender":(.63,.40,.78),"hydrangea":(.34,.59,.88),"daisy":(.99,.92,.74),"shrub":(.37,.59,.21)}[key]
    for i in range(9):
        a=i*2.399;r=math.sqrt(i/8)*.34
        x,y=w*math.cos(a)*r,d*math.sin(a)*r
        t=h*(.59+i%4*.102)
        part.ball(x,y,h*.23,w*.32,d*.28,h*.36,shade(MIDGREEN,.86+(i%5)*.079),2)
        for j in range(3):
            leaf(part,x,y,h*.11+j*.089,h*.54,h*.115,shade(MIDGREEN,.78+j*.14),a+j*2.399,.48)
        if key=="shrub":
            part.ball(x,y,t*.76,w*.43,d*.43,h*.62,shade(clr,.86+i%5*.085),2)
            continue
        part.tube([(x,y,.025),(x+.012,y-.023,t)],[.031,.012],VINE,6)
        if key=="lavender":
            for j in range(5):
                part.ball(x,y,t+j*.032,.113-j*.009,.109-j*.009,.06,shade(clr,.82+j*.083),2)
        elif key=="hydrangea":
            for j in range(5):
                v=j*TAU/5;blossom(part,x+.070*math.cos(v),y+.065*math.sin(v),t+(j%3)*.025,.075,clr,4)
        else:
            blossom(part,x,y,t,.118,clr,7)


def weathered_block(part,x,y,z,w,d,h,base,rotation):
    # A ledge has an undercut foot, a fractured vertical face and a weathered crown.
    side_count=9
    angles=[rotation+(i+(part.rng.random()-.5)*.35)*TAU/side_count for i in range(side_count)]
    radii=[.86+.22*part.rng.random() for _ in angles]
    heights=[.66+.36*part.rng.random() for _ in angles]
    sections=[(.01,.78),(.075,.96),(.24,1.00),(.56,.93),(.81,.86),(.94,.70),(1.0,.56)]
    shear=part.rng.uniform(-.27,.27)
    rings=[]
    for progress, radius in sections:
        rings.append([(x+w*(.5*radius*radii[i]*math.cos(a)+shear*progress),
                       y+d*(.5*radius*radii[i]*math.sin(a)+.07*progress),
                       z+h*progress*(.55+.45*heights[i])) for i,a in enumerate(angles)])
    grey=[shade(base,f) for f in [.69,.78,.88,.95,.99,1.05,1.14,1.19]]
    for j, ring in enumerate(rings[:-1]):
        upper=rings[j+1]
        for i in range(side_count):
            after=(i+1)%side_count
            tone=3+(i*7)%3+(j>=4)-(j<2)*2
            part.mesh([ring[i],ring[after],upper[after],upper[i]],[(0,1,2),(0,2,3)],grey[tone],j not in (2,3),.92)
    part.mesh(rings[-1], [tuple(range(side_count))],grey[-1],True,.90)
    for i in range(2):
        # Fine curves lie in the fracture, below the rounded crown.
        j=(2+i*4)%side_count
        points=[tuple(Vector(ring[j])*.61+Vector(ring[(j+1)%side_count])*.39) for ring in rings[1+i:5]]
        offset=Vector((math.cos(angles[j]+.27)*w*.012,math.sin(angles[j]+.27)*d*.012,0))
        part.tube([Vector(p)+offset for p in points],[h*(.014-k*.0019) for k in range(len(points))],grey[0],6,.98)
    for i in range(part.rng.randrange(1,4)):
        p=part.rng.randrange(side_count)
        px,py,pz=rings[5+i%2][p]
        part.ball(px,py,pz-h*.009,w*(.18+i*.032),d*.15,h*.044,shade(MIDGREEN,.87+i*.12),2,tilt=part.rng.uniform(-.30,.30),rough=.98)


def rocks(part,w,d,h,key):
    cliff=key=="cliff-rock"
    base=(.59,.59,.61) if cliff else (.68,.66,.63)
    for i,(dx,dy,s) in enumerate([(-.34,.015,.68),(-.16,.113,.91),(.085,.15,1.0),(.31,-.07,.78),(.16,-.21,.49)]):
        z=-.025*h
        color=shade(base,.87+(i*3%5)*.051)
        rotation=part.rng.uniform(-.36,.36)
        width=w*(.48 if cliff else .46)
        weathered_block(part,w*dx,d*dy,z,width,d*(.69+s*.12),h*s,color,rotation)
    if not cliff:
        for i in range(3):
            weathered_block(part,w*(i-1)*.24,-d*.36,0,w*.20,d*.32,h*.22,shade(base,.88+i*.06),i*.83)


def sailboat(part,w,d,h):
    # Oval planked hull, with an open cockpit, ribs and two shaped sails.
    for i in range(5):
        r=1-i*.077
        path=[(w*.49*r*math.cos(a)*(.94-.12*math.sin(a)),d*.50*r*math.sin(a),h*(.071+i*.029)+.11*math.sin(a)**2)
              for a in [j*TAU/40 for j in range(41)]]
        part.tube(path,w*.075,[(.68,.43,.23),(.83,.62,.36),(.36,.56,.63),CREAM,GOLD][i],10)
    part.ball(0,0,h*.06,w*.79,d*.90,h*.11,WOOD,2)
    for i in range(7):part.box(0,(i/6-.5)*d*.59,h*.14,w*.56,.13,.085,shade(WOOD,1.19+i%4*.073))
    part.tube([(0,0,.17),(0,0,h*.95)],[.060,.039],WOOD,10)
    for side in [-1,1]:
        outline=[(.036,h*.30),(.98*w*.47,h*.34),(.78*w*.44,h*.46),(.15*w,h*.80),(.035,h*.95)]
        branch=[(x*side,z if side==1 else z*.81) for x,z in outline]
        part.extrusion(branch,.036,(0,side*.05,0),CREAM if side==1 else (.32,.58,.69))
        part.tube([(x,side*.075,z) for x,z in branch+[branch[0]]],.018,shade(WOOD,1.38),6)
        part.tube([(0,0,h*.89),(w*.43*side,-d*.23,h*.18)],.015,CREAM,6)
    part.extrusion([(0,h*.99),(.41,h*.965),(0,h*.935)],.034,(0,0,0),(.75,.30,.24))


def waterfall(part,w,d,h):
    base=(.56,.58,.61)
    for i in range(3):
        z=h*(.22+i*.234);y=d*(-.30+i*.305);span=w*(.71-i*.10)
        centre=w*(-.25+i*.248)
        floor=max(0,z-h*.259)
        for j in range(5):
            x=centre+(j-2)*w*.175
            step_h=(z-floor)*(1.2 if j in [0,4] else .97)+.045
            weathered_block(part,x,y+d*.035,floor,w*(.31+j%3*.015),d*.46,step_h,
                            shade(base,.87+.033*(i+j)),.16*j)
        shape=[(centre+span*.526*math.cos(a),y+d*.174*math.sin(a)*(1+.065*math.sin(a*3)),z+.027)
               for a in [j*TAU/28 for j in range(28)]]
        part.mesh(shape,[tuple(range(len(shape)))],(.15,.58,.65),True,.33)
        part.tube(shape+[shape[0]],.032,(.42,.73,.77),7,.37)
        lip=y-d*.164
        river=[(centre+(j/18-.5)*span*.84,lip+.032*math.sin(j*.8),z+.037) for j in range(19)]
        part.tube(river,.042,(.66,.88,.93),7,.34)
        for j in range(18):
            x=centre+(j/17-.5)*span*.82
            flow=.91+.14*math.sin(j*.95+i)
            p=[(x,lip+.041,z+.025),(x+.011,lip-d*.060,z-h*.025),
               (x-.036,lip-d*.103,z-h*.125*flow),(x-.044,lip-d*.142,z-h*.227)]
            part.tube(p,w*(.013+(j%4)*.0017),shade((.42,.80,.88),.79+j%5*.082),8,.31)
        for j in range(11):
            x=centre+(j/10-.5)*span*.84
            part.ball(x,lip-d*(.132+.023*math.sin(j*2.4)),z-h*.222,.27,.24,.087,shade((.76,.94,.95),.84+j%4*.053),2)


def sail_canopy(part,w,d,h):
    corners=[Vector((-w*.49,-d*.48,h*.88)),Vector((w*.49,-d*.43,h*.76)),Vector((w*.16,d*.49,h*.94))]
    n=20
    vertices={}
    def point(i,j):
        b=i/n;c=j/n;a=1-b-c
        p=a*corners[0]+b*corners[1]+c*corners[2]
        p.z-=h*(.14*math.sqrt(max(0,(a*b+b*c+c*a)*3))+.13*27*a*b*c)
        return p
    verts=[]
    for i in range(n+1):
        for j in range(n+1-i):
            vertices[i,j]=len(verts);verts.append(point(i,j))
    cloth=(.22,.69,.72)
    faces=[]
    for i in range(n):
        for j in range(n-i):
            faces.append((vertices[i,j],vertices[i+1,j],vertices[i,j+1]))
            if i+j<n-1:faces.append((vertices[i+1,j],vertices[i+1,j+1],vertices[i,j+1]))
    part.mesh(verts,faces,cloth,True,.69)
    part.mesh(verts,[tuple(reversed(f)) for f in faces],shade(cloth,.91),True,.76)
    for side in [[point(0,j) for j in range(n+1)],[point(i,0) for i in range(n+1)],[point(i,n-i) for i in range(n+1)]]:
        part.tube(side,.027,shade(cloth,1.16),8)
    for x,y,z in corners:
        part.col(x,y,0,z+.12,.061,.039,WOOD,10)
        part.ball(x,y,z+.15,.127,.127,.147,GOLD,2)
        part.col(x,y,0,.19,.105,.105,STONE,12)


def simple_prop(part,w,d,h,key):
    if key=="orrery":
        for i in range(4):part.col(0,0,h*.041*i,h*.041*(i+1),w*(.30-i*.045),w*(.30-i*.046),shade(CREAM,.88+i*.06),32)
        part.col(0,0,h*.12,h*.76,w*.095,w*.021,GOLD,16)
        for i in range(4):
            angle=i*2.369;size=w*(.21+i*.070);z=h*(.58+i*.074)
            part.ring(0,0,z,size,.031,shade(GOLD,1.02),turn=.13*i,metallic=.34)
            part.ball(size*math.cos(angle),size*math.sin(angle),z+.12,.40,.40,.39,[(.95,.69,.22),(.30,.59,.74),(.82,.46,.20)][i%3],2)
        part.ball(0,0,h*.89,.73,.73,.73,shade(GOLD,1.21),2)
        return
    if key=="lamp":
        part.col(0,0,0,h*.12,w*.47,w*.39,(.12,.28,.24),14)
        part.col(0,0,h*.10,h*.83,.104,.049,(.14,.33,.28),12)
        for z in [.19,h*.19,h*.73,h*.82]:part.ring(0,0,z,.110,.020,GOLD,sides=18,metallic=.18)
        part.ball(0,0,h*.90,w*.92,d*.89,h*.184,(1,.75,.39),3,.27)
        return
    if key.endswith("post"):
        if key=="dock-post":
            part.col(0,0,0,h*.98,w*.47,w*.46,shade(WOOD,1.56),12)
            part.col(0,0,h*.92,h*.99,w*.50,w*.47,CREAM,12)
            for z in [.20,h*.48,h*.65]:part.ring(0,0,z,w*.46,.014,shade(WOOD,1.35),sides=18)
        else:
            for z,sz,t in [(h*.12,1,.24),(h*.49,.84,.6),(h*.77,.96,.12)]:
                part.box(0,0,z,w*sz,d*sz,h*t,shade(CREAM,1+z*.10),.065)
            part.ball(0,0,h*.90,w*.86,d*.86,h*.23,shade(CREAM,1.08),2)
        return
    if key=="dock-rope":
        for s in [-1,1]:
            pts=[(w*(j/24-.5),s*d*.115,h*(.31+.66*abs(2*j/24-1)**1.67)) for j in range(25)]
            part.tube(pts,.034,CREAM,9)
        return
    if key=="dock-deck":
        for j in range(10):
            y=(j/9-.5)*d*.90
            part.box(0,y,h*.50,w,d*.097,h,shade((.64,.44,.27),.81+(j%5)*.104),.036)
            for x in [-w*.411,w*.411]:part.ball(x,y,h*.992,.061,.06,.023,GOLD,1)
        return
    if key=="parasol":
        part.col(0,0,0,.12,w*.16,w*.14,STONE)
        part.col(0,0,.10,h*.91,.064,.037,WOOD)
        for j in range(10):
            a,b=j*TAU/10,(j+1)*TAU/10
            coords=[(0,0,h*.95)]+[(w*.5*math.cos(t),d*.50*math.sin(t),h*.72)
                                     for t in [a+(b-a)*i/5 for i in range(6)]]
            part.mesh(coords,[(0,i,i+1) for i in range(1,6)],(.28,.57,.76) if j%2 else CREAM,True)
            part.mesh(coords,[(0,i+1,i) for i in range(1,6)],shade((.28,.57,.76),1.07) if j%2 else shade(CREAM,.95))
            part.tube([coords[0],coords[1]],.020,shade(WOOD,1.32),7)
        part.ball(0,0,h*.97,.16,.16,.19,GOLD,2)
        return
    if key=="bench":
        iron=(.13,.26,.24)
        for x in [-w*.37,w*.37]:
            part.tube([(x,-d*.38,0),(x,-d*.22,h*.40),(x,d*.22,h*.40),(x,d*.32,h*.89)],.052,iron,9)
            part.tube([(x,d*.32,0),(x,d*.30,h*.50),(x,-d*.28,h*.59)],.052,iron,9)
        for j in range(4):part.box(0,(j/3-.5)*d*.61,h*.44,w,d*.155,.082,shade((.65,.38,.17),.92+j*.047))
        for j in range(3):part.box(0,d*.275,h*(.61+j*.133),w,.078,.103,shade((.76,.44,.20),.92+j*.056))
        for x in [-w*.43,w*.43]:part.ball(x,0,h*.62,.13,.13,.13,GOLD,2)
        return
    if key in {"flower-bed","flower-pot"}:
        if key=="flower-bed":
            part.box(0,0,h*.25,w,d,h*.40,STONE,.10)
            part.box(0,0,h*.43,w*.90,d*.84,.082,WOOD,.08)
            for j in range(9):
                part.box((j/8-.5)*w*.90,-d*.46,h*.29,w*.102,.10,h*.28,shade(CREAM,.86+j%4*.067),.026)
        else:
            part.col(0,0,0,h*.52,w*.32,w*.47,(.72,.39,.24),16)
            part.ring(0,0,h*.52,w*.465,.038,(.85,.52,.28))
        for i in range(9):
            a=i*2.399;x,y=w*.35*math.cos(a),d*.31*math.sin(a)
            part.ball(x,y,h*.55,w*.24,d*.26,h*.38,shade(MIDGREEN,.80+i%4*.104),2)
            blossom(part,x,y,h*(.71+i%3*.10),.10,[(.96,.59,.72),(.42,.62,.91),(.99,.85,.45)][i%3])
        return
    if key=="flower-arch":
        path=[(-w*.43,0,0),(-w*.43,0,h*.55)]
        path += [(w*.43*math.cos(i*PI/20),0,h*(.55+math.sin(i*PI/20)*.40)) for i in range(20,-1,-1)]
        path += [(w*.43,0,h*.55),(w*.43,0,0)]
        part.tube(path,.109,shade(WOOD,1.27),12)
        for i in range(2,len(path)-2):
            x,y,z=path[i]
            leaf(part,x,-.20,z,.30,.13,shade(MIDGREEN,.84+i%5*.081),i*.91,.57)
            if i%2==0:
                part.ball(x,0,z,.33,.36,.32,shade(MIDGREEN,.83+i%4*.11),2)
                for j in range(7):
                    a=j*TAU/7;part.ball(x+math.cos(a)*.12,-.213,z+math.sin(a)*.12,.106,.07,.113,(.97,.68,.14),1)
                part.ball(x,-.245,z,.143,.091,.143,WOOD,2)
        return
    cart=key.endswith("cart")
    tint=(.34,.63,.56) if "village" in key or "canopy" in key else (.39,.65,.59)
    if key=="market-sign":
        for x in [-w*.29,w*.29]:
            part.box(x,0,h*.44,w*.12,d*.46,h*.87,WOOD,.041)
        part.box(0,0,h*.72,w,d*.45,h*.46,shade(WOOD,1.54),.05)
        part.box(0,-d*.22,h*.72,w*.86,d*.09,h*.36,CREAM,.036)
        for j in range(3):part.box(0,-d*.27,h*(.82-j*.095),w*(.66-j*.079),.016,.025,WOOD,.006)
        return
    for x in [-w*.43,w*.43]:
        for y in [-d*.43,d*.43]:
            part.col(x,y,h*.17 if cart else 0,h*.92,.055,.038,shade(WOOD,1.27))
    for i in range(12):
        x=(i/11-.5)*w;clr=CREAM if i%2 else tint
        segment=[(x,d*.50,h*.85),(x,0,h*.96),(x,-d*.50,h*.77)]
        part.tube(segment,.055,clr,10)
        part.box(x,-d*.19,h*.875,w/11+.021,d*.66,.049,clr,.019,rx=.185)
        part.ball(x,-d*.49,h*.744,w*.13,.065,.129,clr,2)
    if key=="market-canopy":return
    part.box(0,0,h*.39,w*.91,d*.81,h*.35,shade(WOOD,1.49),.069)
    for i in range(5):part.box(0,-d*.40,h*(.256+.052*i),w*.88,.078,h*.047,shade(WOOD,1.63+(i%3)*.10),.028)
    for j in range(3):
        x=(j-1)*w*.25
        part.box(x,-d*.08,h*.59,w*.22,d*.40,.105,shade(WOOD,1.61),.029)
        for i in range(7):
            part.ball(x+math.cos(i*2.399)*w*.07,-d*.09+math.sin(i*2.399)*d*.13,h*(.64+i%3*.011),
                      .19,.18,.17,[(.92,.57,.17),(.58,.65,.29),(.87,.35,.27)][(j+i//4)%3],2)
    if cart:
        for x in [-w*.44,w*.44]:
            for y in [-d*.32,d*.30]:
                r=h*.156
                points=[(x,y+math.cos(i*TAU/24)*r,h*.16+math.sin(i*TAU/24)*r) for i in range(25)]
                part.tube(points,.038,WOOD,9)
                for j in range(6):part.tube([(x,y,h*.16),(x,y+math.cos(j*TAU/6)*r,h*.16+math.sin(j*TAU/6)*r)],.019,CREAM,6)


def build_asset(key,dims):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    w,d,h=dims;rng=random.Random(key)
    part=Part(key,rng)
    parts=[part]
    if key.startswith('cottage-'):
        village_cottage(part,w,d,h,key)
    elif key in {'market-coral','market-salmon','boathouse'}:
        house(part,w,d,h,key)
    elif key=='gazebo':
        platform,columns=Part('gazebo-platform',rng),Part('gazebo-columns',rng)
        parts.extend([platform,columns])
        rotunda(part,w,d,h,False,platform,columns)
    elif key=='observatory':rotunda(part,w,d,h,True)
    elif key=="crescent":crescent(part,w,d,h)
    elif key=="fountain":fountain(part,w,d,h)
    elif key.endswith("-bridge"):bridge(part,w,d,h)
    elif "rail" in key or key=="village-fence":
        decorated_rail(part,w,d,h,TEAL if "west" in key else (.34,.61,.70),key)
    elif key.endswith("steps"):steps(part,w,d,h)
    elif key in {"gold-tree","pink-tree","green-tree","pine","palm"}:
        foliage=Part("canopy",rng);parts.append(foliage);vegetation(part,foliage,w,d,h,key)
    elif key in {"lavender","hydrangea","daisy","shrub"}:flower_cluster(part,w,d,h,key)
    elif key.endswith("-rock"):rocks(part,w,d,h,key)
    elif key=="sailboat":sailboat(part,w,d,h)
    elif key=="waterfall":waterfall(part,w,d,h)
    elif key=="market-canopy":sail_canopy(part,w,d,h)
    else:simple_prop(part,w,d,h,key)
    all_vertices=[v for p in parts for v in p.vertices]
    lo=[min(v[i] for v in all_vertices) for i in range(3)]
    hi=[max(v[i] for v in all_vertices) for i in range(3)]
    scale=[dims[i]/(hi[i]-lo[i]) for i in range(3)]
    origin=[(lo[0]+hi[0])/2,(lo[1]+hi[1])/2,lo[2]]
    for p in parts:
        p.vertices=[tuple((v[i]-origin[i])*scale[i] for i in range(3)) for v in p.vertices]
        p.build()
    bpy.ops.export_scene.gltf(filepath=str(DEST/(key+".glb")),export_format="GLB",
                               export_animations=False,export_normals=True,export_materials="EXPORT")
    print("MOONBAY",key,(DEST/(key+".glb")).stat().st_size,flush=True)


requested=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
for key,item in ASSETS.items():
    if not requested or key in requested:
        build_asset(key,item['dimensions'])
