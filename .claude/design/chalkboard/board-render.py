import bpy, math, random
from mathutils import Vector
from pathlib import Path

import sys
ROOT = Path(__file__).resolve().parents[3]
SLATE = ROOT / 'apps/web/src/entities/intro-theme/chalkboard/board.webp'
ARGS = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
OUTPUT = Path(ARGS[0]).resolve() if ARGS else Path('/tmp/nataskium-chalkboard-render')
OUTPUT.mkdir(parents=True, exist_ok=True)
scene=bpy.context.scene
# Linearised natural material colors; neutral classroom finishes.
def lin(v): return v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4
def rgb(hex_):
    hex_=hex_.strip('#'); return tuple(lin(int(hex_[i:i+2],16)/255) for i in (0,2,4))+(1,)
def material(name,color,rough=.7):
    m=bpy.data.materials.new(name);m.use_nodes=True
    bs=m.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=rgb(color);bs.inputs['Roughness'].default_value=rough
    return m,bs

def textured_wood(name, axis):
    m,bs=material(name,'946b46',.55)
    nt=m.node_tree; nodes=nt.nodes; links=nt.links
    tc=nodes.new('ShaderNodeTexCoord'); map_=nodes.new('ShaderNodeMapping'); links.new(tc.outputs['Generated'],map_.inputs['Vector'])
    map_.inputs['Scale'].default_value=(2.8,13,35) if axis=='long' else (28,13,2.8)
    tex=nodes.new('ShaderNodeTexNoise');tex.inputs['Scale'].default_value=3.0;tex.inputs['Detail'].default_value=3.1;tex.inputs['Roughness'].default_value=.65
    links.new(map_.outputs['Vector'],tex.inputs['Vector'])
    ramp=nodes.new('ShaderNodeValToRGB'); r=ramp.color_ramp;r.elements.remove(r.elements[1]);r.elements[0].position=.16;r.elements[0].color=rgb('6b492f')
    for pos,col in [(.37,'805739'),(.52,'9b714c'),(.67,'b48a61'),(.87,'c0956d')]:r.elements.new(pos).color=rgb(col)
    links.new(tex.outputs['Fac'],ramp.inputs['Fac']);links.new(ramp.outputs['Color'],bs.inputs['Base Color'])
    bump=nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.14;bump.inputs['Distance'].default_value=.013
    links.new(tex.outputs['Fac'],bump.inputs['Height']);links.new(bump.outputs['Normal'],bs.inputs['Normal'])
    bs.inputs['Specular IOR Level'].default_value=.32
    return m


# name, pixel dimensions, slate width/height, rail width, model depth scale, camera position relative to slate centre
PRESETS = [
    ('board-wide', (1440,810), 5.52,2.88,.088,1.,(.51,-9.45,.51)),
    ('board-tablet', (1080,810), 3.90,2.88,.065,.75,(.26,-6.50,.34)),
    ('board-tablet-portrait', (900,1200), 2.18,2.88,.045,.58,(.07,-3.65,.21)),
    ('board-phone', (540,1170), 1.41,3.00,.032,.38,(.018,-2.35,.12)),
]

