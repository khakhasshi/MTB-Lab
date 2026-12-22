"""Run Blender against each sibling repository. Keep the input scenes read-only."""
import os, sys, subprocess, shutil
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
if '--' not in sys.argv:
    exe=os.getenv('BLENDER') or shutil.which('blender') or '/Applications/Blender.app/Contents/MacOS/Blender'
    for scene in ['Enduro/SWorks_Enduro.blend','Sandstone/Sandstone_Rig.blend','Slash/Slash_Rig.blend','Slash/Slash_Idler.blend','Nomad/Nomad_Rig.blend','Nomad/Nomad_Idler.blend','Stumpjumper/Stumpjumper_Rig.blend','Stumpjumper/Stumpjumper_Idler.blend','MetaV5/MetaV5_Rig.blend','MetaV5/MetaV5_Idler.blend','Intense951/Intense951_Rig.blend','Intense951/Intense951_Idler.blend']:
        subprocess.run([exe,'-b','--factory-startup','--disable-autoexec',ROOT.parent/scene,
            '--python-exit-code','1','-P',__file__,'--'],check=True)
    subprocess.run(['node','tools/pack.mjs'],cwd=ROOT,check=True)
    sys.exit(0)

import bpy, json, numpy as np
from mathutils import Matrix
src=Path(bpy.data.filepath).parent
sys.path.insert(0,str(src))
import mechanics as M
key=src.name.lower()
if Path(bpy.data.filepath).stem.endswith('_Idler'):
    M.idler()
    key+='-idler'
enduro=key=='enduro'
out=ROOT/'.work'/key
out.mkdir(parents=True,exist_ok=True)
s=bpy.context.scene
view=bpy.context.view_layer
view.layer_collection.children[next(c.name for c in s.collection.children if c.name.startswith('20 '))].exclude=False
s.frame_set(1)
def obj(name):return next(o for o in s.objects if o.name.startswith(name))
ctrl=obj('CTRL '); transfer=obj('SOLVE   /   Transfer'); fit=obj('SOLVE   /   Linkage')
keys={k[:2]:k for k in ctrl.keys()}
def pose(z=0,f=0,a=0,turn=0,coast=0,ground=0):
    for i,v in enumerate([turn,a,f,z,coast,ground,0,0]):ctrl[keys['%02d'%(i+1)]]=float(v)
    ctrl.update_tag();view.update()
pose()
pivots=[o for o in s.objects if o.type=='EMPTY' and o.name.startswith(('Frame   /','WHEEL ','LINK ','PEDAL ','STEER ','FORK ','SHOCK ','DRIVE '))]
def label(o):
    return o.name.split('/')[-1].strip().replace('  ',' ') if o in pivots else None
nodes={label(o):dict(parent=label(o.parent),position=list(o.location)) for o in pivots}
masters=['Inner plate','Outer plate','Quick link']
data=dict(nodes=nodes,teeth=M.teeth,radii=M.radii,lateral=M.lateral,sense=M.sense,count=M.N,
    axis=list(obj('STEER ').rotation_axis_angle[1:]),fork=135 if key=='sandstone' else 170,
    rear=170 if enduro or key.startswith("nomad") else 160 if key.startswith('slash') else 100,meshes=[],rows=[],cables=[])
if key.startswith(('slash','nomad','stumpjumper','metav5','intense951')):data['order']=M.order
if key.startswith('intense951'):
    data.update(frontRadius=373,rearRadius=373,wheelbase=1209,lean=0.17197049,fork=150,rear=140)
if key.startswith('metav5'):
    data.update(frontRadius=373,rearRadius=373,wheelbase=1271,lean=0.1853398,fork=160,rear=150)
if key.startswith('stumpjumper'):
    data.update(frontRadius=373,rearRadius=373,wheelbase=1244,lean=0.1853398,fork=150,rear=145)
if key.startswith('nomad'):
    data.update(frontRadius=373,rearRadius=354,wheelbase=1270.142118,lean=0.19909248)
dg=bpy.context.evaluated_depsgraph_get()
def attr(seq,prop,size,dtype=np.float32):
    a=np.empty(len(seq)*size,dtype)
    seq.foreach_get(prop,a)
    return a.reshape(-1,size)
