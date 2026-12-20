"""Rear shell, a separately moulded silver waist, grips and bottom sockets."""
from math import pi, sin, cos, sqrt, radians
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import bpy
import bmesh
from geometry import arc, perimeter, oval, rounded, corners, scalep, carve, smooth, edge


def grip_arc(side, r):
    # Round both ends in the local tangent frame. A circular centreline
    # produces the two shallow brackets visible on the back.
    cx,rad,t = 10.128,34.006,.662
    x,y = cx+rad*cos(t),rad*sin(t)
    p = arc(cx,0,rad+r,-t,t,58)
    p += arc(x,y,r,t,t+pi,13)[1:]
    p += arc(cx,0,rad-r,t,-t,58)[1:]
    p += arc(x,-y,r,pi-t,2*pi-t,13)[1:-1]
    return [(side*a,b+.023) for a,b in p]


def rear_panel(m):
    m.section("03  |  Rear case and elastomer rails")
    with m.joint('Case  |  reverse face',rot=(0,pi,0)):
        rear = m.loft("Battery shell  |  gloss",[(z,perimeter(x,y,r,b)) for z,x,y,r,b in [
            (3.154,63.464,33.619,49.5,2.13),(3.302,63.626,33.914,49.5,2.23),
            (3.582,63.723,33.941,49.5,2.374),(4.776,63.684,33.784,49.51,2.412),
            (5.321,63.491,33.485,49.57,2.48),(5.974,63.197,33.138,49.67,2.67),
            (6.628,62.802,32.642,49.713,2.792),(7.183,62.183,32.126,49.756,2.904),
            (7.681,61.329,31.501,49.787,2.962),(8.012,60.264,30.628,49.91,3.089),
            (8.156,59.181,29.918,49.915,3.166),(8.217,58.033,29.368,49.947,3.399),
            (8.25,56.731,28.812,50.09,3.436)]],2)
        for k,(x,y) in enumerate(((-46.496,21.836),(46.496,21.836),(-47.56,-25.397),(47.56,-25.397))):
            carve(rear,m.disc("Counterbore",x,y,6.821,9.2,1.768,None,n=56))
            m.disc("Screw  |  black well",x,y,7.032,7.624,1.758,7,n=40)
            m.spin("Screw  |  seat",x,y,[(1.453,7.329),(1.707,7.329),(1.707,7.618),
                   (1.658,7.668),(1.49,7.668),(1.453,7.615)],11,40)
            m.screw(x,y,7.796,1.364,.35+.821*k)
        for side in (-1,1):
            carve(rear,m.solid("Rubber groove",grip_arc(side,2.34),7.76,9.6,None))
            m.solid("Grip  |  perimeter shadow",grip_arc(side,2.333),7.785,8.182,7)
            m.loft("Grip  |  rubber arc",[(z,grip_arc(side,r)) for r,z in [
                (2.261,7.933),(2.254,8.218),(2.147,8.374),(1.959,8.465),(1.545,8.514),
                (.957,8.562),(.452,8.584)]],38)
        m.mark('SONY  |  rear','Sony_logo',0,21.807,8.272,16.29)
        m.mark('PSP  |  rear','PSP_Logo',0,.148,8.272,37.378)
        # Lettering on each curved side follows the local curvature of the
        # back shell instead of hovering on a flat, offset rectangle.
        bpy.context.view_layer.update()
        tree=BVHTree.FromObject(rear,bpy.context.evaluated_depsgraph_get())
        for side,caption,w in ((-1,'HOLD',5.66),(1,'WIRELESS',10.654)):
            y = -13.037
            x = side*58.565
            theta = side*(-pi/2 - .288)
            legend=m.text(caption,x,y,8.25,w,1.281,14,theta,True)
            conform_to_back(legend,tree)
            if side < 0:
                tri = scalep([(-.714,-.834),(.714,-.834),(0,.74)],angle=pi+.319)
                pointer=m.solid('Hold  |  detent arrow',tri,8.221,8.241,14,x=-57.712,y=-17.282)
                conform_to_back(pointer,tree)
    return rear


def conform_to_back(obj,tree):
    bm=bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.subdivide_edges(bm,edges=[edge for edge in bm.edges if edge.calc_length()>.5],cuts=2,use_grid_fill=True)
    bm.to_mesh(obj.data)
    bm.free()
    bpy.context.view_layer.update()
    transform=obj.matrix_basis.copy()
    inverse=transform.inverted()
    for v in obj.data.vertices:
        pt=transform@v.co
        result=tree.ray_cast((pt.x,pt.y,15),(0,0,-1),15)[0]
        if result is not None:
            pt.z = result.z + .066 + v.co.z
            v.co=inverse@pt
    obj.data.update()


