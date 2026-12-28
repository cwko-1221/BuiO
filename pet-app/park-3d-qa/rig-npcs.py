"""Add stationary and walking animations to the six authored park NPC meshes."""

import sys
from argparse import ArgumentParser
from math import cos, pi, radians, sin, sqrt
from pathlib import Path

import bpy
from mathutils import Euler, Matrix, Vector


# Coordinates are in the source model's Blender axes, with -Y towards the face.
# Limb landmarks are defined on the +X side and reflected for the other side.
PROFILES = {
    'bear': dict(neck=.47, center_y=-.015, leg=(.090, -.018, .190, -.045), shoulder=(.157, -.044, .455), hand=(.200, -.110, .307), stride=.160),
    'deer': dict(neck=.475, center_y=-.017, leg=(.077, -.020, .224, -.053), shoulder=(.118, -.021, .457), hand=(.163, -.086, .287), stride=.185),
    'eco': dict(neck=.535, center_y=-.032, leg=(.097, -.037, .212, -.075), shoulder=(.163, -.036, .490), hand=(.239, -.091, .270), stride=.150),
    'merchant': dict(neck=.637, center_y=-.166, leg=(.109, -.215, .174, -.270), shoulder=(.145, -.172, .602), hand=(.154, -.293, .497), stride=.145, tail=((-0.108, .205), (.362, .053))),
    'post': dict(neck=.501, center_y=-.065, leg=(.098, -.062, .187, -.080), shoulder=(.153, -.072, .447), hand=(.192, -.125, .262), stride=.156),
    'squirrel': dict(neck=.501, center_y=-.155, leg=(.104, -.152, .210, -.211), shoulder=(.147, -.169, .468), hand=(.210, -.213, .272), stride=.176, tail=((-0.034, .153), (.258, .528))),
}
FPS = 24
WALK_FRAMES = 25
STANCE = .64


def smooth(low, high, value):
    t = min(1, max(0, (value - low) / (high - low)))
    return t * t * (3 - 2 * t)


def add_bone(armature, name, head, tail, parent=None):
    bone = armature.edit_bones.new(name)
    bone.head, bone.tail = head, tail
    if parent:
        bone.parent = armature.edit_bones[parent]


def make_rig(name, profile):
    armature = bpy.data.armatures.new(name.title() + ' Skeleton')
    rig = bpy.data.objects.new(name.title() + ' Rig', armature)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    y = profile['center_y']
    add_bone(armature, 'Pelvis', (0, y, .21), (0, y, .34))
    add_bone(armature, 'Chest', (0, y, .34), (0, y, profile['neck']), 'Pelvis')
    add_bone(armature, 'Head', (0, y, profile['neck']), (0, y, .87), 'Chest')
    x, hip_y, hip_z, ankle_y = profile['leg']
    for side, sign in (('L', 1), ('R', -1)):
        hip = Vector((sign*x, hip_y, hip_z))
        ankle = Vector((sign*x, ankle_y, .044))
        knee = hip.lerp(ankle, .53) + Vector((0, -.045, 0))
        add_bone(armature, 'Thigh.'+side, hip, knee, 'Pelvis')
        add_bone(armature, 'Shin.'+side, knee, ankle, 'Thigh.'+side)
        add_bone(armature, 'Foot.'+side, ankle, ankle + Vector((0,-.080,-.018)), 'Shin.'+side)
        shoulder = Vector(profile['shoulder'])
        hand = Vector(profile['hand'])
        shoulder.x *= sign
        hand.x *= sign
        elbow = shoulder.lerp(hand, .55) + Vector((sign*.016,.015,0))
        add_bone(armature, 'Arm.'+side, shoulder, elbow, 'Chest')
        add_bone(armature, 'Forearm.'+side, elbow, hand, 'Arm.'+side)
    if 'tail' in profile:
        (y1,z1),(y2,z2) = profile['tail']
        add_bone(armature, 'Tail', (0,y1,z1), (0,y2,z2), 'Pelvis')
    bpy.ops.object.mode_set(mode='OBJECT')
    return rig


