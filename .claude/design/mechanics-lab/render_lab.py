from pathlib import Path
OUTPUT_DIR = Path(__file__).resolve().parent
import bpy, math, mathutils, random
from mathutils import Vector
from math import pi
random.seed(43)
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=16; scene.cycles.use_denoising=True
scene.cycles.max_bounces=5;scene.cycles.diffuse_bounces=3;scene.cycles.glossy_bounces=3
scene.cycles.transparent_max_bounces=3
try:
 pref=bpy.context.preferences.addons['cycles'].preferences;pref.compute_device_type='METAL';pref.get_devices()
 gpu=False
 for dev in pref.devices:
  dev.use = dev.type=='METAL'
  gpu |= dev.use
 if gpu:scene.cycles.device='GPU'
except Exception:pass
scene.render.resolution_x=1440; scene.render.resolution_y=810; scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG';scene.render.filepath=str(OUTPUT_DIR / 'lab-cycle.png')
scene.world.use_nodes=True
scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.24,.27,.31,1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value=.22
scene.view_settings.view_transform='AgX'; scene.view_settings.look='AgX - Medium High Contrast';scene.view_settings.exposure=-.55
def material(name,color,rough=.45,metal=0, grain=0, wood=False, emission=0):
 m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal
 if grain or wood:
  nt=m.node_tree;n=nt.nodes; l=nt.links
  tex=n.new('ShaderNodeTexNoise');tex.inputs['Scale'].default_value=26 if wood else 78;tex.inputs['Detail'].default_value=3;tex.inputs['Roughness'].default_value=.7
  coord=n.new('ShaderNodeTexCoord');mapping=n.new('ShaderNodeVectorMath');mapping.operation='MULTIPLY';mapping.inputs[1].default_value=(.15,10,10) if wood else (1,1,1);l.new(coord.outputs['Generated'],mapping.inputs[0]);l.new(mapping.outputs[0],tex.inputs['Vector']);r=n.new('ShaderNodeValToRGB');r.color_ramp.elements[0].position=.16;r.color_ramp.elements[0].color=(*[x*.74 for x in color],1);r.color_ramp.elements[1].position=.8;r.color_ramp.elements[1].color=(*[min(1,x*1.27) for x in color],1);l.new(tex.outputs['Fac'],r.inputs[0]);l.new(r.outputs['Color'],p.inputs['Base Color']);b=n.new('ShaderNodeBump');b.inputs['Strength'].default_value=.15 if wood else grain;b.inputs['Distance'].default_value=.017 if wood else .006;l.new(tex.outputs['Fac'],b.inputs['Height']);l.new(b.outputs['Normal'],p.inputs['Normal'])
 if emission:p.inputs['Emission Color'].default_value=(*color,1);p.inputs['Emission Strength'].default_value=emission
 return m
wall=material('Slate plaster',(.072,.081,.090),.83,grain=.075)
wood=material('Oiled walnut',(.20,.12,.067),.48,wood=True)
steel=material('Dark nickel',(.15,.16,.17),.30,.76,grain=.10)
alum=material('Satin aluminum',(.42,.44,.46),.30,.76,grain=.11)
bodymat=material('Graphite powdercoat',(.045,.054,.06),.5,grain=.11)
instrument=material('Metal instrument enclosure',(.26,.29,.29),.43,.30,grain=.13)
panel=material('Black control panel',(.05,.057,.06),.44,grain=.08)
pl=material('Cream painted metal',(.39,.39,.33),.47,.12,grain=.12)
rub=material('Black rubber',(.013,.015,.017),.73,grain=.16)
knobmat=material('Phenolic knob',(.06,.064,.067),.36,grain=.10)
glass=material('CRT tint',(.018,.056,.046),.29,.17)
green=material('Oscilloscope trace',(.09,.55,.31),.35,emission=.8)
green_dim=material('Screen grid',(.027,.058,.042),.6,emission=.04)
red=material('Red bakelite',(.32,.048,.025),.46,grain=.09)
brass=material('Brass',(.39,.20,.07),.38,.8)
white=material('Dial marker',(.62,.67,.67),.55)
warm=material('Warm indicator',(.7,.19,.035),.44,emission=1.1)

def cube(name,loc,dimensions,mat,bevel=.02):
 bpy.ops.mesh.primitive_cube_add(size=1,location=loc); o=bpy.context.object;o.name=name;o.dimensions=dimensions;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(mat)
 if bevel:
  mod=o.modifiers.new('Machined edges','BEVEL');mod.width=bevel;mod.segments=3;mod.limit_method='ANGLE';mod=o.modifiers.new('Corner normals','WEIGHTED_NORMAL')
 return o
