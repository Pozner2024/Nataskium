import bpy, json, sys, math
import numpy as np
from mathutils import Matrix, Vector
a=sys.argv[sys.argv.index('--')+1:]
tag,W,H,SPP,out=a[0],int(a[1]),int(a[2]),int(a[3]),a[4]
D='/work/'
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene
rd=lambda n,t:np.fromfile(D+tag+'.'+n,dtype=t)
info=json.load(open(D+tag+'.json'))
pos=rd('pos','f4').reshape(-1,3);loc=rd('loc','f4').reshape(-1,3);col=rd('col','f4').reshape(-1,3);uv=rd('uv','f4').reshape(-1,2);mat=rd('mat','i4');tri=rd('tri','i4').reshape(-1,3)
IMG={}
def img(n,data=False):
    k=n
    if k not in IMG:
        i=bpy.data.images.load(D+'tex/'+n)
        if data:i.colorspace_settings.name='Non-Color'
        IMG[k]=i
    return IMG[k]
class M:
    def __init__(s,name):
        s.m=bpy.data.materials.new(name);s.m.use_nodes=True;s.t=s.m.node_tree;s.t.nodes.clear()
        s.out=s.n('ShaderNodeOutputMaterial')
    def n(s,t,**k):
        x=s.t.nodes.new(t)
        for q,v in k.items():setattr(x,q,v)
        return x
    def l(s,a,b):s.t.links.new(a,b)
    def color(s):
        x=s.n('ShaderNodeAttribute',attribute_name='tint');return x.outputs['Color']
    def geo(s,scale,attr='local'):
        x=s.n('ShaderNodeAttribute',attribute_name=attr);m=s.n('ShaderNodeMapping');m.inputs['Scale'].default_value=(scale,)*3 if not isinstance(scale,tuple) else scale;s.l(x.outputs['Vector'],m.inputs['Vector']);return m.outputs['Vector']
    def tex(s,n,vec,data=False,box=True):
        x=s.n('ShaderNodeTexImage');x.image=img(n,data)
        if box:x.projection='BOX';x.projection_blend=.25
        s.l(vec,x.inputs['Vector']);return x
    def noise(s,vec,scale,detail=4):
        x=s.n('ShaderNodeTexNoise');x.inputs['Scale'].default_value=scale;x.inputs['Detail'].default_value=detail;s.l(vec,x.inputs['Vector']);return x.outputs['Fac']
    def mul(s,a,b,f=1.):
        x=s.n('ShaderNodeMix',data_type='RGBA',blend_type='MULTIPLY');x.inputs[0].default_value=f;s.l(a,x.inputs[6]);s.l(b,x.inputs[7]);return x.outputs[2]
    def ramp(s,f,lo,hi):
        x=s.n('ShaderNodeMapRange');x.inputs['To Min'].default_value=lo;x.inputs['To Max'].default_value=hi;s.l(f,x.inputs['Value']);return x.outputs['Result']
    def bump(s,h,strength,dist):
        x=s.n('ShaderNodeBump');x.inputs['Strength'].default_value=strength;x.inputs['Distance'].default_value=dist;s.l(h,x.inputs['Height']);return x.outputs['Normal']
    def p(s,**k):
        b=s.n('ShaderNodeBsdfPrincipled')
        for q,v in k.items():
            i=b.inputs[q.replace('_',' ')]
            if hasattr(v,'is_output'):s.l(v,i)
            else:i.default_value=v
        s.l(b.outputs[0],s.out.inputs[0]);return b
def rgb(h):
    f=lambda c:(c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4)
    return tuple(f(((h>>k)&255)/255) for k in(16,8,0))+(1,)
def simple(name,rough,metal=0,coat=0,bumpS=0,**k):
    m=M(name);b=m.p(Base_Color=m.color(),Roughness=rough,Metallic=metal,Coat_Weight=coat,**k)
    if bumpS:m.l(m.bump(m.noise(m.geo(1.),9),bumpS,.05),b.inputs['Normal'])
    return m.m