groups={}
cables=[]
for o in s.objects:
    master=o.name in masters
    if not master and (o.hide_render or o.parent not in pivots or o.name.startswith("CHAIN ")):continue
    if o.type not in ('MESH','CURVE'):continue
    if o.type=='CURVE' and (any(m.type=='HOOK' for m in o.modifiers) or o.data.shape_keys):
        cables.append(o);continue
    node=o.name if master else label(o.parent)
    ev=o.evaluated_get(dg)
    me=ev.to_mesh()
    if len(me.polygons)==0:ev.to_mesh_clear();continue
    local=Matrix.Identity(4) if master else o.parent.matrix_world.inverted()@ev.matrix_world
    me.transform(local)
    tri=attr(me.loop_triangles,'loops',3,np.int32)
    norm=attr(me.corner_normals,'vector',3)
    vertex=attr(me.loops,'vertex_index',1,np.int32).ravel()
    points=attr(me.vertices,'co',3)
    mtl=attr(me.loop_triangles,'material_index',1,np.int32).ravel()
    for mid in np.unique(mtl):
        m=me.materials[mid] if mid<len(me.materials) else None
        c=(*m.diffuse_color[:3],m.roughness,m.metallic) if m else (.04,.04,.04,.5,.3)
        loops=tri[mtl==mid].ravel()
        # Weld smooth corners but preserve each split normal at a hard edge.
        n=np.rint(norm[loops]*127).astype(np.int8)
        ids=vertex[loops].astype(np.int64)
        for v in n.T:ids=ids*256+v.astype(np.int64)
        _,keep,idx=np.unique(ids,return_index=True,return_inverse=True)
        verts=np.column_stack((points[vertex[loops[keep]]],norm[loops[keep]]))
        if local.to_3x3().determinant()<0:idx=idx.reshape(-1,3)[:,::-1].ravel()
        groups.setdefault(node,[]).append((verts,idx,c))
    ev.to_mesh_clear()
for i,(node,items) in enumerate(groups.items()):
    start=0;ix=[];vtx=[]
    for pts,t,c in items:
        ix.append(t+start);start+=len(pts)
        vtx.append(np.column_stack((pts,np.broadcast_to(c,(len(pts),5)))))
    np.vstack(vtx).astype('<f4').tofile(out/f'{i}.v')
    np.concatenate(ix).astype('<u4').tofile(out/f'{i}.i')
    data['meshes'].append(node)
print(key,data['meshes'],flush=True)
# Record exact native joint rotations and the four sprocket tangencies.
for z in range(data['rear']+1):
    pose(z)
    row={label(o):o.rotation_euler.y for o in pivots if label(o) not in ('Pitch','Headset','Slider','Front','R','L','Crank 30T','Crank 32T')}
    row.update(phase=transfer['phase'],spin=transfer['rear_spin'],stroke=fit['travel'])
    for i in range(len(M.teeth)):
        for field in 'xzasbd':row[field+str(i)]=fit[field+str(i)]
    data['rows'].append(row)
# Evaluate the original hose curves without the circular profile. The viewer
# rebuilds a small tube along these sampled paths when the rig moves.
for o in cables:
    name=o.name
    mode='fork' if name.startswith('Front') else 'rear' if name.startswith('Derailleur') else 'turn'
    steps=18 if mode=='fork' else 14
    line=dict(mode=mode,radius=o.data.bevel_depth,points=[])
    o.data.bevel_depth=0;o.data.resolution_u=6
    for i in range(steps+1):
        t=i/steps
        pose(t*data['rear'] if mode=='rear' else 0,t*data['fork'] if mode=='fork' else 0,70*t-35 if mode=='turn' else 0)
        ev=o.evaluated_get(dg);me=ev.to_mesh()
        mat=obj('STEER ' if mode=='fork' else 'Frame   /').matrix_world.inverted()@ev.matrix_world
        pts=[list(mat@v.co) for v in me.vertices]
        ev.to_mesh_clear()
        assert len(pts)>2,name
        line['points'].append(pts)
    data['cables'].append(line)
    print(name,mode,len(pts))
# Independent reference transforms for combined steering, suspension and coasting.
tests=[]
for inp in [(0,0,0,0,0,1), (data['rear'],data['fork'],-35,290,0,1),(31,68,23,413,28,1),(72,49,-12,67,11,0),(0,99,35,180,0,1)]:
    pose(*inp)
    tests.append(dict(input=inp,matrices={label(o):np.array(o.matrix_world).T.flatten().tolist() for o in pivots}))
(ROOT/'tools'/f'{key}.test.json').write_text(json.dumps(tests,separators=(',',':')))
(out/'rig.json').write_text(json.dumps(data,default=float,separators=(',',':')))
