"""Register independently illustrated districts to the shared map coordinates.

uv run --python 3.12 --with numpy --with opencv-python-headless scripts/build-moonbay-districts.py
"""
import json
from pathlib import Path
import subprocess

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / "pet-app/art-source/moonbay"
DEST = ROOT / "pet-app/src/coast/assets"
REGIONS = json.loads((ART / "regions.json").read_text(encoding="utf-8"))
DENSITY = 2.5
WIDTH, HEIGHT = 1672, 941
guide = cv2.imread(str(ART / "environment-concept.png"))
cv2.setNumThreads(4)


def features(image):
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    return cv2.createCLAHE(2, (6, 6)).apply(gray)


def register(raw, ref, out_w, out_h):
    h, w = ref.shape[:2]
    moving = cv2.resize(raw, (w, h), interpolation=cv2.INTER_AREA)
    g, a = features(ref), features(moving)
    sift = cv2.SIFT_create(3500)
    k1, d1 = sift.detectAndCompute(g, None)
    k2, d2 = sift.detectAndCompute(a, None)
    pairs = cv2.BFMatcher().knnMatch(d1, d2, k=2)
    good = [m for m, n in pairs if m.distance < .76 * n.distance]
    p = np.float32([k1[m.queryIdx].pt for m in good])
    q = np.float32([k2[m.trainIdx].pt for m in good])
    trans = np.eye(2, 3, dtype=np.float32)
    if len(p) >= 12:
        guess, inliers = cv2.estimateAffine2D(p, q, ransacReprojThreshold=4)
        if guess is not None and inliers.sum() >= 10 and .78 < np.linalg.det(guess[:, :2]) < 1.3:
            trans = guess.astype(np.float32)
    aligned = cv2.warpAffine(a, trans, (w, h), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP,
                             borderMode=cv2.BORDER_REPLICATE)
    # The original only determines coordinates and broad palette. Every output
    # texel is sampled from the newly rendered regional illustration.
    solver = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
    flow = solver.calc(g, aligned, None)
    flow = cv2.GaussianBlur(np.clip(flow, -50, 50), (0, 0), 2.8)
    yy, xx = np.mgrid[:out_h, :out_w].astype(np.float32)
    xx = (xx + .5) * w / out_w - .5
    yy = (yy + .5) * h / out_h - .5
    shift = cv2.resize(flow, (out_w, out_h))
    u, v = xx + shift[:, :, 0], yy + shift[:, :, 1]
    tx = (trans[0, 0] * u + trans[0, 1] * v + trans[0, 2] + .5) * raw.shape[1] / w - .5
    ty = (trans[1, 0] * u + trans[1, 1] * v + trans[1, 2] + .5) * raw.shape[0] / h - .5
    sampled = cv2.remap(raw, tx, ty, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT_101)
    small = cv2.resize(sampled, (w, h), interpolation=cv2.INTER_AREA)
    tint = cv2.GaussianBlur(ref.astype(np.float32) - small.astype(np.float32), (0, 0), 11)
    sampled = np.clip(sampled.astype(np.float32) + cv2.resize(np.clip(tint, -25, 25), (out_w, out_h)) * .75, 0, 255)
    return sampled.astype(np.uint8), small, len(good)


def save_webp(filename, image):
    assert cv2.imwrite(str(filename), image, [cv2.IMWRITE_WEBP_QUALITY, 94])


