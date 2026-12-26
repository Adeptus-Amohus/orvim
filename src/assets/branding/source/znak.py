"""Знак Orvim: правильный додекаэдр в ракурсе прежней иконки, керамика и латунь. Форма из geom.py, свет из svet.json, ничего не рисуется от руки.
blender -b --factory-startup -P znak.py -- ФАЙЛ.png РАЗМЕР СЭМПЛЫ [наклон поворот завал]   (фон прозрачный)
Свет подобран расчётом под цвета прежней иконки; отдельно для керамики и для латуни."""
import bpy, bmesh, json, math, os, sys
H=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,H)
import numpy as np, geom
from mathutils import Matrix, Vector
a=sys.argv[sys.argv.index('--')+1:]; OUT,SZ,SP=os.path.abspath(a[0]),int(a[1]),int(a[2]); POSE=tuple(map(float,a[3:])) if len(a)>4 else geom.POSE
HOLE,BEVEL,WALL=.226,.024,.86   # радиус отверстия, скругление, внутренняя полость; в долях радиуса фигуры
R=geom.pose(*POSE); SCALE,CX,CY=geom.canvas(POSE)
Z=(geom.N@R.T)[:,2]; front=int(np.argmax(Z)); PC=geom.project(geom.N*geom.FACE_D,R,1,0,0,geom.K)
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; col=sc.collection
def link(name,me): o=bpy.data.objects.new(name,me); col.objects.link(o); return o
def mat(name,**k):
    m=bpy.data.materials.new(name); m.use_nodes=True; b=next(x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED')
    for s,v in k.items(): b.inputs[s].default_value=v
    return m
cer=mat('ceramic',**{'Base Color':(.86,.825,.775,1),'Roughness':.40,'Specular IOR Level':.5,'Coat Weight':.55,'Coat Roughness':.34,'Subsurface Weight':0})
WE={'front':.22,'top':.13,'left':.10,'right':.12,'low':0}; where=lambda i:'front' if i==front else ('top' if PC[i][1]<-.45 else 'left' if PC[i][0]<-.35 and PC[i][1]<.3 else 'right' if PC[i][0]>.45 and PC[i][1]<.35 else 'low')
def wall(i):
    low=where(i)=='low'   # нижние отверстия видны почти сбоку: стенка темнее и без глазури, иначе читается как заглушка
    return mat('wall%d'%i,**{'Base Color':(.62,.48,.34,1) if low else (.82,.72,.60,1),'Roughness':.6 if low else .42,'Specular IOR Level':.2 if low else .5,'Coat Weight':0 if low else .45,'Coat Roughness':.2,'Emission Color':(.80,.62,.43,1),'Emission Strength':WE.get(where(i),0)})
ins=mat('inside',**{'Base Color':(.375,.257,.129,1),'Roughness':1.0,'Specular IOR Level':0.0})
gold=mat('brass',**{'Base Color':(.80,.665,.475,1),'Metallic':1.0,'Roughness':.38})
def seam(m,dark):
    """тонкая тёмная линия там, где шарик сидит в керамике: точки поверхности ближе 1,08 радиуса к центру шарика"""
    t=m.node_tree; new=t.nodes.new; b=next(x for x in t.nodes if x.type=='BSDF_PRINCIPLED'); tc=new('ShaderNodeTexCoord'); prev=None
    for v in geom.V:
        d=new('ShaderNodeVectorMath'); d.operation='DISTANCE'; d.inputs[1].default_value=tuple(v*geom.KNOB_AT); t.links.new(tc.outputs['Object'],d.inputs[0])
        if prev is None: prev=d.outputs['Value']; continue
        n=new('ShaderNodeMath'); n.operation='MINIMUM'; t.links.new(prev,n.inputs[0]); t.links.new(d.outputs['Value'],n.inputs[1]); prev=n.outputs[0]
    mr=new('ShaderNodeMapRange'); mr.interpolation_type='SMOOTHSTEP'; mr.inputs[1].default_value=geom.KNOB*1.02; mr.inputs[2].default_value=geom.KNOB*1.09; t.links.new(prev,mr.inputs[0])
    mx=new('ShaderNodeMix'); mx.data_type='RGBA'; A=[x for x in mx.inputs if x.type=='RGBA']; A[0].default_value=dark; A[1].default_value=b.inputs['Base Color'].default_value; t.links.new(mr.outputs[0],mx.inputs[0]); t.links.new(next(x for x in mx.outputs if x.type=='RGBA'),b.inputs['Base Color'])
    cw=new('ShaderNodeMath'); cw.operation='MULTIPLY'; cw.inputs[1].default_value=b.inputs['Coat Weight'].default_value; t.links.new(mr.outputs[0],cw.inputs[0]); t.links.new(cw.outputs[0],b.inputs['Coat Weight'])
seam(cer,(.045,.025,.01,1))
def solid(s,name,m):
    me=bpy.data.meshes.new(name); me.from_pydata([tuple(v*s) for v in geom.V],[],[list(f) for f in geom.F]); me.materials.append(m); return link(name,me)
body=solid(1,'body',cer); body.data.materials.append(ins); cut=[solid(WALL,'inner',ins)]
for i,n in enumerate(geom.N):
    if Z[i]<0: continue   # сзади отверстий нет: знак нигде не просвечивает, внутри везде темно
    n=Vector(n); bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=192,radius1=HOLE,radius2=HOLE,depth=.5,matrix=Matrix.Translation(n*.8)@n.to_track_quat('Z','Y').to_matrix().to_4x4()); me=bpy.data.meshes.new('cut'); bm.to_mesh(me); me.materials.append(wall(i)); cut.append(link('cut',me))