def pbr(name,t,scale,tint=None,rs=(0,1),nb=.4,coat=0,attr='local'):
    m=M(name);v=m.geo(scale,attr);c=m.tex(t+'_diff.jpg',v).outputs['Color']
    if tint is not None:
        hs=m.n('ShaderNodeHueSaturation');hs.inputs['Saturation'].default_value=tint[0];hs.inputs['Value'].default_value=tint[1];m.l(c,hs.inputs['Color']);c=hs.outputs['Color']
        c=m.mul(c,m.color())
    r=m.ramp(m.tex(t+'_rough.jpg',v,True).outputs['Color'],*rs)
    h=m.tex(t+'_diff.jpg',v).outputs['Color']
    m.p(Base_Color=c,Roughness=r,Normal=m.bump(h,nb,.06),Coat_Weight=coat,Coat_Roughness=.12);return m.m
def wood():
    m=M('wood');v=m.geo(.18);t=m.tex('bark_willow_diff.jpg',v).outputs['Color']
    g=m.n('ShaderNodeGamma');g.inputs[1].default_value=.55;m.l(t,g.inputs[0])
    tn=m.n('ShaderNodeRGB');tn.outputs[0].default_value=(.62,.43,.33,1)
    m.p(Base_Color=m.mul(g.outputs[0],tn.outputs[0]),Roughness=m.ramp(m.tex('bark_willow_rough.jpg',v,True).outputs['Color'],.6,1.),Normal=m.bump(t,1.,.06));return m.m
def flip(m):
    u=m.n('ShaderNodeUVMap',uv_map='uv');return u.outputs['UV']
def botanical(leaf):
    m=M('leaf' if leaf else 'petal');t=m.n('ShaderNodeTexImage');t.image=img('petals.webp');m.l(flip(m),t.inputs['Vector'])
    c=m.mul(t.outputs['Color'],m.color())
    if leaf:
        hs=m.n('ShaderNodeHueSaturation');hs.inputs['Saturation'].default_value=.82;hs.inputs['Value'].default_value=.8;m.l(c,hs.inputs['Color']);c=hs.outputs['Color']
    v=m.geo(1.);bw=m.n('ShaderNodeRGBToBW');m.l(t.outputs['Color'],bw.inputs[0])
    nr=m.bump(bw.outputs[0],.35,.05)
    b=m.n('ShaderNodeBsdfPrincipled');m.l(c,b.inputs['Base Color']);b.inputs['Roughness'].default_value=.42 if leaf else .62;b.inputs['Specular IOR Level'].default_value=.45 if leaf else .25;m.l(nr,b.inputs['Normal'])
    if not leaf:b.inputs['Sheen Weight'].default_value=.12
    tr=m.n('ShaderNodeBsdfTranslucent');m.l(c,tr.inputs['Color']);m.l(nr,tr.inputs['Normal'])
    mx=m.n('ShaderNodeMixShader');mx.inputs[0].default_value=.38 if leaf else .48;m.l(b.outputs[0],mx.inputs[1]);m.l(tr.outputs[0],mx.inputs[2])
    tp=m.n('ShaderNodeBsdfTransparent');gt=m.n('ShaderNodeMath',operation='GREATER_THAN');gt.inputs[1].default_value=.45;m.l(t.outputs['Alpha'],gt.inputs[0])
    fx=m.n('ShaderNodeMixShader');m.l(gt.outputs[0],fx.inputs[0]);m.l(tp.outputs[0],fx.inputs[1]);m.l(mx.outputs[0],fx.inputs[2]);m.l(fx.outputs[0],m.out.inputs[0]);return m.m
def atlas(kind):
    m=M('atlas'+kind);u=flip(m);mp=m.n('ShaderNodeMapping');t=m.n('ShaderNodeTexImage');t.image=img('atlas.png')
    m.l(u,mp.inputs['Vector']);m.l(mp.outputs[0],t.inputs['Vector'])
    if kind=='coffee':
        mp.inputs['Location'].default_value=(1280/2048,1-(1024+768)/2048,0);mp.inputs['Scale'].default_value=(768/2048,768/2048,1);m.p(Base_Color=t.outputs['Color'],Roughness=.18,Specular_IOR_Level=.5)
    else:m.p(Base_Color=t.outputs['Color'],Roughness=.55)
    return m.m