def build():
    DEST.mkdir(parents=True, exist_ok=True)
    native_w, native_h = round(WIDTH * DENSITY), round(HEIGHT * DENSITY)
    surfaces, small_surfaces, corners, masks, rectangles = [], [], [], [], []
    for region in REGIONS:
        x, y, w, h = region["bounds"]
        raw = cv2.imread(str(ART / "districts" / (region["id"] + ".png")))
        if raw is None or raw.shape[1] < w * 2:
            raise ValueError("Missing native resolution district: " + region["id"])
        p, t, r, b = [round(n * DENSITY) for n in (x, y, x+w, y+h)]
        tile, small, matches = register(raw, guide[y:y+h, x:x+w], r-p, b-t)
        surfaces.append(tile)
        small_surfaces.append(small.astype(np.float32))
        corners.append((x, y))
        rectangles.append((p, t, r, b))
        masks.append(np.full((h, w), 255, np.uint8))
        print(region["id"], raw.shape[:2], matches, "matched features", flush=True)
    # The seams follow compatible features inside the overlap of adjacent drawings.
    # Only a narrow transition band blends; brick joints and leaves stay crisp.
    masks = cv2.detail_GraphCutSeamFinder("COST_COLOR_GRAD").find(small_surfaces, corners, masks)
    total = np.zeros((native_h, native_w, 3), np.float32)
    weights = np.zeros((native_h, native_w), np.float32)
    for tile, mask, (x, y, r, b) in zip(surfaces, masks, rectangles):
        mask = mask.get() if isinstance(mask, cv2.UMat) else mask
        alpha = cv2.GaussianBlur(mask.astype(np.float32)/255, (0, 0), 2)
        alpha = cv2.resize(alpha, (r-x, b-y))
        total[y:b,x:r] += tile * alpha[:, :, None]
        weights[y:b,x:r] += alpha
    if weights.min() < .01:
        raise ValueError("District illustrations leave a hole in the terrain")
    ground = (total / weights[:, :, None]).round().clip(0,255).astype(np.uint8)
    manifest = {"density": DENSITY, "terrain": [], "landmarks": []}
    # Identical gutter texels on adjacent materials preserve filtering across edges.
    ids = iter([r["id"] for r in REGIONS])
    for top, bottom in [(0,307),(307,530),(530,HEIGHT)]:
        for left, right in [(0,580),(580,1090),(1090,WIDTH)]:
            name = next(ids)
            l,t,r,b = [round(n*DENSITY) for n in (left,top,right,bottom)]
            l,t,r,b = max(0,l-4),max(0,t-4),min(native_w,r+4),min(native_h,b+4)
            save_webp(DEST / ("terrain-" + name + ".webp"), ground[t:b,l:r])
            manifest["terrain"].append({"id":name, "bounds":[left,top,right,bottom], "uvRect":[l,t,r-l,b-t]})
    shapes = json.loads(subprocess.check_output(
        ["node", "--disable-warning=ExperimentalWarning", "--input-type=module", "-e",
         "import {occluders} from './pet-app/src/coast/silhouettes.ts'; console.log(JSON.stringify(occluders))"],
        cwd=ROOT, text=True))
    extracted = ART / "landmarks"
    extracted.mkdir(exist_ok=True)
    sprites = []
    for shape in shapes:
        poly = np.round(np.array(shape["outline"]) * DENSITY).astype(np.int32)
        x,y,w,h = cv2.boundingRect(poly)
        alpha = np.zeros((h,w),np.uint8)
        cv2.fillPoly(alpha,[poly-(x,y)],255,lineType=cv2.LINE_AA)
        sprite = cv2.cvtColor(ground[y:y+h,x:x+w],cv2.COLOR_BGR2BGRA)
        sprite[:,:,3] = alpha
        assert cv2.imwrite(str(extracted/(shape["name"]+".png")),sprite)
        sprites.append((shape["name"],sprite,x,y))
    atlas_w, cursor_x, cursor_y, row_h = 2048, 2, 2, 0
    positions = []
    for name, sprite, x, y in sorted(sprites,key=lambda a:-a[1].shape[0]):
        h,w = sprite.shape[:2]
        if cursor_x+w+2 > atlas_w:
            cursor_x,cursor_y,row_h = 2,cursor_y+row_h+4,0
        positions.append((sprite,cursor_x,cursor_y))
        manifest["landmarks"].append({"id":name,"source":[x,y],"atlas":[cursor_x,cursor_y]})
        cursor_x += w+4
        row_h = max(row_h,h)
    atlas_h = cursor_y + row_h + 2
    atlas = np.zeros((atlas_h,atlas_w,4),np.uint8)
    for sprite,x,y in positions:
        h,w = sprite.shape[:2]
        atlas[y:y+h,x:x+w] = sprite
    save_webp(DEST/"landmarks.webp",atlas)
    manifest["atlasSize"] = [atlas_w,atlas_h]
    (DEST/"districts.json").write_text(json.dumps(manifest,indent=2)+"\n",encoding="utf-8")


if __name__ == "__main__":
    build()
