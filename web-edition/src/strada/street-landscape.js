import * as T from 'three';
import {frame, pointInside, streetOffset, length} from '../route.js';

// Keep the Strada curb, drain and paving treatment through the wrapped
// Thủy Tạ → Đông Kinh Nghĩa Thục approach as well as the existing lap.
export const detailedStreet=[0,length];
const sectorLength=80;

// From Strada road.js: an indexed cross-section sampled along each sector.
// Hà Nội provides the cross-section and the existing roadway remains the datum.
class Batch {
  position=[];
  uv=[];
  index=[];
  vertex(p,u,v){
    const i=this.position.length/3;
    this.position.push(p.x,p.y,p.z);
    this.uv.push(u,v);
    return i;
  }
  quad(a,b,c,d,reverse){
    if(reverse)this.index.push(d,c,a,c,b,a);
    else this.index.push(a,b,d,b,c,d);
  }
  mesh(material){
    if(!this.index.length)return null;
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(this.position,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));
    geometry.setIndex(this.index);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return new T.Mesh(geometry,material);
  }
}

// The curb face, coping, drainage strip and pedestrian deck use the same
// sampling and UV continuity as paving() in Strada villages.js.
const bands=[
  ['kerb',7.025,.027,7.025,.137,1.7],
  ['kerb',7.025,.137,7.245,.145,1.7],
  ['kerb',7.245,.145,7.285,.105,1.7],
  ['setts',7.285,.105,7.74,.098,1.27],
  ['kerb',7.74,.098,7.835,.101,1.7],
  ['setts',7.835,.101,10.54,.116,2.23],
  ['kerb',10.54,.116,10.68,.128,1.7],
  ['setts',10.68,.128,11.03,.116,1.27],
  ['kerb',11.03,.116,11.03,.065,1.7],
  ['city',11.03,.065,12.30,-.167,1.7],
  ['city',12.30,-.167,13.35,-.199,1.7],
];

function paving(batches,from,to,side){
  const samples=Math.ceil((to-from)/1.55);
  let previous=null;
  for(let i=0;i<=samples;i++){
    const station=T.MathUtils.lerp(from,to,i/samples);
    const line=frame(station);
    const point=(offset,y)=>{
      const p=line.position.clone().addScaledVector(line.right,streetOffset(station,side*offset));
      p.y=y;
      return p;
    };
    const row=bands.map(([,left,lift,right,drop])=>[point(left,lift),point(right,drop)]);
    if(previous)for(const [j,[material,left,lift,right,drop,repeat]] of bands.entries()){
      const [a,b]=previous.points[j],[d,c]=row[j];
      if(material==='city'&&[a,b,c,d].some(p=>pointInside(p.x,p.z)))continue;
      const batch=batches[material], width=Math.hypot(right-left,drop-lift)/repeat;
      const start=previous.station/repeat,end=station/repeat;
      // The route grows toward local +z. This order makes the deck face up.
      batch.quad(batch.vertex(a,start,0),batch.vertex(b,start,width),
        batch.vertex(c,end,width),batch.vertex(d,end,0),side<0);
    }
    previous={points:row,station};
  }
}

export async function loadVillageDrain(){
  const response=await fetch('./strada/village-drain.bin');
  if(!response.ok)throw new Error('Missing Strada drain mesh');
  const source=new DataView(await response.arrayBuffer());
  const count=source.getUint32(0,true),indexCount=source.getUint32(4,true);
  if(source.byteLength!==8+count*18+indexCount*2)throw new Error('Invalid Strada drain mesh');
  const position=new Float32Array(count*3),normal=new Float32Array(count*3);
  for(let i=0;i<count;i++){
    const byte=8+i*18;
    position.set([source.getInt16(byte,true)/512,source.getInt16(byte+4,true)/512,
      -source.getInt16(byte+2,true)/512],i*3);
    normal.set([source.getInt8(byte+10)/127,source.getInt8(byte+12)/127,
      -source.getInt8(byte+11)/127],i*3);
  }
  const indices=new Uint16Array(indexCount);
  for(let i=0;i<indexCount;i++)indices[i]=source.getUint16(8+count*18+2*i,true);
  const model=new T.BufferGeometry();
  model.setAttribute('position',new T.BufferAttribute(position,3));
  model.setAttribute('normal',new T.BufferAttribute(normal,3));
  model.setIndex(new T.BufferAttribute(indices,1));
  model.computeBoundingSphere();
  return model;
}

export function makeStreetLandscape(scene,materials,spansBySide,drain){
  const root=new T.Group();
  root.name='Địa hình phố · Strada';
  const iron=new T.MeshStandardMaterial({color:0x625b53,roughness:.72,metalness:.22});
  const grate=new T.Object3D();
  for(let start=detailedStreet[0];start<detailedStreet[1];start+=sectorLength){
    const end=Math.min(start+sectorLength,detailedStreet[1]);
    const batches={kerb:new Batch(),setts:new Batch(),city:new Batch()};
    const grates=[];
    for(const side of [-1,1]){
      for(const [a,b] of spansBySide[side]){
        const from=Math.max(a,start),to=Math.min(b,end);
        if(to<=from)continue;
        paving(batches,from,to,side);
        for(let station=24*Math.ceil((from+.65)/24);station<to-.65;station+=24)
          grates.push([station,side]);
      }
    }
    for(const [material,batch] of Object.entries(batches)){
      const mesh=batch.mesh(materials[material]);
      if(mesh){
        mesh.name=`Nền phố ${start} m · ${material}`;
        root.add(mesh);
      }
    }
    if(grates.length){
      const meshes=new T.InstancedMesh(drain,iron,grates.length);
      meshes.name='Song chắn nước · Strada';
      for(const [i,[d,side]] of grates.entries()){
        const {position,angle}=frame(d,streetOffset(d,side*7.51));
        grate.position.copy(position).setY(.091);
        grate.rotation.y=angle+Math.PI/2;
        grate.scale.set(1,1,(streetOffset(d,7.74)-streetOffset(d,7.285))/.455);
        grate.updateMatrix();
        meshes.setMatrixAt(i,grate.matrix);
      }
      meshes.computeBoundingSphere();
      root.add(meshes);
    }
  }
  scene.add(root);
}
