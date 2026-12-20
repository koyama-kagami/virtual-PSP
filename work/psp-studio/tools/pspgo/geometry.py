"""Small solid modelling helpers. Dimensions are in millimetres."""
from contextlib import contextmanager
from math import cos, sin, pi, radians, sqrt
from pathlib import Path
import xml.etree.ElementTree as ET

import bpy
from mathutils import Vector


def rounded(w, h, r, n=6):
    if r == 0:
        return [(-w/2, -h/2), (w/2, -h/2), (w/2, h/2), (-w/2, h/2)]
    r = min(w * .499, h * .499, r)
    out = []
    for k, (sx, sy) in enumerate(((1,1), (-1,1), (-1,-1), (1,-1))):
        for j in range(n + 1):
            t = (k + j / n) * pi / 2
            out.append((sx * (w/2 - r) + r * cos(t), sy * (h/2 - r) + r * sin(t)))
    return out


def oval(rx, ry=None, n=64):
    return [(rx * cos(i*2*pi/n), (rx if ry is None else ry) * sin(i*2*pi/n)) for i in range(n)]


def arc(x, y, r, start, end, n):
    return [(x + r*cos(start + (end-start)*i/n), y + r*sin(start + (end-start)*i/n)) for i in range(n+1)]


def corners(path, distance=.2, n=4):
    out = []
    for j, point in enumerate(path):
        b = Vector(point)
        a = Vector(path[j-1]) - b
        c = Vector(path[(j+1) % len(path)]) - b
        a = b + a.normalized() * min(distance, a.length * .449)
        c = b + c.normalized() * min(distance, c.length * .449)
        for i in range(n+1):
            t = i/n
            out.append(tuple((1-t)**2*a + 2*t*(1-t)*b + t*t*c))
    return out


def scalep(path, factor=1, x=0, y=0, angle=0):
    c, s = cos(angle)*factor, sin(angle)*factor
    return [(x + a*c - b*s, y + a*s + b*c) for a,b in path]


def ccw(p):
    if sum(x*v - y*u for (x,y),(u,v) in zip(p, p[1:] + p[:1])) < 0:
        return p[::-1]
    return p


def perimeter(x=64.0, y=34.5, radius=49.6, rounding=2.25, steps=46):
    # Each short edge is a long circular arc. Use a tangent transition to
    # the two long straight edges instead of a rectangular fillet.
    def side(b):
        return x - radius + sqrt(radius*radius - b*b)
    yt = y - rounding
    stop = (side(yt), yt)
    corner = (side(yt) - rounding * yt / sqrt(radius*radius - yt*yt), y)
    end = (corner[0] - 1.15 * rounding, y)
    quadrant = [(side(yt*i/steps), yt*i/steps) for i in range(steps+1)]
    for j in range(1, 9):
        t = j/8
        quadrant.append(tuple((1-t)**2 * a + 2*t*(1-t)*b + t*t*c for a,b,c in zip(stop,corner,end)))
    half = quadrant + [(-a,b) for a,b in reversed(quadrant)]
    return half + [(a,-b) for a,b in reversed(half[1:-1])]


def smooth(obj, angle=34):
    obj.data.shade_smooth()
    obj.data.set_sharp_from_angle(angle=radians(angle))
    return obj


def edge(obj, width, segments=3, angle=34):
    if width <= 0:
        return obj
    m = obj.modifiers.new("Edge radius %.3f mm" % width, 'BEVEL')
    m.width = width
    m.segments = segments
    m.limit_method = 'ANGLE'
    m.angle_limit = radians(angle)
    m.harden_normals = True
    m.use_clamp_overlap = True
    m = obj.modifiers.new("Weighted face normals", 'WEIGHTED_NORMAL')
    m.keep_sharp = True
    m.weight = 48
    return obj


def carve(obj, cutter):
    # Cut before installing the rounding modifier. Parent transforms matter
    # for the auxiliary ports and switches on the bowed rails.
    bpy.context.view_layer.update()
    modifier = obj.modifiers.new("Socket", 'BOOLEAN')
    modifier.operation = 'DIFFERENCE'
    modifier.solver = 'EXACT'
    modifier.object = cutter
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    data = cutter.data
    bpy.data.objects.remove(cutter, do_unlink=True)
    if not data.users:
        bpy.data.meshes.remove(data)
    if not len(obj.data.polygons):
        raise ValueError("Degenerate cut on " + obj.name)
    return obj