def skin_weights(name, profile, point):
    x,y,z = point
    ax = abs(x)
    side = 'L' if x > 0 else 'R'
    weights = {}
    tail = 0
    if name == 'merchant':
        tail = smooth(-.115,.035,y) * (1 - smooth(.245,.39,z))
    if name == 'squirrel':
        tail = smooth(-.032,.105,y) * (1 - smooth(.69,.76,z))
    if 'tail' in profile:
        weights['Tail'] = tail

    neck = profile['neck']
    head = smooth(neck-.041, neck+.075, z)
    if name == 'eco':
        head *= 1 - .68 * smooth(.02, .22, y) * (1 - smooth(.78,.94,z))
    if name == 'post':
        head = max(head, smooth(.216,.272,ax) * smooth(.298,.361,z))
    weights['Head'] = (1-tail)*head

    _, _, hip, ankle_y = profile['leg']
    knee = .47*hip + .53*.044
    leg = (1-smooth(hip*.69, hip+.029, z)) * smooth(.009,.044,ax)
    leg *= 1 - smooth(ankle_y+.095, ankle_y+.165, y)
    remaining = (1-tail)*(1-head)
    foot = 1 - smooth(.050,.094,z)
    upper = smooth(knee-.037, knee+.042, z)
    weights['Foot.'+side] = remaining*leg*foot
    weights['Shin.'+side] = remaining*leg*(1-foot)*(1-upper)
    weights['Thigh.'+side] = remaining*leg*(1-foot)*upper
    remaining *= 1-leg

    sx,_,sz = profile['shoulder']
    hx,_,hz = profile['hand']
    outer = hx + (sx-hx)*smooth(hz,sz,z)
    arm = smooth(outer-.053, outer+.016, ax)
    arm *= smooth(hz-.055,hz-.016,z) * (1-smooth(sz-.027,sz+.075,z))
    forearm = 1 - smooth((hz+sz)/2-.042,(hz+sz)/2+.031,z)
    weights['Arm.'+side] = remaining*arm*(1-forearm)
    weights['Forearm.'+side] = remaining*arm*forearm
    remaining *= 1-arm
    chest = smooth(.244,.425,z)
    weights['Chest'] = remaining*chest
    weights['Pelvis'] = remaining*(1-chest)
    strongest = sorted(weights.items(), key=lambda entry: entry[1], reverse=True)[:4]
    amount = sum(weight for _,weight in strongest)
    return {bone:weight/amount for bone,weight in strongest if weight > 1e-6}


def bind_mesh(mesh, rig, name, profile):
    world = mesh.matrix_world.copy()
    mesh.parent = rig
    mesh.matrix_world = Matrix.Identity(4)
    groups = {bone.name:mesh.vertex_groups.new(name=bone.name) for bone in rig.data.bones}
    for vertex in mesh.data.vertices:
        vertex.co = world @ vertex.co
        for bone,weight in skin_weights(name, profile, vertex.co).items():
            groups[bone].add([vertex.index], weight, 'REPLACE')
    modifier = mesh.modifiers.new('Park NPC skeleton', 'ARMATURE')
    modifier.object = rig


def rotate(bone, degrees, offset=(0,0,0)):
    basis = bone.bone.matrix_local.to_quaternion()
    bone.rotation_quaternion = basis.inverted() @ Euler(tuple(radians(value) for value in degrees)).to_quaternion() @ basis
    bone.location = basis.inverted() @ Vector(offset)


def fit_bone(bone, head, tip):
    rest = bone.bone.matrix_local
    direction = bone.bone.tail_local - bone.bone.head_local
    rotation = direction.rotation_difference(tip - head) @ rest.to_quaternion()
    return Matrix.Translation(head) @ rotation.to_matrix().to_4x4()


def position_bone(bone, desired, parent):
    bone.matrix_basis = bone.bone.convert_local_to_pose(
        desired, bone.bone.matrix_local, parent_matrix=parent,
        parent_matrix_local=bone.parent.bone.matrix_local, invert=True,
    )


def foot_target(phase, stride):
    if phase < STANCE:
        return stride * (phase/STANCE-.5), 0
    t = (phase-STANCE)/(1-STANCE)
    stroke = .5 - smooth(0,1,t) + (1-STANCE)/STANCE*t*(1-t)*(1-2*t)
    return stride*stroke, .055*sin(pi*t)**2


