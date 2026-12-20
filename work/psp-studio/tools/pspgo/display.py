"""Moving display, speakers, PS key, recessed runners and identification plate."""
from math import pi, cos, sin
from geometry import perimeter, rounded, arc, oval, corners, scalep, carve, smooth, edge

LCD = (84.,47.6,0.,2.8,8.26)
SLIDE = 35.


def home(m, bezel):
    # The straight edge of this half key follows the tangent of the housing.
    cx,cy = -54.3,-14.5
    shape = scalep(corners(arc(0,0,4.891,-pi/2-.05,pi/2+.05,45),.32,3),1,-1.166,.02,.369)
    with m.joint("PS  |  fixed surround",(cx,cy,0)):
        carve(bezel,m.solid("PS bore",scalep(shape,1.099),6.88,9.3,None))
        m.solid("PS  |  shadow line",scalep(shape,1.093),6.956,8.063,7,.068)
        m.hoop("PS  |  bevel",0,0,[(8.004,scalep(shape,1.036)),(8.004,scalep(shape,1.095)),
               (8.151,scalep(shape,1.073)),(8.135,scalep(shape,1.036))],5)
    with m.joint("PS  |  home button",(cx,cy,0),group='ps'):
        m.loft("PS  |  moulded key",[(z,scalep(shape,k)) for z,k in
               [(7.113,1.002),(8.036,1),(8.126,.977),(8.181,.938),(8.202,.894)]],3)
        m.mark("PlayStation  |  PS button",'PlayStation_logo',1.014,.071,8.218,3.812,14)
        m.loft("PS  |  gloss",[(z,scalep(shape,k)) for z,k in
               [(8.235,.968),(8.281,.931),(8.308,.868),(8.342,.581),(8.351,.212)]],28)


def speakers(m,bezel):
    for side,name in ((-1,'L'),(1,'R')):
        for i in range(4):
            x = side*51.91 + 1.677*cos(i*pi/2)
            y = 11.206 + 1.677*sin(i*pi/2)
            carve(bezel,m.disc("Speaker bore",x,y,6.81,8.91,.938,None,n=40))
            m.spin("Speaker "+name+"  |  funnel",x,y,[(.692,7.183),(.948,7.183),(.948,8.198),
                   (.878,8.182),(.828,8.136),(.762,8.015),(.698,7.643)],1,44)
            m.disc("Speaker "+name+"  |  black acoustic cloth",x,y,6.972,7.198,.793,7,n=36)
            # Mesh under the four round perforations.
            for j in range(-3,4):
                length = (.735**2-(.19*j)**2)**.5
                m.stroke("Speaker "+name+"  |  weave",[(x-length,y+.19*j),(x+length,y+.19*j)],
                         7.22,.027,6,res=0)
                m.stroke("Speaker "+name+"  |  weave",[(x+.19*j,y-length),(x+.19*j,y+length)],
                         7.235,.023,6,res=0)

        led = 'Bluetooth' if side>0 else 'Wireless'
        x,y=53.635*side,19.331
        carve(bezel,m.box("Lamp pocket",x,y,7.58,8.55,2.867,1.884,.884,None))
        m.box(led+'  |  light pipe surround',x,y,7.682,8.133,2.841,1.878,.876,5,.055)
        m.box(led+'  |  light pipe',x,y,8.042,8.194,2.521,1.539,.734,19,.065)
        m.box(led+'  |  clear lens',x,y,8.189,8.257,2.476,1.496,.729,28,.027)

    x,y,z = -51.446,18.493,8.236
    m.box('Wireless  |  origin',x,y,8.199,8.244,.556,.556,.057,14)
    for r in (.858,1.361,1.854):
        m.stroke("Wireless  |  signal",arc(x,y,r,.035,pi/2-.035,16),z,.115,14)
    x,y = 50.509,19.363
    m.solid('Bluetooth  |  field',oval(1.063,1.418,48),8.201,8.232,14,x=x,y=y)
    mark = [(-.442,.559),(.506,-.433),(0,-.936),(0,.936),(.506,.433),(-.442,-.56)]
    # The mark is a knockout in the printed ellipse and follows the shell colour.
    m.stroke('Bluetooth  |  rune',scalep(mark,x=x,y=y),8.259,.091,1)


def fascia(m):
    m.section("07  |  Sliding fascia, loudspeakers and PS",True)
    bezel = m.loft("Slide  |  bowed front panel",[(z,perimeter(x,y,rad,r)) for z,x,y,rad,r in [
        (2.768,61.841,32.973,46.9,1.344), (3.101,62.041,33.202,46.9,1.313),
        (3.422,62.146,33.325,46.9,1.294), (5.302,62.15,33.32,46.9,1.296),
        (6.009,61.963,33.281,46.85,1.302), (6.581,61.641,33.024,46.82,1.356),
        (7.077,61.183,32.762,46.75,1.418), (7.526,60.476,32.475,46.68,1.512),
        (7.907,59.572,32.116,46.61,1.627), (8.078,58.613,31.938,46.57,1.737),
        (8.173,57.569,31.811,46.52,1.931), (8.2,56.672,31.721,46.49,2.156) ]],1)
    carve(bezel,m.box("Optical mask seat",0,.82,7.61,9.2,88.671,56.504,.89,None))
    speakers(m,bezel)
    home(m,bezel)
    edge(smooth(bezel,35),.037,3,53)
    m.box("Glass  |  seal",0,.82,7.666,8.191,88.604,56.467,.862,7,.082)
    m.box("Glass  |  polished edge",0,.82,8.026,8.225,88.401,56.235,.849,5,.089)
    m.box("Glass  |  black mask",0,.82,8.154,8.245,88.174,55.982,.741,23,.034)
    w,h,x,y,z=LCD
    screen = m.box("LCD  |  3.8 in  •  480 x 272",x,y,z-.023,z,w,h,.286,26,.006)
    screen['Web'] = "Exclude material 26. Studio supplies the live LCD."
    m.mark("SONY  |  fascia",'Sony_logo',0,30.648,8.22,13.28)
    m.mark("PSP  |  glass transfer",'PSP_Logo',0,-24.121,8.271,19.188,40)