def cyl(name,loc,radius,depth,mat,rot=(0,0,0),vertices=32):
 bpy.ops.mesh.primitive_cylinder_add(vertices=vertices,radius=radius,depth=depth,location=loc,rotation=rot);o=bpy.context.object;o.name=name;o.data.materials.append(mat)
 for p in o.data.polygons:p.use_smooth=True
 mod=o.modifiers.new('Edge round','BEVEL');mod.width=min(.012,radius*.14,depth*.13);mod.segments=2
 mod=o.modifiers.new('Corner normals','WEIGHTED_NORMAL')
 return o
def rod(a,b,r,mat):
 q=Vector(b)-Vector(a);o=cyl('Precision rod',(Vector(a)+Vector(b))*.5,r,q.length,mat,vertices=24);o.rotation_euler=q.to_track_quat('Z','Y').to_euler();return o
def curve(name,pts,mat,r=.007):
 data=bpy.data.curves.new(name,'CURVE');data.dimensions='3D';data.resolution_u=12;data.bevel_depth=r;data.bevel_resolution=2
 s=data.splines.new('POLY');s.points.add(len(pts)-1)
 for p,v in zip(s.points,pts):p.co=(*v,1)
 o=bpy.data.objects.new(name,data);scene.collection.objects.link(o);o.data.materials.append(mat);return o
front=(pi/2,0,0)
def knob(x,y,z,r=.06,mat=knobmat):
 cyl('Knurled dial',(x,y-.025,z),r,.05,mat,front)
 cyl('Machined rim',(x,y-.052,z),r*.85,.012,steel,front)
 # Slightly raised radial indicator; not text.
 cube('Pointer',(x,y-.065,z+r*.42),(.008,.006,r*.35),white,.002)
 for i in range(9):
  a=(i/8-.5)*4.6
  curve('Dial graduation',[(x+math.sin(a)*r*1.25,y+.005,z+math.cos(a)*r*1.25),(x+math.sin(a)*r*1.41,y+.005,z+math.cos(a)*r*1.41)],white,.0017)
def socket(x,y,z,r=.035,mat=red):
 cyl('Test terminal',(x,y-.02,z),r,.04,mat,front)
 cyl('Jack opening',(x,y-.045,z),r*.45,.012,rub,front)
def vent(x,y,z,w=.16):
 cube('Vent',(x,y-.006,z),(w,.012,.014),rub,.003)
def enclosure(x,y,z,w,h,d,mat=instrument):
 cube('Instrument chassis',(x,y,z+h/2),(w,d,h),mat,.035)
 fy=y-d/2
 for dx in [-w*.42,w*.42]:
  for dz in [h*.12,h*.88]:
   cyl('Countersunk screw',(x+dx,fy-.03,z+dz),.018,.016,alum,front,vertices=12)
 for i in range(5):cube('Heat vent',(x+w*.21,y+(i-2)*d*.095,z+h+.001),(w*.23,d*.035,.007),rub,.002)
 cube('Inset front panel',(x,fy-.008,z+h/2),(w-.06,.027,h-.06),panel,.016)
 for dx in [-w*.40,w*.40]:
  cube('Rubber isolation feet',(x+dx,y-.18,z-.02),(.13,.25,.04),rub,.012)
 return fy-.03
def osc(x,y,z):
 w=1.55;h=.85;fy=enclosure(x,y,z,w,h,.65)
 sx=x-.29;sz=z+.44
 cube('Recessed screen surround',(sx,fy-.015,sz),(.88,.04,.62),rub,.065)
 cube('Deep green CRT face',(sx,fy-.039,sz),(.76,.035,.49),glass,.042)
 for i in range(-4,5):curve('Graticule',[(sx+i*.076,fy-.06,sz-.214),(sx+i*.076,fy-.06,sz+.214)],green_dim,.0018)
 for i in range(-2,3):curve('Graticule',[(sx-.331,fy-.06,sz+i*.08),(sx+.331,fy-.06,sz+i*.08)],green_dim,.0018)
 curve('Waveform',[(sx+(.66*j/100)-.33,fy-.064,sz+.112*math.sin(4*pi*j/100+.2)) for j in range(101)],green,.009)
 for zz in [z+.70,z+.52,z+.33,z+.16]:
  knob(x+.30,fy,zz,.059);knob(x+.52,fy,zz,.047)
 for xx in [x-.57,x-.40,x-.23]:socket(xx,fy,z+.075,.025,steel)
 cyl('Status light',(x+.66,fy-.03,z+.12),.018,.025,green,front)
