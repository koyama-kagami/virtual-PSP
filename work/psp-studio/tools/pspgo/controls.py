"""Low-profile PSP go controls below the sliding display."""
from math import cos, sin, pi, hypot, sqrt
from geometry import oval, corners, rounded, arc, scalep, carve, edge, smooth

# The half-round SELECT sits above START. Each moving piece owns its lettering.
KEY_Y = -15.45
D_RADIUS = 8.17
ACTION_RADIUS = 8.07


def symbol(m, which, z):
    if which == 'circle':
        m.band('Circle  |  ink',0,0,z-.01,z,1.044,1.345,30,n=60)
    elif which == 'cross':
        a, b = .158, 1.616
        outline = [(-a,b),(a,b),(a,a),(b,a),(b,-a),(a,-a),(a,-b),
                   (-a,-b),(-a,-a),(-b,-a),(-b,a),(-a,a)]
        m.solid('Cross  |  ink',scalep(outline,angle=pi/4),z-.01,z,30)
    else:
        if which == 'triangle':
            outer,inner = [(0,1.505),(-1.602,-1.087),(1.602,-1.087)],[(0,.94),(-1.067,-.793),(1.067,-.793)]
        elif which == 'arrow':
            outer,inner = [(0,1.005),(-1.046,-.165),(1.046,-.165)],[(0,.725),(-.625,.022),(.625,.022)]
        else:
            outer,inner = rounded(2.48,2.48,0),rounded(1.89,1.89,0)
        m.hoop(which.title()+'  |  ink',0,0,[(z-.01,inner),(z-.01,outer),(z,outer),(z,inner)],30)


def direction_pad(m,x,y):
    # Each key is a rounded pentagon. The straight inside facets meet around a
    # small diamond-shaped gap and the four outer edges follow the dish.
    path = corners([(-3.94,3.37),(-2.52,3.91),(0,4.145),(2.52,3.91),(3.94,3.37),
                    (3.94,-.94),(.61,-4.117),(-.61,-4.117),(-3.94,-.94)],.88,4)
    for i, name in enumerate(('up','left','down','right')):
        turn = i*pi/2
        pos = (x-D_RADIUS*sin(turn),y+D_RADIUS*cos(turn),0)
        with m.joint("D-Pad seat  |  "+name,pos,(0,0,turn)):
            m.solid("D-Pad  |  elastomer",scalep(path,1.065),-.55,-.183,7,.07)
        with m.joint("D-Pad  |  "+name,pos,(0,0,turn),name):
            m.loft("Pad  |  skirt",[(z,scalep(path,k)) for z,k in
                   [(-.54,.999),(.33,.991),(.52,.965),(.604,.922)]],3)
            m.loft("Pad  |  carrier",[(.555,scalep(path,.925)),(.837,scalep(path,.892)),
                                     (.93,scalep(path,.83))],29)
            symbol(m,'arrow',.947)
            m.loft("Pad  |  clear crown",[(z,scalep(path,k)) for z,k in
                    [(.958,.895),(1.022,.901),(1.118,.855),(1.182,.784),(1.222,.612),(1.25,.355)]],28)


def action_pad(m,x,y):
    for i,name in enumerate(('triangle','square','cross','circle')):
        turn = i*pi/2
        px,py = x-ACTION_RADIUS*sin(turn),y+ACTION_RADIUS*cos(turn)
        m.disc("Button  |  seal",px,py,-.57,-.183,4.189,7,n=60)
        m.spin("Button  |  guide",px,py,[(3.852,-.21),(4.02,-.21),(4.02,-.14),
               (3.991,-.122),(3.88,-.122),(3.852,-.14)],5,64)
        with m.joint("Face key  |  "+name,(px,py,0),group=name):
            m.loft("Face  |  barrel",[(z,oval(r,n=72)) for r,z in
                     [(3.847,-.61),(3.847,.386),(3.801,.598),(3.67,.712)]],3)
            m.loft("Face  |  carrier",[(.511,oval(3.701,n=72)),(.817,oval(3.608,n=72)),
                                      (.917,oval(3.493,n=72))],29)
            symbol(m,name,.936)
            m.loft("Face  |  curved clear lens",[(z,oval(r,n=72)) for r,z in
                   [(3.66,.949),(3.606,1.027),(3.487,1.099),(3.19,1.145),(2.51,1.207),
                    (1.51,1.239),(.643,1.25),(.231,1.252)]],28)


def analog(m, deck):
    x,y = -11.07,-21.25
    carve(deck,m.disc("Thumb recess",x,y,-1.15,1.34,9.005,None,n=112))
    m.disc("Analog  |  shadow",x,y,-.64,-.479,9.02,7,n=96)
    m.spin("Analog  |  moulded relief",x,y,[(7.31,-.491),(9.07,-.491),(9.07,.451),
           (8.912,.438),(8.67,.379),(8.45,.286),(8.208,.133),(7.83,-.183),
           (7.665,-.272),(7.46,-.34),(7.31,-.355)],37,112)
    m.disc("Analog  |  slip mat",x,y,-.51,-.341,7.456,4,.066,88)
    m.band("Analog  |  dust wiper",x,y,-.364,-.301,5.89,7.36,4,.018,84)
    with m.joint('Analog  |  XY carriage',(x,y,0),group='analog'):
        m.disc("Analog  |  sliding stem",0,0,-.451,.761,3.291,6,.11,64)
        m.loft("Analog  |  moulded cap",[(z,oval(r,n=80)) for r,z in
               [(4.088,.221),(4.51,.326),(4.611,.557),(4.611,1.097),(4.562,1.211),(4.392,1.289)]],6)
        m.spin("Analog  |  rounded lip",0,0,[(4.062,1.273),(4.54,1.144),(4.482,1.326),
               (4.356,1.378),(4.194,1.369),(4.068,1.31)],31,96)
        # A moulded lattice, modelled down to the individual knuckles, with
        # relief on the outer row to keep the thumb pad visibly concave.
        verts, faces = [], []
        pitch = .598
        for i in range(-11,12):
            for j in range(-11,12):
                a,b = (i+j)*pitch/sqrt(2),(i-j)*pitch/sqrt(2)
                if hypot(a,b)>3.996:
                    continue
                h = .071*(hypot(a,b)/4)**2
                start = len(verts)
                for k,(r,z) in enumerate(((.371,1.251),(.329,1.389+h),(.208,1.482+h),(.083,1.527+h))):
                    verts.extend((a+u,b+v,z) for u,v in oval(r,n=4))
                    if k:
                        for l in range(4):
                            a1 = start+(k-1)*4+l
                            a2 = start+(k-1)*4+(l+1)%4
                            faces.append((a1,a2,a2+4,a1+4))
                faces.append(tuple(range(start+12,start+16)))
        m.mesh("Analog  |  diamond lattice",verts,faces,31,angle=36)