for o in cut:
    md=body.modifiers.new('b','BOOLEAN'); md.operation='DIFFERENCE'; md.solver='EXACT'; md.material_mode='TRANSFER'; md.object=o
    with bpy.context.temp_override(object=body,active_object=body,selected_objects=[body]): bpy.ops.object.modifier_apply(modifier=md.name)
for o in cut: bpy.data.objects.remove(o)
me=body.data; bm=bmesh.new(); bm.from_mesh(me); lay=bm.edges.layers.float.new('bevel_weight_edge'); out=lambda v:max(float(geom.N[i]@np.array(v.co)) for i in range(12))>geom.FACE_D-2e-4; oz={v:out(v) for v in bm.verts}
for e in bm.edges:
    if len(e.link_faces)==2 and oz[e.verts[0]] and oz[e.verts[1]] and e.calc_face_angle(0)>math.radians(28): e[lay]=1
bm.to_mesh(me); bm.free()
bv=body.modifiers.new('bv','BEVEL'); bv.width=BEVEL; bv.segments=12; bv.limit_method='WEIGHT'
for p in body.data.polygons: p.use_smooth=True
wn=body.modifiers.new('wn','WEIGHTED_NORMAL'); wn.keep_sharp=False; wn.weight=80
root=link('root',None); body.parent=root
for v in geom.V:
    bpy.ops.mesh.primitive_uv_sphere_add(segments=96,ring_count=48,radius=geom.KNOB,location=Vector(v)*geom.KNOB_AT); o=bpy.context.object; o.data.materials.append(gold); o.parent=root
    for p in o.data.polygons: p.use_smooth=True
brass=bpy.data.collections.new('brass')
for o in root.children:
    if o is not body and o.type=='MESH': brass.objects.link(o)
root.matrix_world=Matrix([list(map(float,r)) for r in R]).to_4x4()
D=1/geom.K; cd=bpy.data.cameras.new('cam'); cam=link('cam',cd); cam.location=(0,0,D); sc.camera=cam; cd.sensor_width=36; cd.lens=36*SCALE*D; cd.shift_x=.5-CX; cd.shift_y=CY-.5
def area(loc,w,h,power,color):
    l=bpy.data.lights.new('l','AREA'); l.shape='RECTANGLE'; l.size=w; l.size_y=h; l.energy=power; l.color=color; o=link('l',l); o.location=loc; o.visible_camera=False; o.rotation_euler=(-Vector(loc)).to_track_quat('-Z','Y').to_euler()
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; nt=w.node_tree; bg=next(x for x in nt.nodes if x.type=='BACKGROUND'); new=nt.nodes.new; bg.inputs[1].default_value=1
tc=new('ShaderNodeTexCoord'); sx=new('ShaderNodeSeparateXYZ'); nt.links.new(tc.outputs['Generated'],sx.inputs[0]); prev=None; WV=[]
A0=new('ShaderNodeVectorMath'); A0.operation='ADD'; A0.inputs[1].default_value=(0,0,0); prev=A0.outputs[0]
for ax,sg in (('Y',1),('Z',1),('Y',-1)):
    mr=new('ShaderNodeMapRange'); mr.inputs[1].default_value=0; mr.inputs[2].default_value=sg; nt.links.new(sx.outputs[ax],mr.inputs[0]); m=new('ShaderNodeVectorMath'); m.operation='SCALE'; nt.links.new(mr.outputs[0],m.inputs['Scale']); q=new('ShaderNodeVectorMath'); q.operation='ADD'; nt.links.new(m.outputs[0],q.inputs[0]); nt.links.new(prev,q.inputs[1]); prev=q.outputs[0]; WV.append(m)
nt.links.new(prev,bg.inputs[0])
def world(*C):
    """фон: ровный, сверху, спереди, снизу"""
    A0.inputs[0].default_value=C[0]
    for m,c in zip(WV,C[1:]): m.inputs[0].default_value=c
sc.render.engine='CYCLES'; cy=sc.cycles; pr=bpy.context.preferences.addons['cycles'].preferences
try:
    pr.compute_device_type='OPTIX'; pr.get_devices()
    for d in pr.devices: d.use=d.type=='OPTIX'
    cy.device='GPU'
except Exception as ex: print('CPU',ex)
cy.samples=SP; cy.use_denoising=True; cy.max_bounces=8; cy.seed=1; sc.render.film_transparent=True; sc.render.resolution_x=sc.render.resolution_y=SZ; sc.render.resolution_percentage=100
sc.render.image_settings.file_format='PNG'; sc.render.image_settings.color_mode='RGBA'; sc.render.filepath=OUT
S=json.load(open(os.path.join(H,'svet.json'),encoding='utf8')); world(*S['world']); sc.view_settings.view_transform='Standard'
clay=bpy.data.collections.new('clay'); clay.objects.link(body)
for who,c in (('ceramic',clay),('brass',brass)):
    for q in S[who]: area(q[:3],q[3],q[4],q[5],q[6:9]); col.objects[-1].light_linking.receiver_collection=c
bpy.ops.render.render(write_still=True); print('ГОТОВО',OUT)