def pose_leg(bones, side, travel, lift):
    thigh, shin, foot = (bones[part+'.'+side] for part in ('Thigh','Shin','Foot'))
    pelvis = bones['Pelvis']
    hip = pelvis.matrix @ (pelvis.bone.matrix_local.inverted() @ thigh.bone.head_local)
    ankle = foot.bone.head_local + Vector((0,travel,lift))
    axis = (ankle-hip).normalized()
    a,b = thigh.bone.length,shin.bone.length
    reach = min((ankle-hip).length,a+b-.0001)
    along = (reach*reach + a*a - b*b)/(2*reach)
    forward = Vector((0,-1,0))
    pole = (forward-axis*axis.dot(forward)).normalized()
    knee = hip + axis*along + pole*sqrt(max(0,a*a-along*along))
    thigh_pose = fit_bone(thigh,hip,knee)
    shin_pose = fit_bone(shin,knee,ankle)
    position_bone(thigh,thigh_pose,pelvis.matrix)
    position_bone(shin,shin_pose,thigh_pose)
    position_bone(foot,Matrix.Translation(ankle-foot.bone.head_local) @ foot.bone.matrix_local,shin_pose)


def set_pose(rig, name, profile, clip, phase):
    bones = rig.pose.bones
    wave = sin(2*pi*phase)
    walking = clip == 'Walk'
    if walking:
        rise = -.014 + .010*wave**2
        rotate(bones['Pelvis'], (0,1.7*wave,0), (.008*wave,0,rise))
        rotate(bones['Chest'], (2,-1.0*wave,2.6*wave))
        rotate(bones['Head'], (-1.7,.75*wave,-1.6*wave))
    else:
        breath = .003 * (1-cos(2*pi*phase))
        rotate(bones['Chest'], (0,.65*wave,0), (0,0,breath))
        rotate(bones['Head'], (1.2*wave,0,.9*wave))
    if 'Tail' in bones:
        rotate(bones['Tail'], (.9*wave,0,(3.6 if walking else 1.7)*wave))
    bpy.context.view_layer.update()

    for side, shift in (('L',0), ('R',.5)):
        cycle = (phase + shift) % 1
        travel,lift = foot_target(cycle,profile['stride']) if walking else (0,0)
        pose_leg(bones,side,travel,lift)
        if walking:
            swing = (3.2 if name == 'merchant' else 8.2)*sin(2*pi*cycle)
            rotate(bones['Arm.'+side], (-swing,0,0))
            rotate(bones['Forearm.'+side], (-abs(swing)*.24,0,0))


def make_clip(scene, rig, name, profile, clip, frames):
    action = bpy.data.actions.new(clip)
    rig.animation_data.action = action
    for frame in range(1,frames+2):
        scene.frame_set(frame)
        for bone in rig.pose.bones:
            bone.matrix_basis = Matrix.Identity(4)
        set_pose(rig,name,profile,clip,(frame-1)/frames)
        for bone in rig.pose.bones:
            for prop in ('location','rotation_quaternion'):
                bone.keyframe_insert(prop,frame=frame,group=bone.name)
    slot = action.slots[0]
    for curve in action.layers[0].strips[0].channelbag(slot).fcurves:
        for key in curve.keyframe_points:
            key.interpolation = 'LINEAR'
    rig.animation_data.action = None
    track = rig.animation_data.nla_tracks.new()
    track.name = clip
    track.strips.new(clip,1,action)
    track.mute = True


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('npc', choices=PROFILES)
    parser.add_argument('source', type=Path)
    parser.add_argument('destination', type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    profile = PROFILES[args.npc]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(args.source))
    scene = bpy.context.scene
    meshes = [mesh for mesh in scene.objects if mesh.type=='MESH']
    if not meshes:
        raise ValueError('Expected a textured NPC mesh')
    rig = make_rig(args.npc,profile)
    for mesh in meshes:
        bind_mesh(mesh,rig,args.npc,profile)
    scene.render.fps = FPS
    rig.animation_data_create()
    rig['walkGroundSpeed'] = profile['stride']*FPS/(STANCE*WALK_FRAMES)
    make_clip(scene,rig,args.npc,profile,'Idle',3*FPS)
    make_clip(scene,rig,args.npc,profile,'Walk',WALK_FRAMES)
    for track in rig.animation_data.nla_tracks:
        track.mute = False
    scene.frame_set(1)
    bpy.ops.export_scene.gltf(filepath=str(args.destination), export_format='GLB', export_animations=True,
                             export_animation_mode='NLA_TRACKS', export_extras=True, export_image_format='AUTO')


if __name__ == '__main__':
    main()
