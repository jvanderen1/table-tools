"""Build Gary's wrapped hand with Blender 4.5 LTS. Run with bpy or blender -b -t 2 -P.

X runs from little finger to thumb, Y follows the forearm and Z faces the
back of the hand. Each closed section is a centre, radii and two angles.
Bend a matching cage around the finger joints for the open grasp shape key.
"""
import json
from math import cos, radians, sin
from pathlib import Path

import bpy
from mathutils import Vector

out = Path(__file__).resolve().parents[1] / "src/tools/gary-grapplesauce-combat/art"
vertices, triangles, cages = [], [], []
scene = bpy.context.scene
scene.render.threads_mode = 'FIXED'
scene.render.threads = 2


def cage(sections):
    points = []
    for x, y, z, w, h, bend, yaw in sections:
        b, a = radians(bend), radians(yaw)
        for u, v in [(0, 1), (.88, .84), (1, 0), (.88, -.84),
                     (0, -1), (-.88, -.84), (-1, 0), (-.88, .84)]:
            dx, dy = w*u, h*v*sin(b)
            points.append((x + dx*cos(a) - dy*sin(a), y + dx*sin(a) + dy*cos(a),
                           z + h*v*cos(b)))
    return points


def part(name, closed, opened, paint):
    points = cage(closed)
    faces = []
    for i in range(0, len(points)-8, 8):
        for k in range(8):
            a, b = i+k, i+(k+1) % 8
            faces.append([a, b, b+8, a+8])
    faces += [list(reversed(range(8))), list(range(len(points)-8, len(points)))]
    data = bpy.data.meshes.new(name)
    data.from_pydata(points, [], faces)
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.shape_key_add(name="Fist")
    key = obj.shape_key_add(name="Reach")
    for p, coord in zip(key.data, cage(opened), strict=True):
        p.co = coord
    obj.modifiers.new("Round the wraps", 'SUBSURF').levels = 1

    def evaluate(weight):
        key.value = weight
        graph = bpy.context.evaluated_depsgraph_get()
        mesh = obj.evaluated_get(graph).data
        return [v.co.copy() for v in mesh.vertices], [v.normal.copy() for v in mesh.vertices], [
            tuple(t.vertices) for t in mesh.loop_triangles]

    rest, normals, faces = evaluate(0)
    reach, bent, _ = evaluate(1)
    key.value = 0
    base = len(vertices)
    # Subdivision keeps the original cage vertices first. At sheet size
    # we can connect those smoothed rings directly, with the same normals,
    # UVs and shape keys. Check the ordering before recording each range.
    for positions, sections in [(rest, closed), (reach, opened)]:
        for actual, expected in zip(positions[:len(points)], cage(sections), strict=True):
            if (actual - Vector(expected)).length > 20:
                raise ValueError(f"{name}: unexpected subdivision vertex order")
    cages.append([base, len(closed)])
    for p, n, q, m in zip(rest, normals, reach, bent, strict=True):
        uv = paint(p, q)
        vertices.append([round(a) for a in (*p, *(n*100), *q, *(m*100), *uv)])
    triangles.extend([base+a, base+b, base+c] for a, b, c in faces)


# Keep the painted thumb out of the wrap on the palm and index finger.
palm = [(0, -72, 0, 37, 36, 0, 0), (0, -43, 0, 45, 43, 0, 0),
        (0, -12, 2, 52, 46, 0, 0), (0, 18, 6, 58, 43, 0, -4),
        (0, 33, 11, 55, 34, 0, -4), (0, 40, 12, 46, 24, 0, -4)]
# Follow the cloth around the outside edge too. Projecting only on X
# stretched a single dark column across the heel of a raised fist.
part("Wrapped palm", palm, palm, lambda p, q: (136+p.x*.35+p.z*.36, 718+p.y*.94))

for name, x, length, r in [
        ("Little", -38, .82, 13.5), ("Ring", -14, .96, 14.25),
        ("Middle", 12, 1, 14.5), ("Index", 37, .97, 14.25)]:
    def finger(reach):
        # Three phalanges turn under the palm. Offset the fingertips so
        # the index finger leads as the grip opens.
        base = Vector((x, 30*length, 26-abs(x)*.10))
        curve = [(x, 11, 21, r, 16, 0, 0)]
        angles = [0, 7, 17, 30, 47, 60] if reach else [0, 50, 89, 118, 166, 204]
        for j, angle in enumerate(angles):
            w = [1.1, 1.1, 1.08, 1.02, .93, .79][j]
            curve.append((*base, r*w, (r+2)*w, angle, 0))
            turn = radians((angle+angles[min(j+1, 5)])/2)
            base += length*[17, 16, 25, 17, 21, 6][j]*Vector(
                (x*.005 if reach else 0, cos(turn), -sin(turn)))
        return curve

    def skin(p, q):
        # Sample a single painted knuckle per digit. Carry the grain around
        # the bend instead of stretching the seam between adjacent fingers.
        along = (q.y-22)/(87*length)
        wrap = max(0, min(1, (p.z+2)/22))
        bare = 157+(p.x-x)*.56+x*.04
        cloth = 136+p.x*.36+p.z*.24
        edge = min(724+p.y*1.02, 770-p.z*.46)
        return (bare+(cloth-bare)*wrap, edge*wrap+(771+along*14)*(1-wrap))

    part(name, finger(False), finger(True), skin)

# Rest the thumb across the curled index and middle fingers. Its root
# stays close to the palm so it can't form a second bulge at the wrist.
part("Thumb", [
    (33, -31, 0, 17, 18, 0, -34), (47, -10, -1, 17, 18, 15, -16),
    (50, 13, -10, 15, 17, 32, 0), (46, 26, -30, 15, 15, 37, 31),
    (32, 28, -44, 14, 14, 19, 63), (12, 29, -45, 12, 11, 6, 88)],
    [(32, -31, -8, 17, 21, 0, -30), (48, -9, -14, 20, 24, 18, -16),
     (60, 8, -25, 19, 23, 39, -39), (73, 18, -40, 18, 19, 45, -28),
     (80, 31, -58, 17, 16, 47, -15), (81, 43, -68, 13, 12, 52, 1)],
    lambda p, q: (193+(q.x-67)*.29, 744+q.y*.59))

target = out / "Gary-hand.json"
with target.open("w") as f:
    json.dump(dict(vertices=vertices, triangles=triangles, cages=cages), f, separators=(',', ':'))
    f.write('\n')
print(target.name, len(vertices), "vertices", len(triangles), "triangles")