def plate(m):
    m.section("08  |  Carriage, runners and label",True)
    with m.joint('Slide  |  reverse face',rot=(0,pi,0)):
        m.loft("Slide  |  perimeter seal",[(z,perimeter(x,y,46.86,1.34)) for z,x,y in [
            (-3.198,62.097,33.212),(-2.798,62.089,33.216),(-2.458,61.899,33.098),
            (-2.127,61.475,32.752),(-2.023,60.917,32.518)]],7)
        tray = m.loft("Slide  |  aluminium shield",[(z,perimeter(x,y,46.34,1.43)) for z,x,y in [
            (-2.167,61.419,32.674),(-1.993,61.152,32.507),(-1.915,60.856,32.296)]],8)
        m.box("Slide  |  stiffener",0,1.86,-2.13,-1.838,88.296,59.643,.773,8,.121)
        for side in (-1,1):
            # The guide shoe remains hidden in both poses. Its slot extends
            # beyond the 35 mm travel and terminates under the top screws.
            x = side*44.536
            m.box("Slide  |  runner shadow",x,-.282,-1.94,-1.808,.922,59.732,.272,11,.038)
            m.box("Slide  |  steel rail",x,-.282,-1.879,-1.761,.472,59.391,.193,9,.047)
            m.box("Slide  |  stop",x,30.408,-1.915,-1.742,.941,1.101,.241,11,.049)
        for i,(x,y) in enumerate([(-48.56,25.065),(48.56,25.065),(-36.51,27.767),
                                  (0,27.767),(36.51,27.767),(-48.56,-25.065),(48.56,-25.065)]):
            if abs(x)>40:
                carve(tray,m.disc("Slide  |  screw socket",x,y,-2.52,-1.66,1.664,None,n=40))
            m.screw(x,y,-1.76,1.287 if abs(x)>40 else 1.172,.39+i*.78)
        m.box("Slide  |  label border",0,13.044,-1.902,-1.794,81.378,22.481,2.966,9,.04)
        m.box("Slide  |  product plate",0,13.044,-1.808,-1.755,79.819,21.495,2.446,24,.022)
        m.mark('SONY  |  product plate','Sony_logo',-30.715,21.537,-1.727,11.723,25)
        m.text('PSP-N1000',-17.989,21.484,-1.723,10.582,1.366,25)
        m.text('PSP (PlayStation Portable) go',15.509,21.456,-1.723,31.178,1.361,25)
        m.box('Plate  |  keyline',0,20.302,-1.762,-1.727,75.20,.103,.018,12)
        m.text('DC 5V    1.5A',-30.356,18.389,-1.723,13.152,1.179,25)
        m.text('Sony Computer Entertainment Inc.',-19.712,15.936,-1.723,34.128,1.304,25)
        m.text('MODEL   PSP-N1000     16 GB',-21.522,13.422,-1.723,30.316,1.164,25)
        # The same model number applies to both retail colours in the studio.
        m.text('PSP-N1000',19.715,16.127,-1.723,15.094,1.848,25)
        # The bars are decorative and intentionally carry no actual serial.
        m.box('Plate  |  barcode substrate',16.195,8.058,-1.755,-1.716,42.478,6.018,.116,24)
        a=-2.04
        bars,faces=[],[]
        i=1
        while a<34.65:
            w = .149 + .071*((i*7+i//3)%5)
            p=len(bars)
            bars.extend([(a,7.524,-1.691),(a+w,7.524,-1.691),(a+w,10.231,-1.691),(a,10.231,-1.691)])
            faces.append((p,p+1,p+2,p+3))
            a+=w+.137+.058*((i*11+i//5)%4)
            i+=1
        m.mesh('Plate  |  decorative bars',bars,faces,25,angle=0)
        m.text('MODEL-STUDY-PSP-N1000',16.198,6.394,-1.688,29.198,1.066,25)
    m.section("09  |  Fixed slide guides")
    for side in (-1,1):
        x=side*44.536
        m.box("Carrier  |  anchor",x,15.014,.37,.842,4.033,10.207,.682,6,.111)
        m.box("Carrier  |  shoe",x,15.014,.831,1.691,2.652,9.871,.608,11,.108)
        for k in (-1,1):
            m.box("Carrier  |  guide lip",x+k*.575,15.014,1.46,1.809,.484,8.962,.199,9,.064)