def render(preset_name,resolution,w,h,t,d,camera):
    bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
    wood_h=textured_wood('Warm oak — horizontal grain','long');wood_v=textured_wood('Warm oak — upright grain','vertical')
    wall,bs=material('Warm pale classroom plaster','c6c1b6',.91)
    nt=wall.node_tree; n=nt.nodes;l=nt.links;noise=n.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=145;noise.inputs['Detail'].default_value=2
    bump=n.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.15;bump.inputs['Distance'].default_value=.013;l.new(noise.outputs['Fac'],bump.inputs['Height']);l.new(bump.outputs['Normal'],bs.inputs['Normal'])

    chalkmat,bs=material('Matte broken white chalk','ede8dc',.83)
    nt=chalkmat.node_tree; n=nt.nodes;l=nt.links;noise=n.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=80;noise.inputs['Detail'].default_value=2
    bump=n.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.34;bump.inputs['Distance'].default_value=.005;l.new(noise.outputs['Fac'],bump.inputs['Height']);l.new(bump.outputs['Normal'],bs.inputs['Normal'])

    def bevel_obj(ob,bevel,segments=3):
        if bevel:
            m=ob.modifiers.new('Soft physical edges','BEVEL');m.width=bevel;m.segments=segments
            m=ob.modifiers.new('Weighted normals','WEIGHTED_NORMAL');m.keep_sharp=True

    def cube(name,loc,dimensions,mat,bevel=.004):
        bpy.ops.mesh.primitive_cube_add(size=1,location=loc);ob=bpy.context.object;ob.name=name;ob.dimensions=dimensions
        bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);ob.data.materials.append(mat);bevel_obj(ob,bevel)
        return ob

    # Physical wall and a recessed, thick slate board mounted on it.
    zc=1.60; x=w/2; z=h/2; sx=w/5.52
    cube('Plaster wall',(0,.245*d,zc),(12,.25*d,7),wall,.001)
    back,bs=material('Dark board backing','233b30',.86)
    cube('Board slab',(0,.008*d,zc),(w+.07*d,.175*d,h+.07*d),back,.012*d)

    # Board plane. Chalk drawing is physically embedded in the matte surface, not floating emissive shapes.
    board,bs=material('Scanned green slate','28443a',.84);nt=board.node_tree;n=nt.nodes;l=nt.links
    im=n.new('ShaderNodeTexImage');im.image=bpy.data.images.load(str(SLATE),check_existing=True);im.interpolation='Linear';im.extension='EXTEND';im.image.colorspace_settings.name='sRGB'
    l.new(im.outputs['Color'],bs.inputs['Base Color']);bs.inputs['Specular IOR Level'].default_value=.18
    # Mild diffuse compensation maintains the green in physically lit midtones.
    l.new(im.outputs['Color'],bs.inputs['Emission Color']);bs.inputs['Emission Strength'].default_value=.065
    noise=n.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=145;noise.inputs['Detail'].default_value=2.6
    bump=n.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.10;bump.inputs['Distance'].default_value=.006;l.new(noise.outputs['Fac'],bump.inputs['Height']);l.new(bump.outputs['Normal'],bs.inputs['Normal'])
    mesh=bpy.data.meshes.new('Slate surface geometry');mesh.from_pydata([(-x,-.085*d,zc-z),(x,-.085*d,zc-z),(x,-.085*d,zc+z),(-x,-.085*d,zc+z)],[],[(0,1,2,3)]);mesh.update()
    uv=mesh.uv_layers.new(name='SurfaceUV')
    # Centre-fit the original slate without stretching its physical grain.
    source_ratio=1536/1024; slate_ratio=w/h
    span_u=min(1.,slate_ratio/source_ratio); span_v=min(1.,source_ratio/slate_ratio)
    u0=(1-span_u)/2; v0=(1-span_v)/2
    coords=[(u0,v0),(u0+span_u,v0),(u0+span_u,v0+span_v),(u0,v0+span_v)]
    for j,li in enumerate(mesh.polygons[0].loop_indices):uv.data[li].uv=coords[j]
    ob=bpy.data.objects.new('Slate — aged green surface',mesh);scene.collection.objects.link(ob);ob.data.materials.append(board)

    # Oak mitered rails. The inset plane is slightly behind the frame to produce a real contact shadow.
    # Join the mitered frame into one watertight extrusion before beveling. The four
    # differently oriented oak materials retain plausible grain at the miter joints.
    outer=[(-x-t,-z-t),(x+t,-z-t),(x+t,z+t),(-x-t,z+t)]
    inner=[(-x,-z),(x,-z),(x,z),(-x,z)]
    verts=[(px,y,pz+zc) for y in (-.166*d,.118*d) for px,pz in outer+inner]
    faces=[]; mats=[]
    for i in range(4):
        j=(i+1)%4; mi=i%2
        for f in [(i,j,4+j,4+i),(8+j,8+i,12+i,12+j),(j,i,8+i,8+j),(4+i,4+j,12+j,12+i)]:
            faces.append(f);mats.append(mi)
    mesh=bpy.data.meshes.new('Joined oak frame mesh');mesh.from_pydata(verts,[],faces);mesh.update()
    ob=bpy.data.objects.new('Oak frame — mitered, solid',mesh);scene.collection.objects.link(ob);ob.data.materials.append(wood_h);ob.data.materials.append(wood_v)
    for face,ix in zip(mesh.polygons,mats):face.material_index=ix
    bevel_obj(ob,.011*d,4)
    # A thin dark recessed edge seam frames the slate, below the wooden edge.
    seam,bs=material('Recess shadow lining','36432c',.85)
    for name,loc,dim in [('Upper',(0,-.091*d,zc+z),(w,.014*d,.013*d)),('Lower',(0,-.091*d,zc-z),(w,.014*d,.013*d)),('Left',(-x,-.091*d,zc),(.013*d,.014*d,h)),('Right',(x,-.091*d,zc),(.013*d,.014*d,h))]: cube(name+' slate seam',loc,dim,seam,.002*d)

    # Wooden chalk ledge with a raised front lip. Two worn chalk sticks rest on it.
    tray_z=zc-z-t-.022*d
    cube('Chalk tray shelf',(0,-.205*d,tray_z),(4.30*sx,.31*d,.069*d),wood_h,.012*d)
    cube('Chalk tray front lip',(0,-.357*d,tray_z+.025*d),(4.30*sx,.039*d,.08*d),wood_h,.008*d)
    for xside in [-2.13*sx,2.13*sx]:cube('Tray end wall',(xside,-.205*d,tray_z+.022*d),(.041*d,.31*d,.075*d),wood_v,.007*d)

    def chalk(name,center,length,angle,radius):
        rng=random.Random(133+len(name));ends=(-length/2,length/2);N=24
        verts=[]
        for i,end in enumerate(ends):
            for k in range(N):
                a=2*math.pi*k/N; rr=radius*rng.uniform(.94,1.03)
                local=Vector((end+rng.uniform(-.0038,.0038),rr*math.cos(a),rr*math.sin(a)))
                local.rotate(__import__('mathutils').Matrix.Rotation(angle,3,'Z'));verts.append(tuple(Vector(center)+local))
        faces=[tuple(reversed(range(N))),tuple(range(N,2*N))]+[(i,(i+1)%N,(i+1)%N+N,i+N) for i in range(N)]
        mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update();ob=bpy.data.objects.new(name,mesh);scene.collection.objects.link(ob);ob.data.materials.append(chalkmat);bevel_obj(ob,.004,3)
    chalk('Chalk stick',(-.48*sx,-.205*d,tray_z+.064*d),.25*d,-.11,.031*d)
    chalk('Chalk stub',(.29*sx,-.218*d,tray_z+.060*d),.17*d,.23,.028*d)

    # Studio/daylight simulation of a classroom window, no visible lamps or props.
    def area(name,pos,target,energy,color,sizex,sizey):
        data=bpy.data.lights.new(name,'AREA');data.energy=energy;data.color=color;data.shape='RECTANGLE';data.size=sizex;data.size_y=sizey
        ob=bpy.data.objects.new(name,data);scene.collection.objects.link(ob);ob.location=pos;ob.rotation_euler=(Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler();return ob
    area('Large window daylight',(-3.9,-4.3,4.6),(0,0,zc),620,(1.0,.95,.87),4.4,3.8)
    area('Soft room bounce',(3.5,-4.2,2.4),(0,0,zc),190,(.84,.93,1.0),5.0,4.2)
    world=scene.world or bpy.data.worlds.new('Classroom ambient');scene.world=world;world.use_nodes=True
    world.node_tree.nodes.get('Background').inputs[0].default_value=(.24,.27,.25,1);world.node_tree.nodes.get('Background').inputs[1].default_value=.35

    # Almost frontal three-quarter view: sufficient perspective to see the physical ledge and thickness.
    camdata=bpy.data.cameras.new('Camera');cam=bpy.data.objects.new('Camera',camdata);scene.collection.objects.link(cam);scene.camera=cam
    cam.location=(camera[0],camera[1],zc+camera[2]);cam.rotation_euler=(Vector((0,-.02,zc-.025))-cam.location).to_track_quat('-Z','Y').to_euler();camdata.lens=55 if preset_name=='board-wide' else 53;camdata.sensor_width=36;camdata.sensor_fit='HORIZONTAL'
    camdata.dof.use_dof=False
    scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=32;scene.cycles.use_denoising=True;scene.cycles.max_bounces=5
    scene.render.resolution_x=resolution[0];scene.render.resolution_y=resolution[1];scene.render.resolution_percentage=100
    scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast';scene.view_settings.exposure=.13
    scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGB';scene.render.filepath=str(OUTPUT/(preset_name+'.png'))
    bpy.ops.render.render(write_still=True)

for preset in PRESETS:
    render(*preset)
