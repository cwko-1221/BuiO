"""blender -b --factory-startup --python mobile-app/artwork/icon.py -- <out.png> [size] [samples] [whole]
The app's mark: the star cat of the login picture reading an open book. Drawn on nothing, so icon.mjs can put any colour behind it.
With "whole" the book is shown to its lower edge, for the start screen and the page without a connection."""
import os, sys, math
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../scripts/platform-art'))
import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)
from stage import *
a = sys.argv[sys.argv.index('--') + 1:]; out = a[0]; size = int(a[1]) if len(a) > 1 else 1024; samples = int(a[2]) if len(a) > 2 else 160
reset(); pet('star-cat', (0, .25, 0), 0, 2.5)

def side(s):
    """One half of the book: the cover and the curved block of pages."""
    def f(p):
        n = 14; w = 1.32; h = 1.02
        def curve(t): return .2 * math.sin(math.pi * min(1, t * 1.04)) * (1 - .35 * t) + .02
        for thick, mat, c, extra in ((.07, 'cloth', 'coral', .07), (.13, 'paint', 'cream', 0)):
            top = [(s * i / n * (w + extra), curve(i / n) * (.55 if extra else 1) + (0 if extra else .07)) for i in range(n + 1)]
            ring = top + [(x, z - thick) for x, z in reversed(top)]
            p.prism(ring if s < 0 else list(reversed(ring)), h + extra * 2, (0, 0, 0), c=c, mat=mat, r=.012, rot=(90, 0, 0), jitter=0)
        p.transform(Matrix.Rotation(math.radians(-s * 13), 4, 'Y'))
    return f
for s in (-1, 1):
    q = lib.Piece('x'); side(s)(q); q.transform(Matrix.Rotation(math.radians(50), 4, 'X')); put(q, (0, -.95, .62), 0, .80)
whole = 'whole' in a
shoot(out, size, size, eye=(0, -12, 2.6), look=(0, 0, 1.12 if whole else 1.42), lens=122 if whole else 146, samples=samples, world='#eaf6f4', alpha=True, strength=.75)
