"""Piano Black materials. The numeric prefix is the studio palette slot."""
import bpy


def linear(code):
    def srgb(x):
        return x/12.92 if x <= .04045 else ((x+.055)/1.055)**2.4
    return tuple(srgb(int(code[i:i+2],16)/255.) for i in (0,2,4))+(1,)


def make_palette():
    palette = {}
    def resin(index, name, rgb, rough=.3, metal=0, coat=0, gloss=.12, opacity=1, emission=0):
        c = linear(rgb)
        mat = bpy.data.materials.new('%02d  •  %s' % (index,name))
        mat.use_nodes = True
        mat.diffuse_color = (*c[:3], opacity)
        mat.roughness, mat.metallic = rough, metal
        shader = mat.node_tree.nodes.get('Principled BSDF')
        for key, val in (('Base Color', c),('Roughness',rough),('Metallic',metal),('Coat Weight',coat),
                         ('Coat Roughness',gloss),('Emission Color',c),('Emission Strength',emission),
                         ('Alpha',opacity),('Specular IOR Level',.39)):
            shader.inputs[key].default_value = val
        if opacity < 1:
            mat.surface_render_method = 'BLENDED'
            if hasattr(mat,'use_transparent_shadow'):
                mat.use_transparent_shadow=False
        palette[index] = mat
    resin(1,'Polished display surround','090c10',.185,.08,.50,.093)
    resin(2,'Rear injection moulding','080a0e',.203,.10,.47,.105)
    resin(3,'Gloss key barrel','0f1014',.20,.12,.52,.09)
    resin(4,'Control dish','131419',.32,.07,.16)
    resin(5,'Recess bevel','292e34',.243,.35,.22)
    resin(6,'ABS','181b20',.38,.04)
    resin(7,'Occlusion','030407',.68)
    resin(8,'Pearl surround','c6c8cc',.29,.51,.17)
    resin(9,'Polished chrome','e0e3e8',.176,.85,.26,.114)
    resin(10,'Silver pad rings','e5e5e4',.256,.47,.24,.132)
    resin(11,'Gunmetal','414853',.31,.64)
    resin(12,'Etched symbols','798593',.288,.28)
    resin(14,'Secondary legends','c2c7cc',.282,.17,.16,emission=.055)
    resin(19,'Smoked light pipes','3c4043',.135,.22,.36)
    resin(20,'Power light guide','394541',.135,.22,.36)
    resin(22,'Copper contacts','e7be65',.229,.76)
    resin(23,'LCD mask','090a0e',.149,.055,.17)
    resin(24,'Printed ID label','d8d9db',.44,.06)
    resin(25,'Product legend ink','303235',.43,.12)
    resin(26,'LCD  •  powered down','040609',.167,.022,.22)
    resin(27,'Silver transfer lettering','d7dde2',.238,.38,.32,.126,emission=.085)
    resin(28,'Polished clear key lenses','191d24',.104,.10,.36,.08,.17)
    resin(29,'Inset key carrier','0d1015',.218,.085,.29)
    resin(30,'Key symbols','d8dce0',.25,.24,.1,emission=.12)
    resin(31,'Waffle grip','212328',.47,.076)
    resin(37,'Satin sliding deck','191b20',.367,.11,.055,.28)
    resin(38,'Rear arc grips','111315',.493,.045,.1,.317)
    resin(39,'Trigger plating','b5b6b9',.19,.83,.27,.094)
    resin(40,'Silver on black glass','d7dde2',.238,.38,.32,.126,emission=.085)
    return palette
