import fs from 'node:fs';
import * as T from 'three';
import {habitatData} from '../web-edition/src/strada/street-trees.js';
import {crownMesh} from '../web-edition/src/strada/nature-lod.js';
import {villageBatch, villageTile} from '../web-edition/src/strada/village-facade.js';
import {buildHanoiBuilding} from '../web-edition/src/hanoi-shophouses.js';
import {random} from '../web-edition/src/strada/route.js';

const out='pc-native/assets/avenue/';
fs.mkdirSync(out,{recursive:true});
for(const file of ['botany.webp','bark.png','treeline.webp','facade-materials.webp'])
  fs.copyFileSync('web-edition/public/strada/'+file,out+file);
fs.copyFileSync('web-edition/public/STRADA-LICENSE.txt',out+'STRADA-LICENSE.txt');
globalThis.fetch=async path=>new Response(fs.readFileSync('web-edition/public/'+path));
const trees=await habitatData();
const data=[];
function pack(g,tree){
  const {position:p,normal:n,uv,info,finish,shelter}=g.attributes;
  const v=new Float32Array(p.count*13);
  for(let i=0;i<p.count;i++){
    const meta=tree?[info.getX(i),info.getW(i),info.getY(i),info.getZ(i)/2,0]:
      [finish.getW(i),shelter.getX(i),finish.getX(i),finish.getY(i),finish.getZ(i)];
    v.set([p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),n.getZ(i),uv.getX(i),uv.getY(i),...meta],13*i);
  }
  if(!v.every(Number.isFinite))throw Error('Invalid vertices');
  const idx=new Uint32Array(g.index?.array??[]);
  data.push(new Uint32Array([p.count,idx.length]),v,idx);
}
for(const tree of trees){pack(tree,true);pack(crownMesh(tree),true)}
// Bake the web shop's street-facing upper storeys in local space.
// Native storefronts, footprint, signs and collision stay in the surveyed lot.
const windowShape=new T.Shape();
windowShape.moveTo(-.5,-.5);
windowShape.lineTo(.5,-.5);
windowShape.lineTo(.5,.12);
windowShape.quadraticCurveTo(.47,.5,0,.5);
windowShape.quadraticCurveTo(-.47,.5,-.5,.12);
windowShape.closePath();
const arch=new T.ExtrudeGeometry(windowShape,{depth:1,curveSegments:6,bevelEnabled:false}).translate(0,0,-.5);
const low=['colonial','boutique','shophouse','modernist'];
for(const levels of [2,3,4,5,6,8,11,16])for(const [id,kind] of (levels>5?['boutique','modernist']:low).entries()){
  const scene=new T.Scene(), batch=villageBatch(scene,new T.MeshBasicMaterial(),kind);
  const front=batch.face({x:0,z:0,a:0,b:1,heading:0});
  let h, floor;
  const adapter={...batch,shell(_,height,color){
    h=height;floor=h/levels;
    front(color,0,(h+floor)/2,.019,6.4,h-floor,.032,villageTile.lime);
  },face(edge){
    if(edge.b<.99)return ()=>{};
    return (...args)=>{if(args[2]>=floor-.01 && args[3]>=0)front(...args)};
  }};
  buildHanoiBuilding(adapter,scene,{arch,roof(){}},[[3.2,0],[-3.2,0],[-3.2,-9],[3.2,-9]],levels,random(841+levels*31+id),id,kind);
  batch.finish();
  const g=scene.children[0].geometry;
  g.scale(1,3.4/floor,1);
  if(g.attributes.position.count<100)throw Error(kind);
  pack(g,false);
}
fs.writeFileSync(out+'streets.bin',Buffer.concat(data.map(a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength))));
