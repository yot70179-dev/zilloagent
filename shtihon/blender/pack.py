"""Packs models/shtihon.glb into the small models/shtihon.js the game loads: python pack.py
Per mesh: positions as int16, normals as int8, colours as 8-bit square roots, 16-bit indices."""
import base64, json, os, struct
D=os.path.dirname(os.path.abspath(__file__))+'/../models/shtihon.'
raw=open(D+'glb','rb').read(); n=struct.unpack_from('<I',raw,12)[0]; J=json.loads(raw[20:20+n]); B=raw[28+n:]
def read(i):
    a=J['accessors'][i]; v=J['bufferViews'][a['bufferView']]; t,z,q=dict([(5126,('f',4,1)),(5123,('H',2,65535)),(5125,('I',4,1)),(5121,('B',1,255))])[a['componentType']]; k={'SCALAR':1,'VEC3':3,'VEC4':4}[a['type']]
    o=v.get('byteOffset',0)+a.get('byteOffset',0); st=v.get('byteStride',z*k); d=q if a.get('normalized') else 1
    return [[x/d if d>1 else x for x in struct.unpack_from('<%d%s'%(k,t),B,o+st*j)] for j in range(a['count'])]
out=bytearray(); idx={}
def put(fmt,vals):
    while len(out)%4: out.append(0)
    o=len(out); out.extend(struct.pack('<%d%s'%(len(vals),fmt),*vals)); return o
for m in J['meshes']:
    p=m['primitives'][0]; A=p['attributes']; P=read(A['POSITION']); N=read(A['NORMAL']); C=read(next(v for k,v in A.items() if k.startswith('COLOR'))); I=[x[0] for x in read(p['indices'])]
    s=max(abs(x) for v in P for x in v)/32767; assert len(P)<65536
    idx[m['name']]=[len(P),len(I),s,put('h',[round(x/s) for v in P for x in v]),put('b',[round(max(-1,min(1,x))*127) for v in N for x in v]),put('B',[round(max(0,min(1,c))**.5*255) for v in C for c in v[:3]]),put('H',I)]
open(D+'js','w').write('export const index='+json.dumps(idx,separators=(',',':'))+';\nexport const data="'+base64.b64encode(out).decode()+'";\n')
print(len(idx),'meshes',len(out)//1024,'KB')
