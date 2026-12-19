"""Unwrap a thinned model in broad patches.

Unwrapped plate by plate, a robot falls into thousands of crumbs, whose colours run into one another in every smaller
copy of the picture. So patches are grown over the smoothed-out shape; any that cannot lie flat without much
stretching is cut again, finer, until it can.
"""
import heapq
import math

import bmesh
import bpy
import numpy as np
from mathutils import Vector


def grow(bm, faces, own, start, limit, rounds, crumbs):
    """Give each of `faces` a patch number from `start` on; returns the next free one."""
    inside = set(faces)
    area = {i: bm.faces[i].calc_area() for i in faces}
    near = {i: [m.face.index for loop in bm.faces[i].loops for m in (loop.link_loop_radial_next,) if m != loop and m.face.index in inside] for i in faces}
    way = {i: bm.faces[i].normal.copy() for i in faces}
    for _ in range(rounds):
        way = {i: (way[i] * area[i] + sum((way[k] * area[k] for k in near[i]), Vector())).normalized() for i in faces}
    mine, count = {}, 0
    for seed in sorted(faces, key=lambda i: -area[i]):
        if seed in mine:
            continue
        axis, heap = way[seed], [(0.0, seed)]
        while heap:
            _, i = heapq.heappop(heap)
            if i in mine or i != seed and (way[i].dot(axis) < math.cos(limit) or bm.faces[i].normal.dot(axis) < .12):
                continue
            mine[i] = count
            for k in near[i]:
                if k not in mine:
                    heapq.heappush(heap, (1 - way[k].dot(axis), k))
        count += 1
    # Crumbs join whichever neighbour they share most of their rim with.
    size = np.bincount(list(mine.values()), minlength=count)
    for least in crumbs:
        for i in sorted(faces, key=lambda i: size[mine[i]]):
            if size[mine[i]] > least:
                break
            votes = {}
            for k in near[i]:
                if mine[k] != mine[i] and size[mine[k]] > size[mine[i]]:
                    votes[mine[k]] = votes.get(mine[k], 0) + 1
            if votes:
                size[mine[i]] -= 1
                mine[i] = max(votes, key=votes.get)
                size[mine[i]] += 1
    for i, k in mine.items():
        own[i] = start + k
    return start + count


def lay_flat(obj, own):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    for e in bm.edges:
        e.seam = len(e.link_faces) != 2 or own[e.link_faces[0].index] != own[e.link_faces[1].index]
    bm.to_mesh(obj.data)
    bm.free()
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.unwrap(method="MINIMUM_STRETCH", margin=.002, iterations=40)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(margin=.002, rotate=True)
    bpy.ops.object.mode_set(mode="OBJECT")


def sharpness(obj):
    """How much picture each face got for its size, against the middling face."""
    me = obj.data
    uv = np.empty(len(me.loops) * 2, np.float32)
    me.uv_layers.active.data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 3, 2)
    area = np.empty(len(me.polygons), np.float32)
    me.polygons.foreach_get("area", area)
    a, b = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
    share = np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]) / 2
    ratio = share / np.maximum(area, 1e-12)
    order = np.argsort(ratio)
    middle = ratio[order][np.searchsorted(np.cumsum(area[order]), area.sum() / 2)]
    return ratio / middle, area, share


def unwrap(obj):
    """`obj` is the active object, in triangles."""
    n = len(obj.data.polygons)
    own = np.zeros(n, np.int64)
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.faces.ensure_lookup_table()
    free = grow(bm, list(range(n)), own, 0, math.radians(66), 10, (2, 4, 8))
    lay_flat(obj, own)
    for limit, rounds, crumbs in ((44, 5, (2, 4)), (32, 3, (2,)), (24, 1, (1,))):
        ratio, area, share = sharpness(obj)
        bad = (ratio < .42) | (ratio > 2.8)
        weight = np.maximum(area / area.sum(), share / share.sum())
        whole, spoiled = np.bincount(own, weights=weight, minlength=free), np.bincount(own, weights=weight * bad, minlength=free)
        again = [k for k in np.nonzero(spoiled > .00006)[0] if spoiled[k] > .12 * whole[k]]
        if not again:
            break
        for k in again:
            free = grow(bm, [int(i) for i in np.nonzero(own == k)[0]], own, free, math.radians(limit), rounds, crumbs)
        lay_flat(obj, own)
    bm.free()
    ratio, area, share = sharpness(obj)
    area = area / area.sum()
    print(f"CHARTS {len(set(own.tolist()))}, {share.sum():.2f} of the picture used, {area[ratio < .25].sum():.3f} of the surface blurred, {share[ratio > 4].sum() / share.sum():.3f} of the picture wasted")