def utility(m,deck):
    cx,cy = 10.93,-21.24
    carve(deck,m.disc("Utility socket",cx,cy,-1.1,1.1,9.071,None,n=112))
    m.disc("Functions  |  pocket",cx,cy,-.66,-.21,9.104,7,n=96)
    m.spin("Functions  |  scoop",cx,cy,[(7.737,-.276),(9.144,-.28),(9.144,.448),(9.011,.435),
           (8.694,.353),(8.41,.212),(7.922,-.11),(7.737,-.16)],37,112)
    m.disc("Functions  |  inset",cx,cy,-.26,.044,7.766,4,.141,100)
    for sign,name in ((1,'select'),(-1,'start')):
        shape = corners(arc(0,0,5.258,.127,pi-.127,36),.19,2)
        path = [(x,sign*y) for x,y in shape]
        m.solid(name+"  |  gasket",scalep(path,1.034),-.192,.067,7,.013,cx,cy)
        with m.joint(name.upper(),(cx,cy,0),group=name):
            m.loft(name+"  |  low profile key",[(z,scalep(path,k)) for z,k in
                   [(-.264,1.002),(.463,.998),(.611,.97),(.697,.934),(.742,.861)]],3)
            m.text(name.upper(),0,sign*2.42,.766,6.595 if sign>0 else 5.643,1.222,14)
    m.box('Microphone  |  gasket',0,-30.2,.391,.489,3.02,1.261,.584,7,.04)
    m.box('Microphone  |  felt',0,-30.2,.481,.502,2.791,.98,.407,6,.02)
    for row in range(3):
        for col in range(9-row%2):
            m.disc('Microphone  |  pinhole',(col-4+.5*(row%2))*.267,-30.2+(row-1)*.247,
                   .49,.51,.091,7,n=8)


def merged_socket(m,deck,x,y,side):
    # The narrow bridge between each large circular pad and the adjacent
    # smaller well rolls in towards the silver annulus. Shorten the outer
    # lip in this sector. Simply overlapping the two untrimmed grooves
    # would leave a crescent of plastic across the thumb pad and SELECT.
    dx,dy=(-11.07 if side<0 else 10.93)-x,(-21.25 if side<0 else -21.24)-y
    def profile(radius):
        points=[]
        for j in range(168):
            a=2*pi*j/168
            vx,vy=cos(a),sin(a)
            along=dx*vx+dy*vy
            chord=9.441**2-(dx*dx+dy*dy-along*along)
            limit=17.627
            if along>0 and chord>0:
                hit=along-sqrt(chord)
                limit=min(limit,hit)-max(0,.87-abs(limit-hit))**2/(4*.87)
            r=radius-(17.82-limit)*max(0,radius-14.374)/(17.82-14.374)
            points.append((r*vx,r*vy))
        return points
    carve(deck,m.solid("Pad socket",profile(17.771),-1.15,1.5,None,x=x,y=y))
    m.disc("Pad  |  floor",x,y,-.543,-.231,14.557,4,n=120)
    sections=[(14.374,-.283),(17.82,-.283),(17.82,.45),(17.63,.444),
              (17.378,.42),(16.991,.364),(16.552,.272),(15.661,.049),
              (15.049,-.083),(14.57,-.142),(14.374,-.181)]
    m.hoop("Pad  |  radiused dish",x,y,[(z,profile(r)) for r,z in sections],37)


def make_controls(m):
    m.section("02  |  Satin control deck")
    from geometry import perimeter
    deck = m.loft("Deck  |  recessed key plate",[
        (-.494,perimeter(61.932,33.562,48.06,1.844)),
        (.067,perimeter(61.97,33.61,48.06,1.859)),
        (.253,perimeter(61.87,33.498,48.06,1.883)),
        (.395,perimeter(61.70,33.339,48.06,1.941)),
        (.45,perimeter(61.489,33.198,48.06,2.15))],37)
    for side in (-1,1):
        x,y = side*35.08,KEY_Y
        merged_socket(m,deck,x,y,side)
        m.spin("Pad  |  silver annulus",x,y,[(12.39,-.245),(14.54,-.245),(14.54,-.15),
               (14.476,-.097),(12.477,-.108),(12.39,-.157)],10,144)
        m.band("Pad  |  inner reveal",x,y,-.256,-.166,12.306,12.417,7,n=120)
        if side < 0:
            direction_pad(m,x,y)
        else:
            action_pad(m,x,y)
    analog(m,deck)
    utility(m,deck)
    smooth(deck)
    for p in deck.data.polygons:
        if abs(p.normal.z)>.99999:
            p.use_smooth=False