def load_marks(folder):
    from io_curve_svg.import_svg import SVGPathParser
    results = {}
    for name in ('Sony_logo', 'PSP_Logo', 'PlayStation_logo'):
        paths = []
        for tag in ET.parse(Path(folder) / (name+'.svg')).iter('{http://www.w3.org/2000/svg}path'):
            if name == 'PSP_Logo' and tag.get('id') not in {'path6945','path6947','path6949'}:
                continue
            commands = tag.get('d')
            if name == 'Sony_logo':
                commands = commands.replace(' v -29.64479 c', ' Z M 456.0129,195.63518 c')
            parser = SVGPathParser(commands, True)
            parser.parse()
            for spline in parser.getSplines():
                pts = spline['points']
                if len(pts) < 3:
                    continue
                xs = [p['x'] for p in pts]
                if name == 'PlayStation_logo' and max(xs)-min(xs) < 24:
                    continue
                paths.append(pts)
        if not paths:
            raise ValueError('No artwork for ' + name)
        results[name] = paths
    return results


class Model:
    def __init__(self, palette, artwork):
        self.palette, self.artwork = palette, artwork
        self.collection = bpy.data.collections.new('PSP go  |  N1000')
        bpy.context.scene.collection.children.link(self.collection)
        self.layer = self.collection
        self.parent = None
        self.group = 'body'
        self.fonts = {}
        self.root = self.link("PSP go  •  1 unit = 1 mm", None)
        self.parent = self.root
        self.slide = self.link("Slide  |  Y +35 mm", None)

    def link(self, name, data, material=None, loc=(0,0,0)):
        obj = bpy.data.objects.new(name, data)
        self.layer.objects.link(obj)
        obj.parent = self.parent
        obj.location = loc
        if data is None:
            obj.empty_display_type = 'PLAIN_AXES'
            obj.empty_display_size = 2
        elif material is not None:
            data.materials.append(self.palette[material])
            obj['web_group'] = self.group
            obj['web_material'] = material
        return obj

    def section(self, title, sliding=False):
        self.layer = bpy.data.collections.new(title)
        self.collection.children.link(self.layer)
        self.parent = self.slide if sliding else self.root
        self.group = 'slide' if sliding else 'body'

    @contextmanager
    def joint(self, name, loc=(0,0,0), rot=(0,0,0), group=None):
        obj = self.link(name, None, loc=loc)
        obj.rotation_euler = rot
        old_parent, old_group = self.parent, self.group
        self.parent, self.group = obj, group or old_group
        try:
            yield obj
        finally:
            self.parent, self.group = old_parent, old_group

    def mesh(self, name, vertices, faces, mat, loc=(0,0,0), angle=34):
        data = bpy.data.meshes.new(name)
        data.from_pydata(vertices, [], faces)
        data.update()
        obj = self.link(name, data, mat, loc)
        if angle:
            smooth(obj, angle)
        return obj

    def loft(self, name, rings, mat, loc=(0,0,0), angle=38):
        size = len(rings[0][1])
        vertices, faces = [], []
        for j,(z,paths) in enumerate(rings):
            assert len(paths) == size
            vertices.extend((x,y,z) for x,y in ccw(paths))
            if j == 0:
                continue
            for i in range(size):
                a,b = i + size*(j-1), (i+1)%size + size*(j-1)
                faces.append((a,b,b+size,a+size))
        faces.extend((tuple(reversed(range(size))),tuple(range(len(vertices)-size,len(vertices)))))
        obj = self.mesh(name, vertices, faces, mat, loc, angle)
        obj.data.polygons[-1].use_smooth = obj.data.polygons[-2].use_smooth = False
        return obj

    def solid(self, name, path, lo, hi, mat, bevel=0, x=0, y=0):
        mid = (lo+hi)/2
        return edge(self.loft(name, [(lo-mid,path),(hi-mid,path)], mat, (x,y,mid)), bevel)

    def box(self, name, x, y, lo, hi, w, h, r, mat, bevel=0, n=6):
        return self.solid(name, rounded(w,h,r,n), lo, hi, mat, bevel, x, y)

    def disc(self, name, x, y, lo, hi, radius, mat, bevel=0, n=64):
        return self.solid(name, oval(radius,n=n), lo, hi, mat, bevel, x, y)

    def hoop(self, name, x, y, rings, mat, angle=38):
        size = len(rings[0][1])
        vertices, faces = [], []
        for z,points in rings:
            assert len(points) == size
            vertices.extend((a,b,z) for a,b in ccw(points))
        for j in range(len(rings)):
            start, end = j*size, ((j+1)%len(rings))*size
            for i in range(size):
                k = (i+1)%size
                faces.append((start+i,start+k,end+k,end+i))
        return self.mesh(name, vertices, faces, mat, (x,y,0), angle)

    def spin(self, name, x, y, profile, mat, n=80):
        return self.hoop(name, x, y, [(z,oval(r,n=n)) for r,z in ccw(profile)], mat)

    def band(self, name, x, y, lo, hi, ri, ro, mat, bevel=0, n=72):
        return edge(self.spin(name,x,y,[(ri,lo),(ro,lo),(ro,hi),(ri,hi)],mat,n),bevel,2)

    def stroke(self, name, points, z, r, mat, loop=False, res=1):
        data = bpy.data.curves.new(name,'CURVE')
        data.dimensions = '3D'
        data.bevel_resolution, data.bevel_depth, data.use_fill_caps = res, r, True
        sp = data.splines.new('POLY')
        sp.points.add(len(points)-1)
        for point, sample in zip(sp.points,points):
            point.co = (sample[0],sample[1],z if len(sample)==2 else sample[2],1)
        sp.use_cyclic_u = loop
        return self.link(name, data, mat)

    def text(self, text, x, y, z, w, h, mat, angle=0, bold=False):
        # Bake text to editable geometry so no font dependency is shipped.
        if bold not in self.fonts:
            file = Path('C:/Windows/Fonts') / ('arialbd.ttf' if bold else 'arial.ttf')
            self.fonts[bold] = bpy.data.fonts.load(str(file)) if file.is_file() else bpy.data.fonts.get('Bfont')
        data = bpy.data.curves.new(text,'FONT')
        if self.fonts[bold]:
            data.font = self.fonts[bold]
        data.body = text
        data.align_x = data.align_y = 'CENTER'
        data.resolution_u = 4
        tmp = self.link(text, data, mat)
        bpy.context.view_layer.update()
        graph = bpy.context.evaluated_depsgraph_get()
        mesh = bpy.data.meshes.new_from_object(tmp.evaluated_get(graph), depsgraph=graph)
        bpy.data.objects.remove(tmp, do_unlink=True)
        bpy.data.curves.remove(data)
        if not mesh.materials:
            mesh.materials.append(self.palette[mat])
        xs = [v.co.x for v in mesh.vertices]
        ys = [v.co.y for v in mesh.vertices]
        cx,cy = (max(xs)+min(xs))/2,(max(ys)+min(ys))/2
        sx,sy = w/(max(xs)-min(xs)),h/(max(ys)-min(ys))
        for v in mesh.vertices:
            v.co = ((v.co.x-cx)*sx,(v.co.y-cy)*sy,0)
        mesh.update()
        obj = self.link(text, mesh, loc=(x,y,z))
        obj['web_group'], obj['web_material'] = self.group, mat
        obj.rotation_euler.z = angle
        return obj

    def mark(self, name, source, x, y, z, width, mat=27):
        paths = self.artwork[source]
        xs = [p['x'] for path in paths for p in path]
        ys = [p['y'] for path in paths for p in path]
        cx,cy = (max(xs)+min(xs))/2,(max(ys)+min(ys))/2
        scale = width / (max(xs)-min(xs))
        def xy(a,b):
            return (a-cx)*scale, (cy-b)*scale, 0
        data = bpy.data.curves.new(name,'CURVE')
        data.dimensions, data.fill_mode, data.resolution_u = '2D','BOTH',10
        data.extrude = .004
        for path in paths:
            sp = data.splines.new('BEZIER')
            sp.bezier_points.add(len(path)-1)
            sp.use_cyclic_u = True
            for p,v in zip(path,sp.bezier_points):
                v.co = xy(p['x'],p['y'])
            for p,v in zip(path,sp.bezier_points):
                for side in ('handle_left','handle_right'):
                    handle = p.get(side)
                    if handle is None or p[side+'_type']=='VECTOR':
                        setattr(v,side+'_type','VECTOR')
                    else:
                        setattr(v,side+'_type','FREE')
                        setattr(v,side,xy(*handle))
        obj = self.link(name, data, mat, (x,y,z))
        obj['Artwork'] = 'https://commons.wikimedia.org/wiki/File:' + source + '.svg'
        return obj

    def screw(self, x, y, z, radius, phase=0, material=9):
        self.disc("Screw  |  recessed seat", x,y,z-.29,z-.109,radius*1.19,7,n=36)
        head = self.disc("Crosshead  |  rounded crown",x,y,z-.24,z,radius,material,0,40)
        outline = [(-.12,.65),(.12,.65),(.12,.12),(.65,.12),(.65,-.12),(.12,-.12),(.12,-.65),
                   (-.12,-.65),(-.12,-.12),(-.65,-.12),(-.65,.12),(-.12,.12)]
        path = scalep(outline,radius,angle=phase)
        carve(head,self.solid("Cross recess",path,z-.105,z+.3,None,x=x,y=y))
        edge(smooth(head),.023 if radius<1 else .045,2)
        self.solid("Crosshead  |  driver socket",path,z-.108,z-.098,11,x=x,y=y)