def pages():
    m=M('pages');w=m.n('ShaderNodeTexWave',bands_direction='Y');w.inputs['Scale'].default_value=9;w.inputs['Distortion'].default_value=1.5;w.inputs['Detail'].default_value=3;m.l(m.geo(1.),w.inputs['Vector'])
    m.p(Base_Color=m.mul(m.color(),m.ramp(w.outputs['Fac'],.72,1.)),Roughness=.9,Normal=m.bump(w.outputs['Fac'],.5,.04));return m.m
def metal():
    m=M('metal');v=m.geo(1.);n=m.noise(v,60,2)
    m.p(Base_Color=(.62,.61,.62,1),Metallic=1.,Roughness=m.ramp(n,.27,.36),Normal=m.bump(n,.06,.01));return m.m
def glass_screen():
    m=M('screen');v=m.geo(1.);m.p(Base_Color=(.006,.006,.008,1),Roughness=m.ramp(m.noise(v,.4),.02,.06),Specular_IOR_Level=.9,IOR=1.55,Coat_Weight=.6,Coat_Roughness=.02);return m.m
def lens():
    m=M('lens');t=m.n('ShaderNodeBsdfTransparent');t.inputs[0].default_value=(.8,.8,.83,1);g=m.n('ShaderNodeBsdfGlossy');g.inputs['Roughness'].default_value=.01;f=m.n('ShaderNodeFresnel');f.inputs[0].default_value=1.6
    x=m.n('ShaderNodeMixShader');m.l(f.outputs[0],x.inputs[0]);m.l(t.outputs[0],x.inputs[1]);m.l(g.outputs[0],x.inputs[2]);m.l(x.outputs[0],m.out.inputs[0]);return m.m
def ceramic(name,rough,speckle=.05):
    m=M(name);v=m.geo(1.);n=m.noise(v,2.2)
    m.p(Base_Color=m.mul(m.color(),m.ramp(m.noise(v,14),1-speckle*3,1.)),Roughness=m.ramp(n,rough,rough+.12),Coat_Weight=.35,Coat_Roughness=.08,Normal=m.bump(n,.12,.12),Subsurface_Weight=.06,Subsurface_Radius=(1.,.6,.4),Subsurface_Scale=.4);return m.m
def marble():
    m=M('marble');v=m.geo(1.)
    def vein(scale,width,seed):
        mp=m.n('ShaderNodeMapping');mp.inputs['Location'].default_value=(seed,seed*2,seed);mp.inputs['Rotation'].default_value=(0,0,.6);mp.inputs['Scale'].default_value=(1,.45,1);m.l(v,mp.inputs[0])
        x=m.n('ShaderNodeTexNoise');x.inputs['Scale'].default_value=scale;x.inputs['Detail'].default_value=9;x.inputs['Roughness'].default_value=.58;x.inputs['Distortion'].default_value=1.1;m.l(mp.outputs[0],x.inputs[0])
        s_=m.n('ShaderNodeMath',operation='SUBTRACT');s_.inputs[1].default_value=.5;m.l(x.outputs['Fac'],s_.inputs[0]);b_=m.n('ShaderNodeMath',operation='ABSOLUTE');m.l(s_.outputs[0],b_.inputs[0])
        r_=m.n('ShaderNodeMapRange',interpolation_type='SMOOTHSTEP');r_.inputs['From Max'].default_value=width;m.l(b_.outputs[0],r_.inputs[0]);return r_.outputs[0]
    f=m.n('ShaderNodeMath',operation='MULTIPLY');m.l(m.ramp(vein(.028,.03,3.),.62,1.),f.inputs[0]);m.l(m.ramp(vein(.09,.022,7.),.86,1.),f.inputs[1])
    g_=m.n('ShaderNodeMath',operation='MULTIPLY');m.l(f.outputs[0],g_.inputs[0]);m.l(m.ramp(m.noise(v,.05,6),.86,1.06),g_.inputs[1])
    cr=m.n('ShaderNodeValToRGB');cr.color_ramp.elements[0].position=.5;cr.color_ramp.elements[0].color=(.30,.27,.27,1);cr.color_ramp.elements[1].position=1.;cr.color_ramp.elements[1].color=(.80,.755,.73,1);m.l(g_.outputs[0],cr.inputs[0])
    m.p(Base_Color=cr.outputs[0],Roughness=m.ramp(m.noise(v,.4,5),.14,.3),Coat_Weight=.2,Coat_Roughness=.06,Normal=m.bump(m.noise(v,.25,2),.03,.05));return m.m