def power(x,y,z):
 fy=enclosure(x,y,z,.95,.56,.52,pl)
 for dx in [-.24,.16]:
  cube('Meter inset',(x+dx,fy-.011,z+.38),(.33,.03,.20),rub,.018)
  cube('Meter amber display',(x+dx,fy-.03,z+.38),(.27,.018,.14),glass,.008)
  for i in range(3):cube('LED segment',(x+dx+(i-1)*.063,fy-.042,z+.38),(.03,.006,.009),warm,.002)
 knob(x-.23,fy,z+.14,.077);knob(x+.025,fy,z+.14,.077)
 socket(x+.26,fy,z+.13,.038,red);socket(x+.37,fy,z+.13,.038,rub)
def meter(x,y,z):
 fy=enclosure(x,y,z,.51,.51,.29,bodymat)
 cube('Analog meter window',(x,fy-.012,z+.33),(.37,.021,.22),pl,.02)
 for i in range(13):
  a=(i/12-.5)*1.8
  p=(x+math.sin(a)*.16,fy-.033,z+.242+math.cos(a)*.16)
  q=(x+math.sin(a)*.145,fy-.033,z+.242+math.cos(a)*.145)
  curve('Index tick',[p,q],bodymat,.003)
 curve('Needle',[(x,fy-.04,z+.24),(x+.065,fy-.04,z+.385)],red,.005)
 knob(x-.11,fy,z+.115,.048);socket(x+.1,fy,z+.11,.027,red)
# Back wall no windows and no cupboards. Rear bench occupies only the bottom of backdrop.
cube('Plaster laboratory wall',(0,1.27,2.8),(13,.18,6.1),wall,.0)
cube('Back bench', (0,.25,.91),(11,.86,.10),wood,.035)
cube('Bench steel rail',(0,-.16,.83),(11,.10,.10),bodymat,.012)
for x in [-4.7,-1.7,1.6,4.7]:
 cube('Bench legs',(x,.19,.45),(.12,.67,.83),bodymat,.014)
# Open shelf, black steel brackets cast depth and subtle shadow on wall. Asymmetrical sparse arrangement.
cube('Upper shelf',(-1.6,.64,2.62),(4.85,.56,.08),wood,.015)
cube('Lower shelf', (2.69,.67,2.36),(3.10,.52,.08),wood,.015)
for x,z in [(-3.65,2.57),(.42,2.57),(1.48,2.31),(3.95,2.31)]:
 cube('Shelf brace',(x,.83,z-.17),(.055,.36,.32),bodymat,.007)
 rod((x,.4,z-.04),(x,1.0,z-.30),.020,steel)
# Accessible vintage equipment with depth and tactile materials, no faux lettering.
osc(-2.2,.11,.99)
power(-.82,.19,.99)
meter(.02,.10,.99)
# Upper shelf: stacked signal generators, organized components, metal cases
for x,w,h in [(-2.75,.71,.44),(-1.94,.76,.34)]:
 fy=enclosure(x,.59,2.66,w,h,.38,pl)
 for j in range(5):vent(x-.11,fy,2.69+j*.042,w*.37)
 knob(x+.15,fy,2.66+h*.58,.06);socket(x+.15,fy,2.72,.025,steel)
for x,sz in [(-.74,.22),(-.39,.26),(-.04,.19)]:
 cube('Aged instrument case',(x,.59,2.66+sz/2),(sz,.32,sz),bodymat,.019)
 cube('Case aluminium strip',(x,.41,2.69),(sz*.7,.018,.028),alum,.004)
# Right bench: physical optical stands, clamps and an analogue apparatus.
for x,h in [(1.26,.94),(2.07,1.32),(2.89,1.0)]:
 cube('Cast optical rail base',(x,.18,1.01),(.40,.34,.12),bodymat,.033)
 rod((x,.18,1.07),(x,.18,1.07+h),.027,alum)
 cyl('Knurled clamp',(x,.18,1.07+h*.72),.064,.14,steel,vertices=12)
 rod((x,.18,1.07+h*.72),(x+.21,.18,1.07+h*.72),.025,steel)
 cyl('Adjustment head',(x+.22,.18,1.07+h*.72),.052,.07,knobmat,(0,pi/2,0),12)
