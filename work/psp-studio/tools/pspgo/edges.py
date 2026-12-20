"""Curved side controls, plated shoulders and top rocker."""
from math import pi, sin, cos, sqrt, asin
from geometry import rounded, oval, corners, carve, smooth, edge


def bow(u):
    return sqrt(49.6**2-u*u)-49.6


def curved(m,name,centre,height,lo,hi,width,depth,r,mat,bevel=0):
    # Local X follows the device's long side, Y is the depth of the body.
    # Lay a strip of quads on the curved surface so the slider and slot are
    # both flush, including their long flat edges and rounded ends.
    r=min(depth*.492,r)
    n=7
    samples=[(-width/2+r-r*cos(pi*j/(2*n)), depth/2-r+r*sin(pi*j/(2*n))) for j in range(n+1)]
    mid=int(max(1,width*1.82))
    samples+= [((-width/2+r)*(1-2*j/mid),depth/2) for j in range(1,mid)]
    samples+= [(-x,h) for x,h in reversed(samples[:n+1])]
    pts, faces=[],[]
    for j,(x,h) in enumerate(samples):
        u=centre+x
        d=bow(u)
        pts.extend([(u,height-h,d+hi),(u,height+h,d+hi),(u,height+h,d+lo),(u,height-h,d+lo)])
        if j:
            for k in range(4):
                a,b=(j-1)*4+k,(j-1)*4+(k+1)%4
                faces.append((a,a+4,b+4,b))
    faces += [(0,1,2,3),tuple(reversed(range(len(pts)-4,len(pts))))]
    return edge(m.mesh(name,pts,faces,mat),bevel,2)


def sides(m,frame,rear):
    m.section("05  |  Wireless, M2, power and HOLD")
    for side,name in ((-1,'wlan'),(1,'power')):
        with m.joint(name.upper()+"  |  bent rail",(64*side,0,0),(pi/2,0,side*pi/2)):
            cx = side*-13.45
            carve(frame,curved(m,'Switch recess',cx,-1.722,-1.586,.392,13.532,2.637,.643,None))
            curved(m,'Switch  |  track',cx,-1.722,-1.544,-.437,13.506,2.614,.62,11,.047)
            curved(m,'Switch  |  slide bearing',cx,-1.722,-.593,-.336,13.095,2.564,.517,8,.054)
            u=side*(-15.1 if side<0 else -13.45)
            with m.joint(name.upper()+"  |  thumb slider",group=name):
                curved(m,'Switch  |  cap',u,-1.692,-.52,.281,9.294,2.461,.552,8,.117)
                for j in (-1,0,1):
                    a = u+.964*j
                    if side>0:
                        a-=.951
                    curved(m,'Switch  |  raised dot',a,-1.643,.262,.413,.445,.524,.214,9,.057)
                if side>0:
                    a=u+1.76
                    path=[(a-.75,-2.262),(a+.73,-1.64),(a-.75,-1.018),
                          (a-.75,-1.217),(a+.213,-1.64),(a-.75,-2.063)]
                    arrow=m.solid('Power  |  direction',path,.234,.367,11)
                    for v in arrow.data.vertices:
                        v.co.z+=bow(v.co.x)
                    arrow.data.update()
            # The M2 access light is on the left. The green power indicator
            # is opposite it on the right, directly in the silver waist.
            carve(frame,curved(m,"Side lamp",0,-1.239,-.913,.36,1.516,2.017,.535,None))
            curved(m,'Side lamp  |  well',0,-1.239,-.902,-.083,1.491,1.984,.518,7,.029)
            with m.joint('Light pipe',group='lampPower' if side>0 else 'body'):
                curved(m,'Light pipe  |  power' if side>0 else 'Light pipe  |  M2',
                       0,-1.193,-.222,.084,1.402,1.858,.497,20 if side>0 else 19,.056)
                # A small tip is visible edge-on from the front.
                m.box("Lamp  |  front edge",0,-.24,-1.92,.036,1.103,.325,.161,20 if side>0 else 19,.067)
            if side<0:
                u=-12.941
                for panel in (frame,rear):
                    carve(panel,curved(m,'M2  |  slot clearance',u,-2.492,-1.837,.78,18.73,4.162,.708,None))
                curved(m,'M2  |  groove',u,-2.492,-1.78,-.163,18.674,4.091,.656,7,.077)
                curved(m,'M2  |  flexible cover',u,-2.492,-.62,.156,18.397,3.981,.591,8,.139)
                curved(m,'M2  |  pull tab',u+7.63,-2.213,.067,.164,1.894,2.476,.455,11,.057)
                with m.joint("M2  |  stamp",(u,-2.362,bow(u)),(0,asin(u/49.6),0)):
                    label=m.text('M2',0,0,.218,3.727,1.714,12,pi,True)
                    # Cover curvature at the ends of the M2 stamp.
                    for v in label.data.vertices:
                        v.co.z-=v.co.x*v.co.x/99.2
                    label.data.update()