stone=lambda:pbr('stone','white_plaster_02',.022,(.6,1.75),(.55,1.),.8,attr='local')
MATS={0:lambda:simple('paint',.5),1:marble,2:metal,3:glass_screen,4:glass_screen,6:lambda:simple('ribbon',.6),7:pages,8:lambda:pbr('cloth','rough_linen',.12,(.12,1.7),(.6,1.),.8),9:lambda:simple('speaker',.6),
110:lambda:ceramic('cup',.14),111:lambda:ceramic('handle',.14),112:lambda:atlas('coffee'),113:lambda:ceramic('vase',.34,.1),120:lambda:botanical(False),121:lambda:botanical(True),122:wood,123:lambda:simple('bud',.55,bumpS=.5,Subsurface_Weight=.15,Subsurface_Scale=.2),124:lambda:simple('filament',.5,Subsurface_Weight=.3,Subsurface_Scale=.1),125:lambda:simple('pollen',.9),
130:stone,131:lambda:simple('gold',.22,1.),132:lambda:simple('tortoise',.16,0,.6),133:lens,134:stone}
MODE=a[12]
if MODE=='bouquet':
    vz=pos[tri[mat==113].ravel()];ctr=(vz.min(0)+vz.max(0))/2;pt=pos[tri[:,0]]
    near=(np.hypot(pt[:,0]-ctr[0],pt[:,1]-ctr[1])<=14)&(pt[:,2]-vz[:,2].max()<=30.5)
    keep=(mat==113)|((mat>=120)&(mat<=125)&near);tri=tri[keep];mat=mat[keep]
keys=[]
used=sorted(set(int(x) for x in np.unique(mat)));slot={}
mesh=bpy.data.meshes.new('scene');mesh.vertices.add(len(pos));mesh.vertices.foreach_set('co',pos.ravel())
mesh.loops.add(tri.size);mesh.loops.foreach_set('vertex_index',tri.ravel());mesh.polygons.add(len(tri));mesh.polygons.foreach_set('loop_start',np.arange(0,tri.size,3,dtype='i4'));mesh.polygons.foreach_set('loop_total',np.full(len(tri),3,dtype='i4'))
KEY=None
idx=np.zeros(len(tri),dtype='i4')
# В отражениях остаётся только букет в вазе: большая ветка над столом в экране ноутбука мешает
far=None
if (mat==113).any():
    vz=pos[tri[mat==113].ravel()];ctr=(vz.min(0)+vz.max(0))/2;pt=pos[tri[:,0]]
    far=(np.hypot(pt[:,0]-ctr[0],pt[:,1]-ctr[1])>14)|(pt[:,2]-vz[:,2].max()>30.5)
for u in used:
    if 10<=u<108:
        if KEY is None:KEY=len(mesh.materials);mesh.materials.append(atlas('keys'))
        s=KEY
    else:s=len(mesh.materials);mesh.materials.append(MATS.get(u,MATS[0])())
    idx[mat==u]=s
    if 120<=u<=125 and far is not None:
        hid=mesh.materials[s].copy();T_=hid.node_tree;om=[n for n in T_.nodes if n.type=='OUTPUT_MATERIAL'][0];src=om.inputs[0].links[0].from_socket
        lp_=T_.nodes.new('ShaderNodeLightPath');tr_=T_.nodes.new('ShaderNodeBsdfTransparent');mx_=T_.nodes.new('ShaderNodeMixShader')
        T_.links.new(lp_.outputs['Is Glossy Ray'],mx_.inputs[0]);T_.links.new(src,mx_.inputs[1]);T_.links.new(tr_.outputs[0],mx_.inputs[2]);T_.links.new(mx_.outputs[0],om.inputs[0])
        idx[(mat==u)&far]=len(mesh.materials);mesh.materials.append(hid)
