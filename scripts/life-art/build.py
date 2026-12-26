"""blender -b --python scripts/life-art/build.py -- <out dir> [name filter]"""
import sys, os, json, time, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
bpy.ops.wm.read_factory_settings(use_empty=True)
import lib, random
import furniture_a, furniture_b
mods = [furniture_a]
for extra in ('furniture_c', 'props'):
    try: mods.append(__import__(extra))
    except ModuleNotFoundError as e:
        if e.name != extra: raise
args = sys.argv[sys.argv.index('--') + 1:]; out = args[0]; want = args[1].split(',') if len(args) > 1 and args[1] != 'all' else None
shard, shards = (int(v) for v in args[2].split('/')) if len(args) > 2 else (0, 1)
os.makedirs(out, exist_ok=True)
specfile = os.path.join(out, 'spec-%d.part' % shard); spec = {}
total = 0; bad = []
picked = [q for q in furniture_a.PIECES.items() if not want or any(w in q[0] if not w.startswith('=') else w[1:] == q[0] for w in want)]
for id, (fn, meta) in picked[shard::shards]:
    random.seed(id); t = time.time(); p = lib.Piece(id)
    try:
        fn(p); wall = meta['layer'] == 'wall'
        info = p.finish(os.path.join(out, id + '.glb'), ground=not wall and not meta.get('float'), ao=not meta.get('noao'))
    except Exception:
        traceback.print_exc(); bad.append(id); continue
    m = {k: v for k, v in meta.items() if v is not None}; m['lo'] = info['lo']; m['hi'] = info['hi']; spec[id] = m
    total += info['tris']; size = os.path.getsize(os.path.join(out, id + '.glb'))
    print('PIECE %-26s %6d tris %5d KB %.1fs  %s' % (id, info['tris'], size // 1024, time.time() - t, ' '.join(info['mats'])), flush=True)
json.dump(spec, open(specfile, 'w'), indent=1, sort_keys=True)
print('TOTAL', total, 'tris; failed:', bad)
