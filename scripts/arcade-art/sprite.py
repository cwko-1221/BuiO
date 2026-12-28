"""Sprite camera for the arcade games: a flat (orthographic) view, one light set, see-through background.

Uses the platform's modelling kit, so the games share materials with the rest of BuiO. Run through render.mjs."""
import sys, os, math, random, json
HOME = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HOME, "../platform-art"))
from stage import *
import stage
from mathutils import noise
SPRITES = []      # (name, width px, height px, units wide, draw function, options)

def sprite(name, w, h, wide, **options):
    def deco(fn): SPRITES.append((name, w, h, wide, fn, options)); return fn
    return deco

def bend(p, fn):
    """Moves every point of a piece: fn(Vector) -> Vector. Used for swimming."""
    for bm, *_ in p.bms:
        for v in bm.verts: v.co = Vector(fn(v.co))

def rough(p, r, at=(0, 0, 0), c='stone', sub=5, amp=.16, freq=1.4, seed=0, top=None, ridge=.5, flat_top=None, speckle=.16, dark=.5, mat='stone'):
    """A rock: big lumps, then ridges, then grain. top paints whatever grows on the upper side."""
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1); o = Vector((seed * 3.17, seed * 1.31, seed * 7.7)); R = Vector(r)
    for v in bm.verts:
        d = v.co.normalized(); q = Vector((d.x * R.x, d.y * R.y, d.z * R.z))
        big = noise.noise(q * freq + o); mid = 1 - abs(noise.noise(q * freq * 2.4 + o * 2)) * 2; fine = noise.noise(q * freq * 7 + o)
        k = 1 + big * amp * 1.7 + (mid - .5) * amp * ridge + fine * amp * .22; q = q * k
        if flat_top is not None and q.z > flat_top: q.z = flat_top + (q.z - flat_top) * .22
        v.co = q
    bm.normal_update(); base = lib.col(c); bm = p.add(bm, mat, c, at, sharp=180); layer = bm.loops.layers.float_color['c']; bm.normal_update()
    grow = [lib.col(x) for x in top] if top else None
    for f in bm.faces:
        for l in f.loops:
            n, q = l.vert.normal, l.vert.co; s = 1 + noise.noise(q * 5 + o) * speckle * 2 + noise.noise(q * 17 + o) * speckle; cav = 1 - abs(noise.noise(q * freq * 2.4 + o * 2)) * 2
            shade = (1 - dark) + dark * max(0, min(1, .5 + cav * .55 + n.z * .3)); colour = [x * s * shade for x in base]
            if grow:
                t = max(0, min(1, (n.z - .42 + noise.noise(q * 2.6 + o) * .5) * 4)); g = grow[int((noise.noise(q * 3.4 + o * 3) * .5 + .5) * len(grow)) % len(grow)]; t *= .92; m = 1 + noise.noise(q * 14 + o) * .3
                colour = [a * (1 - t) + b * m * t for a, b in zip(colour, g)]
            l[layer] = (*[max(0, min(1, x)) for x in colour], 1)
    return bm

def shoot_sprite(path, w, h, wide, tilt=9, samples=64, look=(0, 0, 0), key=1.0, fill=1.0, world='#cfe6ff', strength=.62, yaw=0, sun=0):
    sc = bpy.context.scene; cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = wide if w >= h else wide * h / w; a, y = math.radians(tilt), math.radians(yaw)
    d = Vector((math.sin(y) * math.cos(a), -math.cos(y) * math.cos(a), math.sin(a))) * max(30, wide * .8); o = bpy.data.objects.new('c', cam); o.location = Vector(look) + d; o.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o); sc.camera = o; cam.clip_end = 400
    s = wide / 3                                                     # lights grow with the subject, so big and small things match
    if sun:                                                          # a whole arena is lit by one sun, so that every shadow falls the same way
        l = bpy.data.lights.new('sun', 'SUN'); l.energy = sun; l.angle = .12; l.color = hexc('#fff2da'); q = bpy.data.objects.new('sun', l); q.rotation_euler = Vector((3.2, 4.0, -6.4)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(q)
    else: area((-3.2 * s, -4.6 * s, 6.2 * s), look, 2.4 * s, 560 * s * s * key, '#fff4dc'); area((4.6 * s, -4.2 * s, .6 * s), look, 4 * s, 120 * s * s * fill, '#a9d4ff'); area((2.2 * s, 4.2 * s, 5 * s), look, 2.6 * s, 520 * s * s, '#bfe9ff')
    wd = bpy.data.worlds.new('w'); wd.use_nodes = True; bg = wd.node_tree.nodes['Background']; bg.inputs[0].default_value = (*hexc(world), 1); bg.inputs[1].default_value = strength; sc.world = wd
    sc.render.engine = 'CYCLES'; pref = bpy.context.preferences.addons['cycles'].preferences; pref.compute_device_type = 'OPTIX'; pref.get_devices()
    for q in pref.devices: q.use = q.type == 'OPTIX'
    c = sc.cycles; c.device = 'GPU'; c.samples = samples; c.use_denoising = True; c.max_bounces = 6; c.transparent_max_bounces = 10; sc.render.film_transparent = True; c.film_transparent_glass = True; c.film_transparent_roughness = .2
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = w, h, 100; sc.view_settings.view_transform = 'Khronos PBR Neutral'; sc.view_settings.look = 'None'
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.filepath = path; bpy.ops.render.render(write_still=True)

def main():
    args = sys.argv[sys.argv.index('--') + 1:]; module, out, only, samples = args[0], args[1], args[2], int(args[3]); sys.path.insert(0, HOME); __import__(module)
    import re
    for name, w, h, wide, fn, options in sys.modules['sprite'].SPRITES:
        if only != 'all' and not re.search(only, name): continue
        try:
            reset(); random.seed(name); o = dict(options); fn(); shoot_sprite(os.path.join(out, name + '.png'), w, h, wide, samples=o.pop('samples', samples), **o); print('SHOT', name)
        except Exception as error:
            import traceback; traceback.print_exc(); print('FAILED', name, error)
if __name__ == '__main__':
    sys.modules['sprite'] = sys.modules['__main__']; main()