mesh.polygons.foreach_set('material_index',idx);mesh.polygons.foreach_set('use_smooth',np.ones(len(tri),dtype=bool))
vm=np.zeros(len(pos),dtype='i4');vm[tri.ravel()]=np.repeat(mat,3)
UV=uv.copy();k=(vm>=10)&(vm<108);UV[k,0]=(((vm[k]-10)%16)+uv[k,0])/16;UV[k,1]=(((vm[k]-10)//16)+uv[k,1])/16
UV[:,1]=1-UV[:,1]
ul=mesh.uv_layers.new(name='uv');ul.data.foreach_set('uv',UV[tri.ravel()].ravel())
lin=np.where(col<=.04045,col/12.92,((col+.055)/1.055)**2.4)
at=mesh.attributes.new('tint','FLOAT_COLOR','POINT');at.data.foreach_set('color',np.c_[lin,np.ones(len(lin))].astype('f4').ravel())
lo=np.c_[loc[:,0],-loc[:,2],loc[:,1]].astype('f4');at=mesh.attributes.new('local','FLOAT_VECTOR','POINT');at.data.foreach_set('vector',lo.ravel())
mesh.update();mesh.validate()
o=bpy.data.objects.new('scene',mesh)
if MODE=='bouquet':S.collection.objects.link(o)
try:mesh.set_sharp_from_angle(angle=math.radians(50))
except Exception as e:print('sharp',e)
# свет
W0=bpy.data.worlds.new('w');S.world=W0;W0.use_nodes=True;nt=W0.node_tree;nt.nodes.clear()
wo=nt.nodes.new('ShaderNodeOutputWorld');bg=nt.nodes.new('ShaderNodeBackground');en=nt.nodes.new('ShaderNodeTexEnvironment');en.image=img('victoria_sunset_4k.hdr');mp=nt.nodes.new('ShaderNodeMapping');tc=nt.nodes.new('ShaderNodeTexCoord')
ROT=float(a[5]) if len(a)>5 else 0.;STR=float(a[6]) if len(a)>6 else 1.
mp.inputs['Rotation'].default_value=(0,0,math.radians(ROT));nt.links.new(tc.outputs['Generated'],mp.inputs[0]);
# Склон с кустами есть только слева от солнца: эту половину неба заменяет зеркальная правая
vm_=lambda op:nt.nodes.new('ShaderNodeVectorMath')
SUNU=math.radians(35.2);side=(-math.sin(SUNU),-math.cos(SUNU),0.)
dt=vm_('DOT_PRODUCT');dt.operation='DOT_PRODUCT';dt.inputs[1].default_value=side;nt.links.new(mp.outputs[0],dt.inputs[0])
mn_=nt.nodes.new('ShaderNodeMath');mn_.operation='MINIMUM';mn_.inputs[1].default_value=0.;nt.links.new(dt.outputs['Value'],mn_.inputs[0])
k2=nt.nodes.new('ShaderNodeMath');k2.operation='MULTIPLY';k2.inputs[1].default_value=-2.;nt.links.new(mn_.outputs[0],k2.inputs[0])
sc_=vm_('SCALE');sc_.operation='SCALE';sc_.inputs[0].default_value=side;nt.links.new(k2.outputs[0],sc_.inputs['Scale'])
ad_=vm_('ADD');ad_.operation='ADD';nt.links.new(mp.outputs[0],ad_.inputs[0]);nt.links.new(sc_.outputs[0],ad_.inputs[1]);nt.links.new(ad_.outputs[0],en.inputs[0])
tint=nt.nodes.new('ShaderNodeMix');tint.data_type='RGBA';tint.blend_type='MULTIPLY';tint.inputs[0].default_value=1.;tint.inputs[7].default_value=(1.12,.86,.80,1);nt.links.new(en.outputs[0],tint.inputs[6]);nt.links.new(tint.outputs[2],bg.inputs[0]);bg.inputs[1].default_value=STR;nt.links.new(bg.outputs[0],wo.inputs[0])
ELEV=float(a[10]) if len(a)>10 else 22.
SUN=float(a[7]) if len(a)>7 else 2.5
if SUN>0:
    L=bpy.data.lights.new('sun','SUN');L.energy=SUN;L.color=(1.,.72,.48);L.angle=math.radians(1.2);lo_=bpy.data.objects.new('sun',L);S.collection.objects.link(lo_);lo_.visible_glossy=MODE!='sea'
    lo_.rotation_mode='QUATERNION';lo_.rotation_quaternion=Vector((1.38,1.11,1.771*math.tan(math.radians(ELEV)))).to_track_quat('Z','Y')
# море и острова: терраса стоит на высоте, вода до горизонта, дымка скрывает даль
SEA=-9000.
FWD=math.atan2(1.11,1.38)
def haze(m,shader,dist,col):
    cam=m.n('ShaderNodeCameraData');q=m.n('ShaderNodeMath',operation='DIVIDE');q.inputs[1].default_value=-dist;m.l(cam.outputs['View Distance'],q.inputs[0]);ex=m.n('ShaderNodeMath',operation='EXPONENT');m.l(q.outputs[0],ex.inputs[0])
    em=m.n('ShaderNodeEmission');em.inputs[0].default_value=col;em.inputs[1].default_value=1.;mx=m.n('ShaderNodeMixShader');m.l(ex.outputs[0],mx.inputs[0]);m.l(em.outputs[0],mx.inputs[1]);m.l(shader,mx.inputs[2]);m.l(mx.outputs[0],m.out.inputs[0])
HAZE=(.74,.50,.42,1)
def sea():
    m=M('sea');gp=m.n('ShaderNodeNewGeometry');mp=m.n('ShaderNodeMapping');mp.inputs['Rotation'].default_value=(0,0,-FWD);mp.inputs['Scale'].default_value=(.0011,.00045,.001);m.l(gp.outputs['Position'],mp.inputs[0])
    n1=m.noise(mp.outputs[0],1.,6);n2=m.noise(mp.outputs[0],.07,3)
    ad=m.n('ShaderNodeMath',operation='ADD');m.l(n1,ad.inputs[0]);m.l(n2,ad.inputs[1])
    b=m.n('ShaderNodeBsdfPrincipled');b.inputs['Base Color'].default_value=(.015,.045,.06,1);b.inputs['IOR'].default_value=1.33;m.l(m.ramp(n2,.12,.3),b.inputs['Roughness']);m.l(m.bump(ad.outputs[0],.5,160.),b.inputs['Normal'])
    haze(m,b.outputs[0],1500000.,HAZE);return m.m
if MODE=='sea':bpy.ops.mesh.primitive_circle_add(vertices=128,radius=3500000,fill_type='NGON',location=(0,0,SEA));bpy.context.object.data.materials.append(sea())
def land():
    m=M('land');gp=m.n('ShaderNodeNewGeometry');mp=m.n('ShaderNodeMapping');mp.inputs['Scale'].default_value=(.00006,)*3;m.l(gp.outputs['Position'],mp.inputs[0])
    cr=m.n('ShaderNodeValToRGB');cr.color_ramp.elements[0].position=.38;cr.color_ramp.elements[0].color=(.05,.055,.03,1);cr.color_ramp.elements[1].position=.62;cr.color_ramp.elements[1].color=(.23,.17,.12,1);m.l(m.noise(mp.outputs[0],3.,8),cr.inputs[0])
    b=m.n('ShaderNodeBsdfDiffuse');m.l(cr.outputs[0],b.inputs[0]);haze(m,b.outputs[0],900000.,HAZE);return m.m
from mathutils import noise as mn
LAND=land()
def island(dist,ang,length,depth,height,seed):
    N,K=260,50;an=FWD+math.radians(ang);cx,cy=dist*math.cos(an),dist*math.sin(an);tx,ty=-math.sin(an),math.cos(an)
    vs=[];fs=[]
    for j in range(K+1):
        for i in range(N+1):
            s,q=i/N*2-1,j/K*2-1;env=max(0.,1-s*s)**.7*max(0.,1-q*q)
            f=0.;am=1.;fr=1.7
            for o_ in range(7):f+=am*(1-abs(mn.noise(Vector((s*fr*length/height*.22+seed,q*fr*depth/height*.22,seed*1.7)))));am*=.5;fr*=2.03
            h=height*(env*(.18+.62*f*.62)-.06);l_,d_=s*length/2,q*depth/2
            vs.append((cx+tx*l_+math.cos(an)*d_,cy+ty*l_+math.sin(an)*d_,SEA+h))
    for j in range(K):
        for i in range(N):k=j*(N+1)+i;fs.append((k,k+1,k+N+2,k+N+1))
    me=bpy.data.meshes.new('i');me.from_pydata(vs,[],fs);me.polygons.foreach_set('use_smooth',[True]*len(fs));ob=bpy.data.objects.new('i',me);S.collection.objects.link(ob);me.materials.append(LAND)
if MODE=='sea':
    island(1100000,16,900000,260000,95000,3.1);island(1600000,-12,1100000,300000,120000,8.4);island(620000,34,420000,150000,42000,12.9)
# камера
c=bpy.data.cameras.new('cam');co=bpy.data.objects.new('cam',c);S.collection.objects.link(co);S.camera=co
r,u,f,e=(Vector(info[k]) for k in('right','up','forward','eye'))
m=Matrix((r,u,-f)).transposed().to_4x4();m.translation=e;co.matrix_world=m
c.sensor_fit='VERTICAL';c.sensor_height=24;c.lens=12/info['lens'];c.clip_end=4000000
c.dof.use_dof=False;c.dof.focus_distance=info['focus'];c.dof.aperture_fstop=float(a[8]) if len(a)>8 else .35
c.dof.aperture_blades=7
def aim(at,fwd,right):
    m=Matrix((Vector(right),Vector((0,0,1)),-Vector(fwd))).transposed().to_4x4();m.translation=at;co.matrix_world=m
if MODE=='sea':
    h=math.radians(30);aim(Vector((-60,-45,46)),(math.sin(h),math.cos(h),0),(math.cos(h),-math.sin(h),0))
    c.type='PANO';k=c if hasattr(c,'panorama_type') else c.cycles
    k.panorama_type='EQUIRECTANGULAR';k.latitude_min=math.radians(-42);k.latitude_max=math.radians(38);k.longitude_min=math.radians(-90);k.longitude_max=math.radians(90)
if MODE=='bouquet':
    n=math.hypot(15,34.5);d=(15/n,-34.5/n,0);r_=(d[1],-d[0],0)
    aim(Vector((15-d[0]*100,-22-d[1]*100,22)),d,r_);c.type='ORTHO';c.ortho_scale=44;S.render.film_transparent=True
if MODE=='marble':
    bpy.ops.mesh.primitive_plane_add(size=92,location=(0,0,0));pl=bpy.context.object;mm=marble();nt_=mm.node_tree
    for x in [n for n in nt_.nodes if n.type=='ATTRIBUTE']:
        g=nt_.nodes.new('ShaderNodeNewGeometry')
        for l_ in list(x.outputs['Vector'].links):nt_.links.new(g.outputs['Position'],l_.to_socket)
    pr=[n for n in nt_.nodes if n.type=='BSDF_PRINCIPLED'][0];e_=nt_.nodes.new('ShaderNodeEmission');nt_.links.new(pr.inputs['Base Color'].links[0].from_socket,e_.inputs[0])
    nt_.links.new(e_.outputs[0],[n for n in nt_.nodes if n.type=='OUTPUT_MATERIAL'][0].inputs[0]);pl.data.materials.append(mm)
    co.matrix_world=Matrix.Translation((0,0,100));c.type='ORTHO';c.ortho_scale=92
S.render.engine='CYCLES';cy=S.cycles;cy.device='CPU';cy.samples=SPP;cy.use_adaptive_sampling=True;cy.adaptive_threshold=.02;cy.use_denoising=True;cy.denoiser='OPENIMAGEDENOISE';cy.max_bounces=8;cy.transparent_max_bounces=24;cy.sample_clamp_indirect=6;cy.caustics_reflective=False;cy.caustics_refractive=False
S.render.use_persistent_data=False;S.render.threads_mode='AUTO';S.render.resolution_x=W;S.render.resolution_y=H;S.render.filepath='/work/'+out;S.render.image_settings.file_format='PNG'
S.view_settings.view_transform='AgX';S.view_settings.look='AgX - Medium High Contrast';S.view_settings.exposure=float(a[9]) if len(a)>9 else 0.
if MODE=='marble':S.view_settings.view_transform='Standard';S.view_settings.look='None';S.view_settings.exposure=0
if MODE=='bouquet':S.render.image_settings.color_mode='RGBA'
bpy.ops.render.render(write_still=True);print('DONE',out)