# Compact optical element on a stand, visually secondary.
cyl('Optical cell',(1.26,.17,1.88),.17,.085,bodymat,front)
cyl('Lens surface',(1.26,.112,1.88),.13,.027,glass,front)
# Shelved lab objects: silhouettes of meters / coils / precision box, not clutter.
for xx in [2.03,2.60,3.17]:
 cyl('Coil housing',(xx,.65,2.47),.13,.16,bodymat,front)
 for j in range(3):
  cyl('Copper winding',(xx,.65,2.47),.119-j*.017,.171+j*.006,brass,front)
 cube('Coil mounting plate',(xx,.64,2.405),(.35,.29,.045),steel,.006)
# Low profile service rail with industrial electrical outlets above rear worktop.
cube('Service conduit',(0,1.14,1.24),(10.8,.065,.09),steel,.012)
for x in [-3.35,.76,3.54]:
 cube('Power socket faceplate',(x,1.108,1.28),(.18,.032,.21),pl,.02)
 for dx in [-.04,.04]:cyl('Socket recess',(x+dx,1.083,1.28),.018,.014,rub,front,vertices=16)
# Optical accessories on the bench, loose brass specimen mounts.
for i,xx in enumerate([2.77,3.05,3.26]):
 cyl('Spare lens mount',(xx,-.13,1.006),.077-.014*i,.07,brass,vertices=24)
 cyl('Optical accessory',(xx,-.13,1.045),.039,.021,glass,vertices=24)
# More genuine physical lab features at the edge, with broad proportions.
cube('Compact equipment case',(4.42,.24,1.11),(.65,.48,.25),bodymat,.035)
rod((4.24,-.02,1.25),(4.57,-.02,1.25),.025,steel)
for i in range(5):vent(4.41,-.015,1.04+i*.028,.32)
# Electrical cables visible only near equipment, subtle drapes.
for i in range(3):
 x=-.34+i*.19
 pts=[]
 for j in range(32):
  t=j/31; pts.append((x+.22*math.sin(t*pi)+.43*t,-.22-.045*math.sin(pi*t),1.10-.13*math.sin(pi*t)))
 curve('Insulated test lead',pts,red if i==0 else rub,.013)
# Wall-side precision task light: dark articulated stem with lampshade, no window.
rod((4.04,.61,1.02),(4.04,.61,1.65),.027,steel)
rod((4.04,.61,1.65),(3.72,.45,2.18),.026,steel)
rod((3.72,.45,2.18),(3.43,.12,2.02),.026,steel)
cyl('Lamp joint',(3.72,.45,2.18),.05,.08,steel,front)
bpy.ops.mesh.primitive_cone_add(vertices=48,radius1=.23,radius2=.095,depth=.22,location=(3.43,.12,2.02))
bpy.context.object.name='Task lamp shade';bpy.context.object.data.materials.append(bodymat)
cyl('Warm reflector',(3.43,.12,1.904),.17,.012,white)
# Lit photographic appearance. Main diffuse daylight is off frame to the left.
def area(name,loc,target,power,color,size,shape='DISK',size_y=None):
 d=bpy.data.lights.new(name,'AREA');d.energy=power;d.color=color;d.shape=shape;d.size=size
 if size_y is not None:d.size_y=size_y
 o=bpy.data.objects.new(name,d);scene.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler();return o
area('Large skylight',(-4.4,-3.3,4.0),(-1.4,.7,1.7),690,(.76,.86,1),3.7,'RECTANGLE',2.4)
area('Soft camera fill',(1.5,-5.5,3.8),(0,.2,1.7),95,(.90,.92,1),5)
area('Ambient upper bounce',(1.3,-.6,5),(0,.75,2),100,(.88,.91,1),3.4)
area('Warm side accent',(4.2,-1.6,2.8),(2.2,.65,1.6),145,(1,.55,.27),2.5)
area('Task light pool',(3.43,.11,1.87),(3.55,.3,1),33,(1,.69,.36),.24)
# Head-on photograph, shallow but believable depth of field.
bpy.ops.object.camera_add(location=(0,-8.8,2.12));cam=bpy.context.object;cam.rotation_euler=(Vector((0,.7,2.12))-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.lens=38;cam.data.sensor_width=36
cam.data.dof.use_dof=True;cam.data.dof.focus_distance=5.8;cam.data.dof.aperture_fstop=.85
scene.camera=cam
# EEVEE consistent low-cost still. Shadows and ambient from light rather than screen effects.
try:scene.eevee.taa_render_samples=48
except Exception:pass
bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT_DIR / 'lab.blend'))
bpy.ops.render.render(write_still=True)