def shoulders(m,frame,rear):
    m.section("06  |  Triggers, rocker, display and sound")
    for side,key in ((-1,'l'),(1,'r')):
        path=[(28.907,34.018),(29.082,32.365),(29.794,31.983),(46.603,31.983),
              (48.358,31.432),(49.357,30.812),(50.575,29.511),(54.491,23.554),
              (55.023,23.373),(57.806,24.247),(57.033,25.756),(55.711,28.071),
              (53.673,31.282),(52.168,33.023),(50.531,34.143),(48.816,34.693),(47.001,34.806),
              (30.468,34.806),(29.511,34.633)]
        def mirror(points):
            return [(side*x,y) for x,y in points]
        channel=corners(mirror([(28.677,39),(28.677,32.193),(29.71,31.673),(46.712,31.673),
                   (48.273,31.109),(49.248,30.438),(50.41,29.025),(54.362,23.308),
                   (55.021,23.044),(59.461,24.017),(59.524,39)]),.285,4)
        for part in (frame,rear):
            carve(part,m.solid("Shoulder socket",channel,-5.158,.124,None))
        shape=corners(mirror(path),.381,4)
        m.solid(key.upper()+'  |  socket',[(x-side*.208,y-.404) for x,y in shape],
                -4.913,-.466,7,.125)
        with m.joint('Shoulder  |  '+key.upper(),group=key):
            m.solid(key.upper()+'  |  chrome shell',shape,-5.059,-.151,39,.362)
            with m.joint('Trigger  |  stamp',(43.1*side,34.806,-2.671),(-pi/2,0,0)):
                m.text(key.upper(),0,0,.026,1.689,1.94,12,pi,True)
    with m.joint('Top  |  controls',(0,34.5,0),(-pi/2,0,0)):
        bridge=m.box('Top  |  central bridge',0,4.431,-1.963,-.021,57.096,2.233,.183,8)
        for i,sign in enumerate((-1,1)):
            x=sign*15.149
            for half in (frame,bridge):
                carve(half,m.disc('Rail  |  screw well',x,2.456,-.98,.539,1.391,None,n=48))
            m.screw(x,2.456,-.056,1.132,.27+i*1.015)
        edge(smooth(bridge),.093)
        for x,name in ((-22.3,'display'),(22.3,'note')):
            carve(frame,m.box("Control relief",x,2.452,-.607,.412,6.476,2.722,1.347,None))
            m.box("Control  |  gasket",x,2.452,-.569,.026,6.413,2.691,1.331,11,.05)
            with m.joint(name.upper()+'  |  top key',(x,2.452,0),group=name):
                m.box("Control  |  silver cap",0,0,-.363,.394,6.201,2.477,1.228,8,.197)
                if name=='display':
                    m.stroke("Display  |  lit screen",rounded(1.574,.987,.111,3),.408,.083,12,True)
                    for sx in (-1,1):
                        m.stroke("Display  |  rays",[(sx*1.124,-.421),(sx*1.124,.421)],.408,.061,12)
                else:
                    m.solid('Sound  |  note',oval(.371,.239,24),.389,.424,12,x=.214,y=-.392)
                    m.box('Sound  |  stem',-.109,.056,.396,.427,.151,1.213,.038,12,.011)
                    m.stroke('Sound  |  flag',[(-.108,.571),(-.356,.291),(-.635,.219),(-.762,.057)],
                             .411,.088,12)
        carve(frame,m.box('Volume relief',0,2.45,-.698,.651,21.687,2.647,1.284,None))
        m.box('Volume  |  rocker gasket',0,2.45,-.563,.019,21.579,2.546,1.262,11,.046)
        m.box('Volume  |  central pivot',0,2.45,-.34,.211,4.658,2.253,.264,8,.105)
        m.text('VOL',0,2.45,.245,3.316,1.084,12,pi)
        for sign,name in ((-1,'volumeDown'),(1,'volumeUp')):
            # A shallow taper at the fulcrum keeps both wings visually joined.
            outline=corners([(2.215,-.952),(3.881,-.952),(5.741,-1.136),(9.827,-1.136),
                             (10.367,-.879),(10.641,-.402),(10.641,.402),(10.367,.879),
                             (9.827,1.136),(5.741,1.136),(3.881,.952),(2.215,.952)],.248,3)
            with m.joint(name+'  |  rocker',(0,2.45,0),group=name):
                m.solid('Volume  |  key',[(sign*x,y) for x,y in outline],-.366,.382,8,.138)
                m.box('Volume  |  horizontal',sign*7.18,0,.369,.404,1.322,.192,.046,12)
                if sign>0:
                    m.box('Volume  |  vertical',7.18,0,.387,.414,.194,1.328,.046,12)