def strap(m):
    # The strap eye wraps the lower-left corner, outside the dark deck.
    sx,sy=-52.735,-28.821
    plate=m.disc("Strap  |  cast eye",sx,sy,-3.199,-.162,5.327,8,n=84)
    carve(plate,m.disc("Lanyard opening",sx,sy,-5,.55,3.393,None,n=80))
    edge(smooth(plate),.222,4)
    m.spin("Strap  |  polished rim",sx,sy,[(3.397,-.503),(3.689,-.482),(3.731,-.238),
           (3.644,-.164),(3.519,-.182),(3.404,-.291)],9,84)


def silver_frame(m):
    m.section("01  |  Waist and lanyard eye")
    frame=m.loft("Frame  |  pearl silver",[(z,perimeter(x,y,49.6,b)) for z,x,y,b in [
        (-3.306,63.749,34.177,1.959),(-3.202,63.924,34.362,1.921),
        (-3.031,64,34.5,1.913),(-.503,64,34.5,1.913),
        (-.318,63.938,34.409,1.94),(-.209,63.781,34.26,1.98)]],8)
    carve(frame,m.solid("Control deck rebate",perimeter(61.934,33.508,48.08,1.84),-.77,.46,None))
    m.hoop("Frame  |  deck gasket",0,0,[
        (-.384,perimeter(61.858,33.523,48.21,1.88)),
        (-.384,perimeter(62.235,33.984,48.21,1.88)),
        (.029,perimeter(62.215,33.842,48.21,1.88)),
        (.167,perimeter(62.013,33.576,48.21,1.88)),
        (.167,perimeter(61.827,33.43,48.21,1.88))],7)
    strap(m)
    return frame


def lower_profile(padding=0):
    # Local XY on the lower edge maps to the XZ plane of the console.
    # The centre thickens at the headset jack and 28-pin multi-use port.
    p=[(35.651,-2.861+padding),(35.651,-3.27),(34.441,-3.555-padding),
       (33.055,-4.177-padding),(31.834,-5.052-padding),(30.246,-6.711-padding),
       (29.304,-7.477-padding),(28.351,-7.844-padding),(27.484,-7.975-padding)]
    p=[(x+padding,y) for x,y in p]
    return corners(p+[(-x,y) for x,y in reversed(p)],.442,4)


def bottom(m,frame,rear):
    m.section("04  |  Headset and multi-use port")
    with m.joint("Bottom  |  connector rail",(0,-34.50,0),(pi/2,0,0)):
        carve(rear,m.solid("Connector relief",lower_profile(.063),-4.681,1.3,None))
        insert=m.solid("Bottom  |  thickened silver lip",lower_profile(),-4.643,-.064,8)
        # The lip is smoothly tapered into the rear case. Rounded sockets
        # break both halves at the parting plane.
        hx,hy=-26.59,-4.527
        px,py=17.745,-4.793
        outer = corners([(-9.472,1.768),(9.472,1.768),(9.472,-.823),
                         (8.921,-1.623),(-8.921,-1.623),(-9.472,-.823)],.326,4)
        for part in (frame,insert,rear):
            carve(part,m.disc("Headset clearance",hx,hy,-6.28,.431,2.704,None,n=64))
            carve(part,m.solid("Multi-use clearance",outer,-5.937,.661,None,x=px,y=py))
        edge(smooth(insert),.097,3)
        m.disc("Headset  |  shadow",hx,hy,-6.168,-5.685,2.644,7,n=48)
        m.band("Headset  |  moulded socket",hx,hy,-5.818,.042,1.811,2.687,6,.087,72)
        m.band("Headset  |  plated rim",hx,hy,-.356,.091,1.778,2.008,11,.039,64)
        for depth in (-1.603,-3.616):
            m.band("Headset  |  contact",hx,hy,depth-.346,depth,1.69,1.842,9,.036,56)
        m.stroke('Headset  |  headband',arc(hx-4.946,hy+.576,1.002,.12,pi-.12,18),-.047,.096,12)
        for sign in (-1,1):
            m.box('Headset  |  earpiece',hx-4.946+sign*.894,hy+.204,-.157,-.019,.408,.728,.184,12,.049)
        m.solid('Multi-use  |  rear wall',scalep(outer,.994),-5.91,-5.128,7,x=px,y=py)
        inner = [(x*.97,y*.862) for x,y in outer]
        m.hoop('Multi-use  |  rolled shield',px,py,[(-5.294,inner),(-5.294,outer),
               (-.249,scalep(outer,.998)),(-.176,scalep(outer,.983)),(-.25,inner)],9)
        m.box("Multi-use  |  tongue",px,py-.556,-5.217,-.559,16.914,.693,.225,6,.119)
        for k in range(28):
            m.box("Multi-use  |  contact %02d"%(k+1),px+(k-13.5)*.534,py-.173,-4.757,-.817,
                  .281,.115,.05,22,0,2)
        for sign in (-1,1):
            m.box('Multi-use  |  retaining clip',px+sign*5.611,py-1.187,-4.484,-.459,1.306,.479,.071,11,.042)
            m.box('Seam  |  undercarriage',sign*43.67,-1.873,-.164,.013,.092,2.732,.033,11,.019)
    edge(smooth(rear),.064,3,48)
    edge(smooth(frame),.042,3,49)
