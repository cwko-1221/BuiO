"""One stage for every picture on the platform: same camera, light and materials, so the modules look like one family.

Built on the pet room's modelling kit (scripts/life-art/lib.py). Run through render.mjs."""
import bpy, bmesh, math, os, random, sys
from mathutils import Vector, Matrix
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '../..'))
sys.path.insert(0, os.path.join(ROOT, 'scripts/life-art'))
import lib, furniture_a, furniture_b, furniture_c, props
TEX = os.path.join(ROOT, 'pet-app/src/life/textures'); PETS = os.path.join(ROOT, 'pet-app/src/coast/assets')
hexc = lib.hexc
MATS = {}
LOOK = dict(  # roughness, metal, bump picture, bump, sheen, coat
    wood=(.55, 0, 'wood', .10, 0, .10), paint=(.42, 0, None, 0, 0, .25), metal=(.28, .85, None, 0, 0, 0), cloth=(.9, 0, 'cloth', .25, .4, 0),
    plush=(.95, 0, 'plush', .35, .6, 0), leafy=(.75, 0, 'leafy', .3, .2, 0), leaf=(.6, 0, None, 0, .2, 0), stone=(.85, 0, 'stone', .3, 0, 0),
    rope=(.9, 0, 'rope', .3, 0, 0), wicker=(.8, 0, 'wicker', .4, 0, 0), bark=(.9, 0, 'bark', .4, 0, 0))

def material(name):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    col = nt.nodes.new('ShaderNodeVertexColor'); col.layer_name = 'c'; out = col.outputs['Color']
    if name.startswith('decal-'):
        im = nt.nodes.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(os.path.join(TEX, name + '.webp')); mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs[0].default_value = 1
        nt.links.new(out, mix.inputs[6]); nt.links.new(im.outputs[0], mix.inputs[7]); nt.links.new(mix.outputs[2], b.inputs['Base Color']); nt.links.new(im.outputs[1], b.inputs['Alpha']); b.inputs['Roughness'].default_value = .8
    elif name in ('glass', 'water'):
        nt.links.new(out, b.inputs['Base Color']); b.inputs['Transmission Weight'].default_value = 1; b.inputs['Roughness'].default_value = .03 if name == 'glass' else .08; b.inputs['IOR'].default_value = 1.18 if name == 'glass' else 1.1
    elif name in ('glow', 'flame', 'halo'):
        nt.links.new(out, b.inputs['Base Color']); nt.links.new(out, b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 1.1 if name == 'glow' else 3
    else:
        r, metal, tex, bump, sheen, coat = LOOK.get(name, LOOK['paint'])
        if tex:
            im = nt.nodes.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(os.path.join(TEX, tex + '.webp'))
            mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs[0].default_value = .45 if tex == 'wood' else .3
            nt.links.new(out, mix.inputs[6]); nt.links.new(im.outputs[0], mix.inputs[7]); out = mix.outputs[2]
            bm = nt.nodes.new('ShaderNodeBump'); bm.inputs['Strength'].default_value = bump; bm.inputs['Distance'].default_value = .02; nt.links.new(im.outputs[0], bm.inputs['Height']); nt.links.new(bm.outputs[0], b.inputs['Normal'])
        nt.links.new(out, b.inputs['Base Color']); b.inputs['Roughness'].default_value = r; b.inputs['Metallic'].default_value = metal
        b.inputs['Sheen Weight'].default_value = sheen; b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .3
        if name == 'leaf': b.inputs['Subsurface Weight'].default_value = .12
    MATS[name] = m; return m

def put(p, at=(0, 0, 0), yaw=0, scale=1):
    """Turns a Piece into objects and stands it on the stage."""
    m = Matrix.Translation(Vector(at)) @ Matrix.Rotation(math.radians(yaw), 4, 'Z') @ Matrix.Scale(scale, 4)
    for bm, mat, sharp, node in p.bms:
        bm.normal_update(); me = bpy.data.meshes.new('part'); bm.to_mesh(me); bm.free(); me.shade_smooth()
        if sharp < 180: me.set_sharp_from_angle(angle=math.radians(sharp))
        me.materials.append(material(mat)); ob = bpy.data.objects.new('part', me); ob.matrix_world = m; bpy.context.collection.objects.link(ob)
        if sharp < 180: w = ob.modifiers.new('w', 'WEIGHTED_NORMAL'); w.keep_sharp = True; w.weight = 60
    p.bms = []

def make(fn, at=(0, 0, 0), yaw=0, scale=1):
    p = lib.Piece('x'); fn(p); put(p, at, yaw, scale)

def piece(id, at=(0, 0, 0), yaw=0, scale=1):
    random.seed(id); make(furniture_a.PIECES[id][0], at, yaw, scale)

def flat(name, colour, rough=.45):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*lib.col(colour), 1); b.inputs['Roughness'].default_value = rough; b.inputs['Coat Weight'].default_value = .25; return m

