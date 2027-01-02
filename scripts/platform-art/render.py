"""blender -b --python scripts/platform-art/render.py -- <out dir> <name[@hero|@tall|@wide],...> [samples]"""
import os, sys, time, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)
import stage, scenes, random
SHAPES = dict(card=(960, 600, (0, 0), 1), hero=(1600, 700, (-.13, .0), .94), wide=(1920, 620, (-.2, .004), .425), tall=(1200, 1140, (0, .165), .785), login=(1600, 1140, (0, .124), .589))  # width, height, where the group stands, closeness
a = sys.argv[sys.argv.index('--') + 1:]; out, names, n = a[0], a[1], int(a[2]) if len(a) > 2 else 128
for full in names.split(','):
    t = time.time(); name, _, shape = full.partition('@'); shape = shape or 'card'; w, h, shift, close = SHAPES[shape]
    try:
        stage.reset(); random.seed(name); fn, floor, wall, cam = scenes.SCENES[name]; cam = dict(cam)
        lens = cam.get('lens', 72)
        if shape != 'card': cam['lens'] = lens * 1.6 / (w / h) * close if shape == 'hero' else lens * close; cam['shift'] = shift
        stage.backdrop(floor, wall); fn(None)
        if shape == 'wide': stage.area((-11, -7, 9), (-9.5, 4, 2), 9, 1500, '#fff3df')  # the plain side, where the words go
        if shape in ('tall', 'login'): stage.area((7, 1.2, 14), (5.5, 6.2, 7), 5, 650, '#fff3df'); stage.area((-8, 1.2, 14), (-6, 6.2, 7), 5, 380, '#fff3df')  # no dark corners in the sky
        stage.shoot(os.path.join(out, name + ('' if shape == 'card' else '-' + shape) + '.png'), w, h, samples=n, **cam); print('SHOT', full, round(time.time() - t, 1), flush=True)
    except Exception: traceback.print_exc(); print('FAILED', full, flush=True)