def picture(path, w, h, at):
    """A flat picture facing the camera, see-through where the file is."""
    me = bpy.data.meshes.new('picture'); me.from_pydata([(-w / 2, 0, 0), (w / 2, 0, 0), (w / 2, 0, h), (-w / 2, 0, h)], [], [(0, 1, 2, 3)]); uv = me.uv_layers.new()
    for l, q in zip(uv.data, ((0, 0), (1, 0), (1, 1), (0, 1))): l.uv = q
    m = bpy.data.materials.new('picture'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; im = nt.nodes.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(path)
    nt.links.new(im.outputs[0], b.inputs['Base Color']); nt.links.new(im.outputs[1], b.inputs['Alpha']); b.inputs['Roughness'].default_value = .5; me.materials.append(m)
    o = bpy.data.objects.new('picture', me); o.location = at; bpy.context.collection.objects.link(o)

FONTS = {}
def text(s, at, size=1, colour='coral', yaw=0, pitch=90, depth=.12, bevel=.03, roll=0, font='ARLRDBD.TTF', space=1):
    """Solid letters, softly rounded, facing the camera."""
    if font not in FONTS: FONTS[font] = bpy.data.fonts.load('C:/Windows/Fonts/' + font)
    c = bpy.data.curves.new('t', 'FONT'); c.body = s; c.font = FONTS[font]; c.size = size; c.space_character = space; c.extrude = depth; c.bevel_depth = bevel; c.bevel_resolution = 4; c.align_x = 'CENTER'; c.align_y = 'BOTTOM_BASELINE'
    c.materials.append(flat('t', colour)); ob = bpy.data.objects.new('t', c); ob.matrix_world = Matrix.Translation(Vector(at)) @ Matrix.Rotation(math.radians(yaw), 4, 'Z') @ Matrix.Rotation(math.radians(roll), 4, 'Y') @ Matrix.Rotation(math.radians(pitch), 4, 'X'); bpy.context.collection.objects.link(ob); return ob

def pet(name, at=(0, 0, 0), yaw=0, height=1.5, action='Idle', frame=.25):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(PETS, name + '.glb')); new = [o for o in bpy.data.objects if o not in before]
    arm = next((o for o in new if o.type == 'ARMATURE'), None)
    if arm:
        arm.animation_data_create()
        for t in list(arm.animation_data.nla_tracks): arm.animation_data.nla_tracks.remove(t)
        acts = [a for a in bpy.data.actions if a.name.split('.')[0].split('_')[0] == action and a.get('used') is None]
        if acts:
            a = acts[-1]; arm.animation_data.action = a
            if hasattr(arm.animation_data, 'action_slot') and a.slots: arm.animation_data.action_slot = a.slots[0]
            f = a.frame_range[0] + (a.frame_range[1] - a.frame_range[0]) * frame; bpy.context.scene.frame_set(int(f))
        for a in bpy.data.actions: a['used'] = 1
    # keep the pose for good, so that every pet can hold its own
    dg = bpy.context.evaluated_depsgraph_get(); parts = []
    for o in [o for o in new if o.type == 'MESH' and not o.name.startswith('Icosphere')]:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); q = bpy.data.objects.new('pet', me); q.matrix_world = o.matrix_world.copy(); parts.append(q)
    for o in new: bpy.data.objects.remove(o)
    pts = [q.matrix_world @ v.co for q in parts for v in q.data.vertices]; lo = Vector([min(p[k] for p in pts) for k in range(3)]); hi = Vector([max(p[k] for p in pts) for k in range(3)])
    s = height / (hi.z - lo.z); m = Matrix.Translation(Vector(at)) @ Matrix.Rotation(math.radians(yaw), 4, 'Z') @ Matrix.Scale(s, 4) @ Matrix.Translation(Vector((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z)))
    for q in parts:
        q.matrix_world = m @ q.matrix_world; bpy.context.collection.objects.link(q)
        for mt in q.data.materials:
            b = mt and mt.use_nodes and next((n for n in mt.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
            if b: b.inputs['Roughness'].default_value = .72; b.inputs['Sheen Weight'].default_value = .25; b.inputs['Metallic'].default_value = 0 if not b.inputs['Metallic'].is_linked else 0
    return [(hi - lo) * s]

def backdrop(floor, wall):
    """A paper sweep: floor rising into a wall in the module's own colour."""
    bm = bmesh.new(); prof = [(-14, 0), (3.2, 0)] + [(3.2 + 3 * math.sin(a), 3 - 3 * math.cos(a)) for a in [math.pi / 2 * i / 16 for i in range(1, 17)]] + [(6.2, 16)]
    layer = bm.loops.layers.float_color.new('c'); rows = [[bm.verts.new((x, y, z)) for x in (-30, 30)] for y, z in prof]; f0, w0 = lib.col(floor), lib.col(wall)
    for a, b in zip(rows, rows[1:]):
        f = bm.faces.new([a[0], a[1], b[1], b[0]]); f.smooth = True
        for l in f.loops: t = max(0, min(1, l.vert.co.z / 3)); l[layer] = (*[f0[k] * (1 - t) + w0[k] * t for k in range(3)], 1)
    me = bpy.data.meshes.new('sweep'); bm.to_mesh(me); bm.free(); m = bpy.data.materials.new('sweep'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; c = nt.nodes.new('ShaderNodeVertexColor'); c.layer_name = 'c'; nt.links.new(c.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .95; b.inputs['Specular IOR Level'].default_value = .1; me.materials.append(m)
    bpy.context.collection.objects.link(bpy.data.objects.new('sweep', me))

def area(at, look, size, power, colour):
    l = bpy.data.lights.new('l', 'AREA'); l.shape = 'DISK'; l.size = size; l.energy = power; l.color = hexc(colour); o = bpy.data.objects.new('l', l); o.location = at; o.rotation_euler = (Vector(look) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); MATS.clear(); FONTS.clear()

def shoot(path, w, h, eye=(.2, -12, 5.0), look=(.2, 0, .95), lens=72, samples=96, world='#dfe9ff', alpha=False, strength=.55, shift=(0, 0)):
    sc = bpy.context.scene; cam = bpy.data.cameras.new('c'); cam.lens = lens; cam.shift_x, cam.shift_y = shift; o = bpy.data.objects.new('c', cam); o.location = eye; o.rotation_euler = (Vector(look) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o); sc.camera = o
    area((-6, -5.5, 8), (0, 0, .6), 3.6, 900, '#fff0d8'); area((7, -6, 4), (0, 0, 1), 6, 170, '#cfdcff'); area((3.5, 3.5, 11), (0, 0, 1), 3, 900, '#ffe6c4')
    wd = bpy.data.worlds.new('w'); wd.use_nodes = True; bg = wd.node_tree.nodes['Background']; bg.inputs[0].default_value = (*hexc(world), 1); bg.inputs[1].default_value = strength; sc.world = wd
    sc.render.engine = 'CYCLES'; pref = bpy.context.preferences.addons['cycles'].preferences; pref.compute_device_type = 'OPTIX'; pref.get_devices()
    for d in pref.devices: d.use = d.type == 'OPTIX'
    sc.cycles.device = 'GPU'; sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 8; sc.cycles.transparent_max_bounces = 12
    sc.render.film_transparent = alpha; sc.render.resolution_x = w; sc.render.resolution_y = h; sc.render.resolution_percentage = 100
    sc.view_settings.view_transform = 'Khronos PBR Neutral'; sc.view_settings.look = 'None'; sc.view_settings.exposure = 0
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA' if alpha else 'RGB'; sc.render.filepath = path; bpy.ops.render.render(write_still=True)
