import * as THREE from 'three';
import { Renderer, loadLightingMaps } from './strada/renderer.js';
import { common } from './strada/light.js';
import { Motor, vehicleData } from './strada/coachwork.js';
import { loadCockpit } from './strada/cockpit.js';
import { prepareCoachView } from './strada/coach-lod.js';
import { cars } from './car-specs.js';
import { habitatData, StreetTrees } from './strada/street-trees.js';
import { loadVillageFacade, createRoofMaterial, villageBatch, villageTile } from './strada/village-facade.js';
import { loadStradaVillages } from './strada/strada-villages.js';
import { detailedStreet, loadVillageDrain, makeStreetLandscape } from './strada/street-landscape.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import geo from './hanoi-map.json';
import { frame, lake, lanes, length, pointInside, speedway, streetOffset } from './route.js';
import { makeHanoiFrontages, occupiesFrontage, getRenderedOutlines } from './hanoi-frontages.js';
import { makeHanoiShophouses } from './hanoi-shophouses.js';
import { loadFacadePhotos, photoPanel } from './photo-frontages.js';
import { extendParkCanopy, makeDistrictBackdrop } from './hanoi-context.js';
import { makeDistrictLandmarks, prepareDistrictSites } from './district-landmarks.js';
import { makeSurveyGround, mappedBuildingCenters, placeSurveyTrees, plantSurveyLawns, sidewalkSpans, surveyGroundMaterials, surveyJunctions } from './hanoi-scenery.js';
import { inLakeView, isPavedBank, makePavedBank, makeLakeMonuments } from './ho-guom-lakeside.js';
import { addStreetProps } from './street-props.js';
import { inLyThaiToPlaza, inLyThaiToSightline, makeLyThaiToComplex, OCTAGONAL_HOUSE_POS } from './ly-thai-to-monument.js';
import { CustomAssetManager } from './graphics/custom-assets.js';
import { addHanoiStreetLife, loadHanoiRepoModels, makeHoanKiemRepoLandmarks } from './hanoi-repo-assets.js';
import { buildWestLakeWorld } from './westlake-world.js';

const boxShape = new THREE.BoxGeometry(1,1,1);
const cylinder = new THREE.CylinderGeometry(1,1,1,8);
const sphere = new THREE.IcosahedronGeometry(1,1);
let coloredPlaster, pane, atlas;
const trees=[];
const archOutline=new THREE.Shape();
archOutline.moveTo(-.5,-.5);
archOutline.lineTo(.5,-.5);
archOutline.lineTo(.5,.13);
archOutline.quadraticCurveTo(.48,.5,0,.5);
archOutline.quadraticCurveTo(-.48,.5,-.5,.13);
archOutline.closePath();
const roundArch=new THREE.ExtrudeGeometry(archOutline,{depth:.6,bevelEnabled:false,curveSegments:9});
roundArch.translate(0,0,-.30);
const railLoop=new THREE.TorusGeometry(.32,.037,4,10);
const streetLamps=[];
let seed = 92315;
function random() {
  seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
  return seed / 4294967296;
}
const range=(a,b)=>a+(b-a)*random();
const pick=(a)=>a[Math.floor(random()*a.length)];
const flat = new THREE.MeshStandardMaterial({ color:0xffffff, roughness:.88 });
const glow = new THREE.MeshBasicMaterial({color:0xffffff});
const aggregate = new Map();
const matrix = new THREE.Matrix4();
const quaternion = new THREE.Quaternion();
const axis = new THREE.Vector3(0,1,0);
const pos = new THREE.Vector3(), scl = new THREE.Vector3();
const tint = new THREE.Color();

function place(shape, mat, color, x,y,z, width,height,depth, angle=0) {
  const key = shape.uuid + mat.uuid;
  if (!aggregate.has(key)) aggregate.set(key,{ shape, mat, items:[] });
  quaternion.setFromAxisAngle(axis,angle);
  matrix.compose(pos.set(x,y,z),quaternion,scl.set(width,height,depth));
  aggregate.get(key).items.push([matrix.clone(),color]);
}
const box = (color,x,y,z,w,h,d,r=0,mat=flat)=>place(boxShape,mat,color,x,y,z,w,h,d,r);
function flush(scene) {
  for (const { shape,mat,items } of aggregate.values()) {
    const meshes=new THREE.InstancedMesh(shape,mat,items.length);
    items.forEach(([transform,color],i)=>{
      meshes.setMatrixAt(i,transform);
      meshes.setColorAt(i,tint.set(color));
    });
    meshes.receiveShadow=true;
    meshes.userData.sunCaster=!mat.transparent && mat!==glow;
    scene.add(meshes);
  }
  aggregate.clear();
}
function canvasTexture(w,h,draw) {
  const canvas = document.createElement('canvas');
  canvas.width=w;
  canvas.height=h;
  draw(canvas.getContext('2d'));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=4;
  return texture;
}
function atlasTexture(column,row,repetition=1) {
  if(!atlas)return null;
  const size=Math.floor(atlas.naturalWidth*.5)-6;
  const texture=canvasTexture(512,512,(ctx)=>{
    ctx.drawImage(atlas,3+column*(size+6),3+row*(size+6),size,size,0,0,512,512);
  });
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.repeat.setScalar(repetition);
  return texture;
}
function floor(scene, positions, material, y) {
  const shape=new THREE.Shape();
  positions.forEach(([x,z],i)=>i?shape.lineTo(x,-z):shape.moveTo(x,-z));
  const geometry=new THREE.ShapeGeometry(shape);
  geometry.rotateX(-Math.PI/2);
  const mesh=new THREE.Mesh(geometry,material);
  mesh.position.y=y;
  scene.add(mesh);
  return mesh;
}
function strip(scene, start, end, left, right, y, mat, worldUV=false, fitStreet=false) {
  const points=[], uvs=[], faces=[];
  const n=Math.ceil((end-start)/1.6);
  for(let i=0;i<=n;i++) {
    const d=THREE.MathUtils.lerp(start,end,i/n);
    const {position:p,right:r}=frame(d);
    const a=fitStreet?streetOffset(d,left):left,b=fitStreet?streetOffset(d,right):right;
    points.push(p.x+r.x*a,y,p.z+r.z*a, p.x+r.x*b,y,p.z+r.z*b);
    uvs.push(...(worldUV?[left,d,right,d]:[left/7,d/7,right/7,d/7]));
    if(i) {
      const a=(i-1)*2;
      faces.push(a,a+1,a+2,a+1,a+3,a+2);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  g.setIndex(faces);
  g.computeVertexNormals();
  const object=new THREE.Mesh(g,mat);
  object.receiveShadow=true;
  scene.add(object);
  return object;
}
const std = (color) => new THREE.MeshStandardMaterial({ color,roughness:.84 });

function makeRoad(scene,material,junctions,groundMaterials,drain) {
  const road=strip(scene,0,length,-lanes,lanes,.025,material,true,true);
  const sidewalk = std(0xb0a898);
  sidewalk.map=canvasTexture(256,256,(ctx)=>{
    ctx.fillStyle='#5f5d56';ctx.fillRect(0,0,256,256);
    for(let row=0;row<12;row++){
      for(let col=-1;col<10;col++){
        const n=Math.floor(range(124,173));
        ctx.fillStyle='rgb('+n+','+(n-4)+','+(n-11)+')';
        ctx.fillRect(col*32+(row%2)*16,row*21.4,30.9,20.3);
      }
    }
  });
  sidewalk.map.wrapS=sidewalk.map.wrapT=THREE.RepeatWrapping;
  const spansBySide={};
  for(const side of [-1,1]) {
    const [a,b]=[7.02*side,11.0*side].sort((x,y)=>x-y);
    const lightKerb=std(0xb6ac92),darkKerb=std(0x7e7767);
    const spans=spansBySide[side]=sidewalkSpans(junctions,side);
    const [start,end]=detailedStreet;
    const legacy=spans.flatMap(([from,to])=>[[from,Math.min(to,start)],[Math.max(from,end),to]])
      .filter(([from,to])=>from<to);
    for(const [from,to] of legacy){
      strip(scene,from,to,a,b,.093,sidewalk,false,true);
      strip(scene,from,to,a,a+.22,.11,lightKerb,false,true);
      strip(scene,from,to,b-.22,b,.11,darkKerb,false,true);
      for(let d=from+1.22;d<to-1.22;d+=2.5){
        const {position:p,angle}=frame(d,streetOffset(d,7.14*side));
        box((Math.floor(d/2.5)%3===0)?0xe2d8be:0x888277,p.x,.117,p.z,.25,.16,2.43,angle);
      }
    }
  }
  makeStreetLandscape(scene,groundMaterials,spansBySide,drain);
  return road;
}

function signage(text, bg, fg='#fff2d3') {
  const texture=canvasTexture(384,80,(ctx)=>{
    ctx.fillStyle=bg;ctx.fillRect(0,0,384,80);
    ctx.strokeStyle=fg;ctx.globalAlpha=.47;ctx.lineWidth=2;ctx.strokeRect(5,5,374,70);ctx.globalAlpha=1;
    ctx.font='bold 43px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillStyle=fg;ctx.fillText(text,192,42,350);
  });
  return new THREE.MeshBasicMaterial({map:texture});
}

function makeSpeedway(scene,material){
  const {start,end,launch,brake,x,z}=speedway;
  const distance=end-start;
  const terrain=new THREE.Mesh(new THREE.PlaneGeometry(1350,distance+1300),std(0x646d4a));
  terrain.rotation.x=-Math.PI/2;
  terrain.position.set(x,-.23,z-distance*.5);
  scene.add(terrain);
  const road=strip(scene,start,end,-lanes,lanes,.025,material,true);
  const shoulder=std(0x77776b);
  const startSign=signage('ĐƯỜNG THỬ HÀ NỘI','#273f37');
  const brakeSign=signage('GIẢM TỐC','#8a411e');
  const endSign=signage('HẾT ĐƯỜNG THỬ','#70332b');
  function panel(d,side,material,w){
    const {position:p}=frame(d,side*(lanes+2));
    box(0x474e45,p.x,1.16,p.z,.10,2.31,.10);
    box(0xffffff,p.x,2.13,p.z+.02,w,w*.207,.09,0,material);
  }
  for(const side of [-1,1]){
    const a=lanes*side,b=(lanes+2)*side;
    strip(scene,start,end,Math.min(a,b),Math.max(a,b),.016,shoulder);
    box(0x838982,x+(lanes+.76)*side,.57,z-distance*.5,.15,.22,distance);
    for(let d=start+8;d<end;d+=12){
      const {position:p}=frame(d,(lanes+.83)*side);
      box(0x646c63,p.x,.285,p.z,.11,.59,.13);
      box(0xf0dbac,p.x,.69,p.z,.15,.088,.16);
    }
    for(let d=launch+50;d<end-40;d+=100)lamp(d,(lanes+1.45)*side,side);
    panel(start+100,side,startSign,4.40);
    panel(brake-155,side,brakeSign,3.08);
    panel(end-25,side,endSign,3.65);
  }
  for(let d=launch;d<=brake;d+=500){
    if(d>launch)panel(d,1,signage(formatRunwayDistance(d-launch),'#354b42'),2.0);
    const {position:p}=frame(d);
    for(let x=-5.7;x<=5.7;x+=.7)box(0xd6d1b7,p.x+x,.033,p.z,.62,.011,.32);
  }
  for(let d=brake;d<end-45;d+=80){
    const {position:p}=frame(d);
    for(const side of [-1,1])box(0xdca34d,p.x+side*5.45,.035,p.z,1.3,.014,.44);
  }
  for(let i=-6;i<=6;i++)box(i%2?0xe7ded3:0xb54134,x+i,.65,z-distance+.9,.98,1.30,1.26);
  for(let d=start+25;d<end;d+=26){
    for(const side of [-1,1]){
      const {position:p}=frame(d+range(-9,9),side*range(14,44));
      tree(p.x,p.z,range(4.6,8.4));
    }
  }
  return [terrain,road];
}

const formatRunwayDistance=metres=>metres.toLocaleString('vi-VN')+' m';
function tree(x,z,size,id=pick([0,0,0,1,2])){
  trees.push({x,y:.08,z,id,angle:range(0,Math.PI*2),phase:range(0,8),tint:range(.81,1.06),
    scale:size*1.38/(id===2?20.4:17.6)});
}

function addLakeLandmarkTrees(){
  // The older tree and the multi-stem lộc vừng stand on the east shore.
  // The modelled location is approximate, close to the Trần Nguyên Hãn junction.
  tree(30.1,-22,9.5,0);
  for(const [x,z,size] of [[29.5,-34.4,6.6],[26.8,-34.1,5.8],[28.4,-37.2,5.2]])tree(x,z,size,0);
  const branchAxis=new THREE.Vector3();
  const basis=new THREE.Vector3(0,1,0);
  const branchRotation=new THREE.Quaternion();
  const transform=new THREE.Matrix4();
  const bark=std(0x555043);
  const stems=new THREE.InstancedMesh(cylinder,bark,9);
  for(let i=0;i<9;i++){
    const angle=i*2.4;
    const root=new THREE.Vector3(29.1+Math.cos(angle)*.22,.08,-34.2+Math.sin(angle)*.27);
    const tip=new THREE.Vector3(28.2+Math.cos(angle)*1.65,2.2+i%3*.38,-34.2+Math.sin(angle)*1.5);
    branchAxis.copy(tip).sub(root);
    const height=branchAxis.length();
    branchRotation.setFromUnitVectors(basis,branchAxis.normalize());
    transform.compose(root.lerp(tip,.5),branchRotation,new THREE.Vector3(.23+i%3*.025,height,.25));
    stems.setMatrixAt(i,transform);
  }
  return stems;
}

function lamp(d,offset,side) {
  const {position:p,right}=frame(d,offset);
  const c=0x3d4037,x=p.x,z=p.z;
  place(cylinder,flat,c,x,2.36,z,.10,4.65,.10);
  place(cylinder,flat,c,x,.30,z,.19,.60,.185);
  const tip=p.clone().addScaledVector(right,-side*.83);
  streetLamps.push(new THREE.Vector3(tip.x,4.43,tip.z));
  const t=Math.atan2(right.x,right.z);
  box(c,(x+tip.x)*.5,4.56,(z+tip.z)*.5, .075,.075,.93,t);
  box(c,tip.x,4.57,tip.z,.38,.12,.29,t);
  box(0xffc687,tip.x,4.475,tip.z,.31,.08,.24,t,glow);
}

function createBlocks() {
  coloredPlaster=std(0xf1ecd9);
  coloredPlaster.map=atlasTexture(1,0,1.65);
  coloredPlaster.bumpMap=coloredPlaster.map;
  coloredPlaster.bumpScale=.022;
  pane=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.31,metalness:.08});

  for(const side of [-1,1])for(let d=side<0?11:19;d<length-8;d+=26){
    // Keep the ceremonial vista in front of Vườn hoa & Tượng đài Lý Thái Tổ completely unobstructed.
    if(side<0&&d>=482&&d<=552)continue;
    lamp(d,streetOffset(d,9.15*side),side);
  }
  const flagTexture=canvasTexture(120,80,(ctx)=>{
    ctx.fillStyle='#b72c22';ctx.fillRect(0,0,120,80);
    ctx.beginPath();
    for(let i=0;i<10;i++){
      const a=i*Math.PI/5-Math.PI/2,r=i%2?8.35:21;
      ctx[i?'lineTo':'moveTo'](60+r*Math.cos(a),40+r*Math.sin(a));
    }
    ctx.closePath();ctx.fillStyle='#f7d260';ctx.fill();
  });
  const flagMaterial=new THREE.MeshStandardMaterial({map:flagTexture,side:THREE.DoubleSide,roughness:.91});
  const flagShape=new THREE.PlaneGeometry(1,1);
  for(const d of [length-23,67,190,219,472,562,698,872,1004]){
    const {position:p,right,angle}=frame(d,-9.65);
    place(cylinder,flat,0x50514a,p.x,2.38,p.z,.054,4.74,.054);
    place(flagShape,flagMaterial,0xffffff,p.x+right.x*.7,4.13,p.z+right.z*.7,1.41,.94,1,angle+.32);
  }
  for(let i=0;i<lake.length-1;i++){
    const [x,z]=lake[i], [nx,nz]=lake[i+1];
    if(isPavedBank((x+nx)*.5,(z+nz)*.5))continue;
    if(Math.hypot((x+nx)*.5+93,(z+nz)*.5+141)<9)continue;
    const distance=Math.hypot(nx-x,nz-z);
    const angle=Math.atan2(nx-x,nz-z);
    box(0x9a8f77,(x+nx)*.5,.055,(z+nz)*.5,.46,.25,distance+.16,angle);
    for(let j=0;j<distance;j+=2.5){
      const t=j/distance,px=THREE.MathUtils.lerp(x,nx,t),pz=THREE.MathUtils.lerp(z,nz,t);
      box(0x5f6251,px,.39,pz,.09,.68,.09,angle);
    }
    box(0x555a4c,(x+nx)*.5,.71,(z+nz)*.5,.075,.065,distance+.1,angle);
  }
}

function lakePromenade(scene){
  const paving=std(0xc4b59a);
  paving.side=THREE.DoubleSide;
  paving.map=canvasTexture(192,192,ctx=>{
    ctx.fillStyle='#7f7a6a';ctx.fillRect(0,0,192,192);
    const hues=['#c8c2af','#bcb7a5','#b5b09e','#c4bdab'];
    for(let row=0;row<6;row++)for(let col=-1;col<5;col++){
      ctx.fillStyle=hues[((row*3+col)%4+4)%4];
      ctx.fillRect(col*48+(row%2)*24+.65,row*32+.65,46.7,30.7);
    }
  });
  paving.map.wrapS=paving.map.wrapT=THREE.RepeatWrapping;
  makePavedBank(scene,paving,box);
}

function squareDetails(scene) {
  const stones=std(0xb4a798);
  stones.map=canvasTexture(128,128,(ctx)=>{
    ctx.fillStyle='#86827a';ctx.fillRect(0,0,128,128);
    for(let i=0;i<8;i++)for(let j=0;j<4;j++){
      ctx.fillStyle=pick(['#aaa397','#b2a99b','#a49e93','#b9b0a2']);
      ctx.fillRect(j*32+(i%2?-.13:.45),i*16+.45,31.4,15.2);
    }
  });
  stones.map.wrapS=stones.map.wrapT=THREE.RepeatWrapping;
  stones.map.repeat.set(9,6);
  const paving=new THREE.Mesh(new THREE.PlaneGeometry(36,18),stones);
  paving.rotation.x=-Math.PI/2;
  paving.position.set(-60,.067,-196.3);
  paving.name='Đá lát quảng trường Đông Kinh Nghĩa Thục';
  paving.receiveShadow=true;
  scene.add(paving);
  // The 2025 arrangement uses movable square planters around the open apron,
  // leaving the centre clear for pedestrians and the restored fountain.
  for(const x of [-75,-68,-61,-54,-47]){
    box(0x9b7158,x,.25,-201.4,1.22,.39,1.02);
    box(0x6f6254,x,.475,-201.4,1.30,.091,1.09);
    place(sphere,flat,0x4f6b4f,x,.98,-201.4,.72,.92,.72);
  }
  const basin=new THREE.Mesh(new THREE.CylinderGeometry(2.85,3.05,.38,32),std(0xaba393));
  basin.position.set(-64,.26,-193.2);
  basin.receiveShadow=true;
  scene.add(basin);
  const water=new THREE.Mesh(new THREE.CylinderGeometry(2.42,2.42,.08,32),std(0x52929c));
  water.position.set(-64,.44,-193.2);
  water.receiveShadow=true;
  scene.add(water);
  // Sculpted 3-tier Đông Kinh Nghĩa Thục stone fountain centerpiece & sparkling water plume
  const pedestal=new THREE.Mesh(new THREE.CylinderGeometry(.38,.62,1.65,16),std(0xbcb5a4));
  pedestal.position.set(-64,1.18,-193.2);pedestal.userData.sunCaster=true;scene.add(pedestal);
  const bowl1=new THREE.Mesh(new THREE.CylinderGeometry(1.38,.55,.32,20),std(0xc8c0ae));
  bowl1.position.set(-64,1.35,-193.2);bowl1.userData.sunCaster=true;scene.add(bowl1);
  const bowl2=new THREE.Mesh(new THREE.CylinderGeometry(.82,.32,.24,16),std(0xd2cab8));
  bowl2.position.set(-64,2.05,-193.2);bowl2.userData.sunCaster=true;scene.add(bowl2);
  const jet=new THREE.Mesh(new THREE.CylinderGeometry(.12,.45,1.25,12),new THREE.MeshStandardMaterial({color:0xdaf2f6,transparent:true,opacity:.68,roughness:.2}));
  jet.position.set(-64,2.68,-193.2);scene.add(jet);
  for(const [x,z] of [[-82,-190],[-79,-202],[-51,-190],[-48,-202]]){
    box(0x9b7158,x,.25,z,1.12,.39,1.02);
    box(0x6f6254,x,.475,z,1.20,.091,1.09);
    place(sphere,flat,0x587252,x,.98,z,.68,.86,.68);
  }
}
function streetSigns(junctions) {
  const appearances=[
    [length-77,-1,'LÊ THÁI TỔ'],[280,-1,'ĐINH TIÊN HOÀNG'],[642,1,'TRÀNG TIỀN'],[800,-1,'TRÀNG TIỀN'],
    [974,1,'HAI BÀ TRƯNG'],[1059,1,'HAI BÀ TRƯNG'],[1161,-1,'HÀNG KHAY'],[1243,1,'LÊ THÁI TỔ'],
  ];
  for(const name of ['Báo Khánh','Lò Sũ','Trần Nguyên Hãn','Đinh Lễ','Nguyễn Xí','Ngô Quyền']){
    const opening=junctions.find(j=>j.name===name&&j.d<860);
    if(opening)appearances.push([opening.d-opening.gap-1.65,opening.side,name.toLocaleUpperCase('vi')]);
  }
  for(const name of ['Nguyễn Khắc Cần','Ngô Quyền','Hàng Bài','Bà Triệu','Tràng Thi']){
    const opening=junctions.find(j=>j.name===name&&j.d>950&&j.d<1240);
    if(opening)appearances.push([opening.d-opening.gap-1.65,opening.side,name.toLocaleUpperCase('vi')]);
  }
  for(const [d,side,name] of appearances){
    const {position:p,angle}=frame(d,side*8.95);
    const plaque=signage('PHỐ '+name,'#154a69','#f3f0de');
    place(cylinder,flat,0x60625c,p.x,1.39,p.z,.036,2.78,.036);
    box(0xffffff,p.x,2.67,p.z,1.9,.36,.075,angle,plaque);
  }
}
const roofMaterials=new Map();
let activeRoofUniforms=null;
function roof(scene,x,y,z,w,d,h,color,angle=0) {
  const a=w*.5,b=d*.5,ra=a*.72,slope=Math.hypot(b,h);
  // Build non-indexed hipped roof with clean per-face meter UVs for Poly Haven
  // terracotta roof tiles (roof_tiles_14) + normal/roughness maps.
  const pts=[[-a,0,-b],[a,0,-b],[a,0,b],[-a,0,b],[-ra,h,0],[ra,h,0]];
  const tris=[
    [0,4,5],[0,5,1], // back slope
    [2,5,4],[2,4,3], // front slope
    [1,5,2],         // right hip
    [3,4,0],         // left hip
  ];
  const pos=[],uvs=[];
  const tileScale=.38;
  for(const [i0,i1,i2] of tris){
    const p0=pts[i0],p1=pts[i1],p2=pts[i2];
    pos.push(...p0,...p1,...p2);
    const isEnd=i0===1||i0===3;
    for(const p of [p0,p1,p2]){
      const u=(isEnd?p[2]:p[0])*tileScale;
      const v=(p[1]/Math.max(.1,h))*slope*tileScale;
      uvs.push(u,v);
    }
  }
  const geom=new THREE.BufferGeometry();
  geom.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geom.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  geom.computeVertexNormals();
  let material=roofMaterials.get(color);
  if(!material){
    material=activeRoofUniforms?createRoofMaterial(activeRoofUniforms,color):std(color);
    material.side=THREE.DoubleSide;
    roofMaterials.set(color,material);
  }
  const building=new THREE.Mesh(geom,material);
  building.position.set(x,y,z);building.rotation.y=angle;building.userData.sunCaster=true;scene.add(building);
}

function postOffice(scene,photo,village){
  if(!photo||!village)return;
  // Photorealistic architectural rebuild of Bưu điện Hà Nội (75 Đinh Tiên Hoàng)
  // matched directly to buu-dien-bo-ho.jpg:
  // - Warm ivory weathered modernist limestone with deep dark-shadowed loggia bays
  // - Central concrete brise-soleil lattice screen & covered entrance colonnade
  // - Iconic huge crisp white-and-blue rooftop billboard "VNPT HÀ NỘI" with globe logo
  // - Iconic 4-face SQUARE BLACK CLOCK TOWER with crisp white bezel & hands + rooftop antennas!
  const x=39.5,z=112;
  const wall=0xd9ceb7, trim=0xeee7d5, plinth=0x7c7568, bronze=0x2d3433, darkRecess=0x2c302e;
  const batch=villageBatch(scene,village,'Bưu điện Hà Nội · 75 Đinh Tiên Hoàng');
  const mainOutline=[[x-6.55,z-15.4],[x+6.55,z-15.4],[x+6.55,z+15.4],[x-6.55,z+15.4]];
  batch.shell(mainOutline,12.25,wall);
  const wingOutline=[[x+0.2,z+5.8],[x+10.5,z+5.8],[x+10.5,z+19.4],[x+0.2,z+19.4]];
  batch.shell(wingOutline,8.2,0xc8bda4);

  const westEdge={x:x-6.55,z,a:-1,b:0,heading:-Math.PI/2,w:30.8};
  const northEdge={x,z:z-15.4,a:0,b:-1,heading:Math.PI,w:13.1};
  const southEdge={x,z:z+15.4,a:0,b:1,heading:0,w:13.1};

  // West iconic facade facing Hồ Hoàn Kiếm
  const addW=batch.face(westEdge);
  addW(plinth,0,.48,.14,31.0,.96,.30,villageTile.stone,.9);
  // Deep overhanging modernist roof eaves slab & parapet rim (matches buu-dien-bo-ho.jpg)
  addW(trim,0,12.34,.36,31.6,.42,.88,villageTile.trim,1);
  addW(0x7c7464,0,12.74,.08,30.6,.36,.34,villageTile.stone,.86);
  for(let fl=0;fl<4;fl++){
    const flH=fl===0?3.25:fl===3?2.45:3.05;
    const y=fl===0?1.65:fl===1?4.78:fl===2?7.84:10.72;
    const isLoggia=fl===1||fl===2;
    // Continuous horizontal floor slab band
    addW(trim,0,y-flH*.46,.32,31.0,.22,.74,villageTile.trim,.95);
    addW(trim,0,y+flH*.44,.28,31.0,.16,.64,villageTile.trim,.96);
    for(let bay=-6;bay<=6;bay++){
      const bx=bay*2.24;
      if(fl>=1&&Math.abs(bay)<=1)continue;
      if(isLoggia){
        // Deep dark recessed loggia shadow pockets (iconic black vertical bands in buu-dien-bo-ho.jpg!)
        addW(darkRecess,bx,y,.05,1.88,flH*.80,.14,villageTile.stone,.34);
        addW(0x3f5558,bx,y,.11,1.62,flH*.68,.06,villageTile.glass,.52);
        // Projecting cream vertical concrete fin piers framing every loggia bay
        addW(trim,bx+1.12,y,.42,.26,flH*.92,.88,villageTile.trim,.94);
        addW(trim,bx,y-flH*.34,.58,1.94,.52,.18,villageTile.trim,.88);
      }else{
        // Crisp white-framed strip windows (top floor) & ground lobby glazing
        addW(bronze,bx,y,.10,1.76,flH*.64,.16,villageTile.metal,.68);
        addW(0x4c6669,bx,y,.15,1.60,flH*.56,.06,villageTile.glass,.76);
        addW(trim,bx+1.12,y,.26,.24,flH*.88,.54,villageTile.trim,.92);
      }
    }
  }
  // Iconic central full-height concrete lattice screen (ô hoa gió bê tông trắng)
  addW(0x383e3d,0,7.55,.08,6.50,8.20,.18,villageTile.glass,.42);
  for(let i=-7;i<=7;i++)addW(trim,i*.44,7.55,.36,.12,8.35,.58,villageTile.trim,.94);
  for(let i=-8;i<=8;i++)addW(trim,0,7.55+i*.48,.36,6.64,.12,.58,villageTile.trim,.96);

  // North & South return elevations (clean architectural continuity along Đinh Tiên Hoàng)
  for(const sideEdge of [northEdge,southEdge]){
    const addS=batch.face(sideEdge);
    addS(plinth,0,.48,.12,13.2,.96,.26,villageTile.stone,.9);
    addS(trim,0,12.34,.30,13.6,.42,.74,villageTile.trim,1);
    for(let fl=0;fl<4;fl++){
      const y=fl===0?1.65:fl===1?4.78:fl===2?7.84:10.72;
      addS(trim,0,y-1.1,.24,13.3,.18,.56,villageTile.trim,.94);
      for(let bay=-2;bay<=2;bay++){
        const bx=bay*2.32;
        addS(bronze,bx,y,.08,1.62,1.58,.16,villageTile.metal,.62);
        addS(0x4a6366,bx,y,.14,1.46,1.40,.06,villageTile.glass,.72);
        addS(trim,bx+1.16,y,.26,.22,2.45,.54,villageTile.trim,.92);
      }
    }
  }

  // Grand entrance canopy & colonnade columns
  addW(0x4b514c,0,3.05,1.22,11.6,.24,2.45,villageTile.stone,.90);
  addW(trim,0,3.22,1.28,11.8,.16,2.58,villageTile.trim,1);
  for(const cx of [-5.2,-2.6,2.6,5.2]){
    addW(trim,cx,1.52,2.15,.36,3.04,.36,villageTile.stone,.95,batch.column);
    addW(plinth,cx,.24,2.15,.50,.48,.50,villageTile.stone,.88);
  }

  // Iconic 4-face Square Hanoi Post Office Clock Tower (matching buu-dien-bo-ho.jpg!)
  const towerOutline=[[x-1.2,z-2.25],[x+3.3,z-2.25],[x+3.3,z+2.25],[x-1.2,z+2.25]];
  batch.shell(towerOutline,18.25,wall);
  const addT=batch.face({x:x-1.2,z,a:-1,b:0,heading:-Math.PI/2,w:4.5});
  // Narrower lower shaft + wider square ivory clock head cornice
  addT(trim,0,15.35,.22,4.90,.28,.64,villageTile.trim,.96);
  addT(trim,0,18.30,.24,5.15,.34,.72,villageTile.trim,1);
  addT(bronze,0,18.62,.10,3.80,.36,.36,villageTile.metal,.88);
  // Rooftop galvanized steel telecom antennas & masts (visible on buu-dien-bo-ho.jpg!)
  addT(0x7c8387,0,20.2,-2.2,.09,3.2,.09,villageTile.metal,.9,batch.column);
  for(const az of [-11.5,-9.2,9.2,11.8]){
    addW(0x72797d,az,14.6,-2.2,.08,4.6,.08,villageTile.metal,.88,batch.column);
    addW(0x8a9194,az,16.1,-2.2,.65,.06,.06,villageTile.metal,.92);
  }
  // Steel backing struts behind VNPT HÀ NỘI rooftop billboard
  addW(0x4b5154,0,13.75,.04,14.6,2.15,.22,villageTile.metal,.84);
  batch.finish();

  // Iconic rooftop billboard "VNPT HÀ NỘI" with blue globe emblem (matched to buu-dien-bo-ho.jpg)
  const vnptTex=canvasTexture(1024,160,(ctx)=>{
    ctx.fillStyle='#f4f6f8';ctx.fillRect(0,0,1024,160);
    ctx.strokeStyle='#1c5aa6';ctx.lineWidth=8;ctx.strokeRect(4,4,1016,152);
    // Blue VNPT globe emblem on left
    ctx.save();
    ctx.translate(92,80);
    ctx.fillStyle='#1958a8';
    ctx.beginPath();ctx.arc(0,0,50,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='#f4f6f8';ctx.lineWidth=9;
    ctx.beginPath();ctx.arc(-8,-6,34,-0.8,2.2);ctx.stroke();
    ctx.beginPath();ctx.arc(10,8,28,2.3,5.2);ctx.stroke();
    ctx.restore();
    ctx.fillStyle='#1958a8';
    ctx.font='900 94px "Be Vietnam Pro", Arial, sans-serif';
    ctx.textAlign='left';ctx.textBaseline='middle';
    ctx.fillText('VNPT HÀ NỘI',172,86);
  });
  const vnptMat=new THREE.MeshBasicMaterial({map:vnptTex});
  box(0xffffff,x-6.72,13.76,z,14.5,2.15,.10,Math.PI/2,vnptMat);

  // Authentic SQUARE BLACK-FACED HANOI POST OFFICE CLOCK (crisp white ticks & hands — matches buu-dien-bo-ho.jpg!)
  const clock=canvasTexture(256,256,(ctx)=>{
    ctx.fillStyle='#ede6d4';ctx.fillRect(0,0,256,256);
    ctx.fillStyle='#171b1f';ctx.fillRect(16,16,224,224);
    ctx.strokeStyle='#e6e8ec';ctx.lineWidth=5;ctx.strokeRect(24,24,208,208);
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6;
      ctx.strokeStyle='#f5f7fa';
      ctx.lineWidth=i%3===0?10:5;
      const r0=i%3===0?66:74, r1=92;
      ctx.beginPath();ctx.moveTo(128+Math.sin(a)*r0,128-Math.cos(a)*r0);
      ctx.lineTo(128+Math.sin(a)*r1,128-Math.cos(a)*r1);ctx.stroke();
    }
    ctx.lineCap='round';ctx.strokeStyle='#ffffff';
    ctx.lineWidth=11;ctx.beginPath();ctx.moveTo(128,128);ctx.lineTo(84,100);ctx.stroke();
    ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(128,128);ctx.lineTo(176,68);ctx.stroke();
    ctx.fillStyle='#ffffff';ctx.beginPath();ctx.arc(128,128,9,0,Math.PI*2);ctx.fill();
  });
  const dial=new THREE.MeshBasicMaterial({map:clock});
  for(const [dx,dz] of [[-2.30,0],[2.30,0],[0,-2.30],[0,2.30]]){
    const rotation=dx===0?0:Math.PI/2;
    box(0xffffff,x+1.05+dx,16.82,z+dz,2.55,2.55,.085,rotation,dial);
  }
  const label=signage('BƯU ĐIỆN HÀ NỘI','#1b4a82','#ffffff');
  box(0xffffff,x-6.92,3.42,z,8.6,.64,.14,Math.PI/2,label);
}

function makeLandmarks(scene,photos,village){
  postOffice(scene,photos.get('buu-dien-bo-ho'),village);
  const photo=photos.get('nha-hat-lon');
  if(!photo)return;
  // Photorealistic PBR rebuild of Nhà hát Lớn Hà Nội matched to nha-hat-lon.jpg:
  // textured weathered golden-ochre lime stucco, crisp ivory Corinthian pilasters,
  // deep recessed shadowed 5-bay portico, Fenestra reflective arched windows,
  // weathered dark slate mansard domes with oculus dormers & waving Vietnamese flag!
  const opera=new THREE.Group();opera.position.set(240.8,0,237.2);opera.rotation.y=-Math.PI/2+.19;
  const batch=villageBatch(opera,village,'Nhà hát Lớn Hà Nội · PBR');
  const addPart=(geo,tileId,color,shade=1,uScale=.32,vScale=.32)=>{
    const edge={x:0,z:0,a:0,b:1,heading:0};
    batch.face(edge)(color,0,0,0,1,1,1,tileId,shade,geo);
  };
  const placeGeo=(geo,tileId,color,x,y,z,shade=1,rotY=0)=>{
    geo.translate(x,y,z);
    if(rotY)geo.rotateY(rotY);
    addPart(geo,tileId,color,shade);
    geo.dispose();
  };
  const b=(c,x,y,z,w,h,d,tileId=villageTile.lime,shade=1)=>
    placeGeo(new THREE.BoxGeometry(w,h,d),tileId,c,x,y,z,shade);
  const ochre=0xdba74c, deepOchre=0xc48d38, ivory=0xf1e8d6, stone=0x9c8e77, slate=0x3c434a, iron=0x2a3033;

  function archWin(x,y,z,w,h,rotY=0){
    const profile=new THREE.Shape();
    profile.moveTo(-w*.5,0);profile.lineTo(w*.5,0);profile.lineTo(w*.5,h-w*.5);
    profile.absarc(0,h-w*.5,w*.5,0,Math.PI,false);profile.closePath();
    const paneGeo=new THREE.ExtrudeGeometry(profile,{depth:.06,bevelEnabled:false});
    const uvAttr=paneGeo.attributes.uv;
    for(let i=0;i<uvAttr.count;i++)uvAttr.setXY(i,(uvAttr.getX(i)+w*.5)/Math.max(.01,w),uvAttr.getY(i)/Math.max(.01,h));
    const archRing=new THREE.TorusGeometry(w*.5,.08,8,16,Math.PI);
    const local=(g,t,col,lx,ly,lz,sh=1)=>{
      g.translate(lx,ly,lz);
      if(rotY)g.rotateY(rotY);
      addPart(g,t,col,sh);
      g.dispose();
    };
    local(paneGeo,villageTile.glass,0x495b5d,x,y,z,.55);
    local(archRing,villageTile.trim,ivory,x,y+h-w*.5,z+.07,.96);
    for(const side of [-1,1])local(new THREE.BoxGeometry(.14,h-w*.5,.16),villageTile.trim,ivory,x+side*w*.5,y+(h-w*.5)*.5,z+.07,.94);
    local(new THREE.BoxGeometry(w,.07,.07),villageTile.metal,iron,x,y+h*.45,z+.09,.8);
    local(new THREE.BoxGeometry(.065,h*.71,.07),villageTile.metal,iron,x,y+h*.36,z+.09,.8);
    local(new THREE.BoxGeometry(w+.34,.14,.36),villageTile.stone,ivory,x,y-.07,z+.14,.92);
  }

  // Grand granite base podium, golden-ochre neoclassical massing & slate hipped main roof
  b(stone,0,.40,0,36.4,.80,22.4,villageTile.stone,.9);
  b(ochre,0,6.35,0,34.0,11.8,20.0,villageTile.lime,.94);
  b(ivory,0,12.25,0,34.8,.84,20.8,villageTile.trim,.98);
  roof(opera,0,12.56,-1.5,27.5,16.4,3.4,0x3c434a);

  // Recessed deep-shadowed central loggia wall behind the iconic Ionic colonnade
  b(deepOchre,0,6.0,11.03,16.0,10.8,3.05,villageTile.lime,.62);
  for(const side of [-1,1]){
    b(ochre,side*12.4,7.4,10.55,7.4,8.4,1.9,villageTile.lime,.95);
    // Flanking monumental Corinthian double-pilasters framing both side wings (nha-hat-lon.jpg)
    for(const px of [-3.35,3.35]){
      b(ivory,side*12.4+px,6.1,11.45,.66,10.6,.58,villageTile.trim,.96);
      b(ivory,side*12.4+px,11.3,11.55,.94,.42,.74,villageTile.trim,1);
    }
    for(let n=0;n<3;n++){
      archWin(side*(9.95+n*2.45),6.65,11.56,1.26,3.35);
    }
    b(ivory,side*12.4,6.06,11.72,7.55,.20,.72,villageTile.trim,.96);
    for(let n=0;n<16;n++)b(ivory,side*12.4+(n-7.5)*.43,6.38,11.94,.105,.56,.12,villageTile.trim,.92);
    b(ivory,side*12.4,6.70,11.96,7.50,.14,.18,villageTile.trim,.98);
    for(const y of [1.54,4.77,10.62,11.82])b(ivory,side*12.4,y,11.45,7.68,.22,.34,villageTile.trim,.98);
  }
  // Side elevations visible on approach from Tràng Tiền & exit to Hai Bà Trưng
  for(const side of [-1,1]){
    const wall=17.02, ry=side*Math.PI/2;
    for(const y of [1.48,4.99,10.68,11.86])
      placeGeo(new THREE.BoxGeometry(20.1,.20,.36),villageTile.trim,ivory,0,y,wall,.96,ry);
    for(const x of [-7.65,-2.55,2.55,7.65]){
      archWin(x,1.66,wall+.08,1.28,2.65,ry);
      archWin(x,5.57,wall+.08,1.67,3.76,ry);
      placeGeo(new THREE.BoxGeometry(.30,8.7,.38),villageTile.trim,ivory,x+2.31,6.32,wall+.22,.95,ry);
      placeGeo(new THREE.BoxGeometry(2.22,.16,.50),villageTile.trim,ivory,x,5.51,wall+.24,.95,ry);
      for(let i=-3;i<=3;i++)placeGeo(new THREE.BoxGeometry(.09,.53,.095),villageTile.trim,ivory,x+i*.29,5.84,wall+.48,.92,ry);
      placeGeo(new THREE.BoxGeometry(2.14,.08,.14),villageTile.trim,ivory,x,6.12,wall+.48,.96,ry);
    }
  }
  // Six grand Ionic white columns across the main front portico (nha-hat-lon.jpg)
  for(let i=0;i<6;i++){
    const x=(i-2.5)*2.65;
    placeGeo(new THREE.CylinderGeometry(.38,.49,8.35,20),villageTile.trim,ivory,x,5.66,14.2,.96);
    b(ivory,x,1.24,14.2,1.14,.40,1.04,villageTile.stone,.92);
    b(ivory,x,9.90,14.2,1.12,.44,.98,villageTile.trim,.98);
    for(const side of [-1,1])placeGeo(new THREE.TorusGeometry(.19,.058,7,14),villageTile.trim,ivory,x+side*.43,9.66,14.66,.96);
  }
  // Five recessed arched entrance gates + wrought-iron doors & balconies
  for(let i=-2;i<=2;i++){
    const x=i*2.65;
    archWin(x,1.23,12.60,1.81,3.46);
    archWin(x,5.11,12.60,1.73,4.25);
    b(ivory,x,4.96,13.36,1.94,.20,1.28,villageTile.trim,.94);
    b(ivory,x,5.60,13.98,1.88,.11,.13,villageTile.trim,.96);
    for(let rail=0;rail<8;rail++)
      b(iron,x+(rail-3.5)*.24,5.32,13.98,.065,.48,.075,villageTile.metal,.82);
  }
  // Broad ceremonial granite entrance steps
  for(let i=0;i<5;i++)b(0x9a8f7c,0,.09+i*.14,15.85-i*.34,17.2,.20,1.18,villageTile.stone,.92);
  // Entablature cornices, dentils & classical rooftop balustrade
  for(const [y,w,h,d] of [[10.56,17.2,.32,3.46],[11.02,17.6,.68,3.78],[11.66,18.0,.22,3.98],[11.84,18.2,.14,4.20]])
    b(ivory,0,y,13.55,w,h,d,villageTile.trim,.98);
  for(let i=-18;i<=18;i++){
    b(0xd8c39f,i*.43,10.67,15.26,.13,.19,.16,villageTile.trim,.92);
    b(ivory,i*.46,12.18,15.24,.15,.56,.23,villageTile.trim,.96);
  }
  b(ivory,0,12.50,15.24,18.0,.16,.40,villageTile.trim,1);

  // Twin curved Parisian slate-blue mansard pavilion domes with oval oculus dormers
  const pavilionProfile=[[0,0],[2.98,0],[2.78,.72],[2.46,1.60],[1.90,2.60],[1.22,3.24],[.46,3.62],[0,3.68]]
    .map(([x,y])=>new THREE.Vector2(x,y));
  for(const side of [-1,1]){
    const x=side*12.45;
    b(ivory,x,12.78,8.73,6.48,.44,6.62,villageTile.trim,.96);
    placeGeo(new THREE.LatheGeometry(pavilionProfile,24),villageTile.roof,slate,x,12.99,8.73,.92);
    placeGeo(new THREE.TorusGeometry(.64,.12,8,20),villageTile.trim,ivory,x,14.56,11.20,.98);
    const oculus=new THREE.SphereGeometry(.52,12,10);oculus.scale(1,1,.22);
    placeGeo(oculus,villageTile.glass,0x354046,x,14.56,11.16,.72);
    const finial=new THREE.SphereGeometry(.32,12,10);finial.scale(.83,1.16,.83);
    placeGeo(finial,villageTile.trim,ivory,x,16.78,8.73,1);
    placeGeo(new THREE.CylinderGeometry(.03,.05,2.2,8),villageTile.metal,iron,x,17.85,8.73,.9);
  }
  // Iconic central rooftop flagpole & Vietnamese national flag (matches nha-hat-lon.jpg!)
  placeGeo(new THREE.CylinderGeometry(.045,.07,5.2,10),villageTile.metal,0xc8ccd0,0,15.1,13.6,.95);
  batch.finish();

  const operaFlagTex=canvasTexture(192,128,(ctx)=>{
    ctx.fillStyle='#c42018';ctx.fillRect(0,0,192,128);
    ctx.beginPath();
    for(let i=0;i<10;i++){
      const a=i*Math.PI/5-Math.PI/2,r=i%2?14:35;
      ctx[i?'lineTo':'moveTo'](96+r*Math.cos(a),64+r*Math.sin(a));
    }
    ctx.closePath();ctx.fillStyle='#f9d648';ctx.fill();
  });
  const operaFlag=new THREE.Mesh(new THREE.PlaneGeometry(2.45,1.62),new THREE.MeshStandardMaterial({map:operaFlagTex,side:THREE.DoubleSide,roughness:.85}));
  operaFlag.position.set(1.24,16.72,13.6);
  operaFlag.rotation.y=.22;
  opera.add(operaFlag);

  // High-resolution photographic reliefs from nha-hat-lon.jpg integrated into the 3D geometry
  photoPanel(opera,photo,[[252,243],[554,210],[556,246],[251,275]],0,11.02,14.0,.64,15.46);
  photoPanel(opera,photo,[[114,294],[167,283],[167,402],[115,411]],-12.6,8.12,1.43,3.03,11.70);
  photoPanel(opera,photo,[[647,275],[704,256],[708,375],[649,392]],12.6,8.12,1.43,3.03,11.70);
  const bayPhoto=[
    [[222,300],[254,294],[256,385],[222,388]],
    [[292,295],[329,290],[330,380],[292,385]],
    [[369,284],[402,280],[404,379],[371,381]],
    [[446,277],[481,270],[483,374],[448,377]],
    [[529,269],[565,261],[567,371],[530,374]],
  ];
  for(const [i,corners] of bayPhoto.entries())
    photoPanel(opera,photo,corners,(i-2)*2.65,7.23,1.47,3.73,12.73);
  scene.add(opera);
  return { opera };
}

export async function makeWorld(container,materialAtlas) {
  seed=92315;
  streetLamps.length=0;
  trees.length=0;
  atlas=materialAtlas;
  const canvas=document.createElement('canvas');
  container.append(canvas);
  const [maps,vehicles,grid,treeModels]=await Promise.all([
    loadLightingMaps(),
    Promise.all(cars.map((_,id)=>vehicleData(id))),
    Promise.all(cars.map((_,id)=>vehicleData(id,true))),
    habitatData(),
  ]);
  const renderer=new Renderer(canvas,maps);
  roofMaterials.clear();
  activeRoofUniforms=renderer.u;
  const [,cockpit,village,photos,paving,drain]=await Promise.all([
    renderer.initPipeline(),
    loadCockpit(renderer.u),loadVillageFacade(renderer.u),loadFacadePhotos(renderer.u),
    new THREE.TextureLoader().loadAsync('./strada/street-stone.webp'),
    loadVillageDrain(),
  ]);
  paving.anisotropy=8;
  cockpit.hands=true;
  for(const model of vehicles)prepareCoachView(model);
  const {scene,camera}=renderer;
  const districtSites=prepareDistrictSites();
  const contextPolygons=Object.values(districtSites).filter(Boolean);
  const coveredByLandmark=(x,z)=>occupiesFrontage(x,z)||inLyThaiToSightline(x,z)
    ||(x>52&&x<82&&z>-48&&z<18)
    ||(x>-222&&x<-176&&z>-12&&z<22)
    ||contextPolygons.some(site=>pointInside(x,z,site));
  placeSurveyTrees(tree,mappedBuildingCenters,(x,z)=>coveredByLandmark(x,z)||inLakeView(x,z)||Math.hypot(x-29,z+31)<8);
  scene.add(addLakeLandmarkTrees());
  extendParkCanopy(tree,(x,z)=>coveredByLandmark(x,z)||trees.some(p=>(x-p.x)**2+(z-p.z)**2<4.8**2));
  // Sparse lakeside trees bridge the restored Thủy Tạ frontage and the
  // square without closing the pedestrian sightline across the water.
  for(const [d,size] of [[128,6.3],[143,7.1],[176,6.5],[190,7.0]]){
    const {position:p}=frame(d,streetOffset(d,9.15));
    if(!coveredByLandmark(p.x,p.z)&&!trees.some(t=>(t.x-p.x)**2+(t.z-p.z)**2<5.7**2))tree(p.x,p.z,size,0);
  }
  const junctions=surveyJunctions();
  // Fill the surveyed gaps in the street canopy, keeping junction mouths and
  // the open approach to the opera square clear.
  for(const [side,row] of [[-1,[[733,7.3],[795,7.7],[852,7.6],[864,7.8],[878,8.6],[893,7.4],
      [912,7.4],[925,8.8],[937,8.6],[950,7.7],[969,8.6],[982,8.0],[991,7.4],
      [1008,8.8],[1019,7.6],[1030,8.9],[1043,8.2],[1054,8.7],[1065,7.8],[1075,8.4],
      [1110,7.5],[1123,8.4],[1135,8.1],[1154,7.9],[1167,7.5],[1185,8.3],[1199,8.9],[1211,7.8],[1249,8.3],
      [1260,8.2],[1274,7.9],[1287,8.7],[1305,8.8],[1325,8.0],[1333,7.4]]],
    [1,[[733,7.4],[771,8.6],[782,7.1],[793,8.2],[804,7.5],[815,8.7],
      [836,7.5],[847,8.3],[862,7.6],[879,8.0],[904,7.9],
      [916,8.6],[930,8.0],[947,8.8],[956,8.15],[971,7.9],[986,8.4],
      [1008,7.8],[1021,8.7],[1034,7.2],[1048,8.2],[1060,8.9],[1072,7.5],[1103,7.8],
      [1127,8.4],[1144,7.9],[1153,8.8],[1165,8.3],[1184,8.0],[1198,8.8],[1215,9.0],[1234,8.7],[1257,8.4]]]]){
    const spans=sidewalkSpans(junctions,side);
    for(const [d,size] of row){
      if(!spans.some(([start,end])=>d>start+2&&d<end-2))continue;
      const {position:p,right,angle}=frame(d,streetOffset(d,side*9.52));
      if(pointInside(p.x,p.z)||coveredByLandmark(p.x,p.z)||trees.some(t=>(t.x-p.x)**2+(t.z-p.z)**2<5.7**2))continue;
      tree(p.x,p.z,size,0);
      box(0x3f4237,p.x,.153,p.z,1.42,.065,1.42,angle);
      for(let i=-3;i<=3;i++)
        box(0x6f7265,p.x+right.x*i*.184,.191,p.z+right.z*i*.184,.048,.025,1.30,angle);
    }
  }
  // Plant in the side gardens of the theatre, leaving the portico, steps
  // and the sightline from Tràng Tiền open.
  for(const [x,z,size] of [[232.8,213.1,7.4],[240.0,209.3,8.8],[228.6,253.7,7.8],[236.4,257.3,8.6]]){
    if(!coveredByLandmark(x,z)&&!trees.some(t=>(t.x-x)**2+(t.z-z)**2<5.7**2))
      tree(x,z,size,0);
  }
  const groundMaterials=surveyGroundMaterials(renderer.u,trees,paving,contextPolygons);
  const lakeMesh=floor(scene,lake,renderer.water,0);
  for(const island of geo.islands)floor(scene,island,groundMaterials.lawn,.14);
  const ground=new THREE.PlaneGeometry(3000,3000);
  const terrain=new THREE.Mesh(ground,groundMaterials.city);
  terrain.rotation.x=-Math.PI/2;
  terrain.position.y=-.20;
  scene.add(terrain);
  makeSurveyGround(scene,groundMaterials,junctions);
  plantSurveyLawns(scene,renderer.u,renderer.handheld||renderer.software);
  const road=makeRoad(scene,renderer.road,junctions,groundMaterials,drain);
  renderer.reflectExcluded=[terrain,lakeMesh,road];
  createBlocks();
  lakePromenade(scene);
  renderer.streetLamps=streetLamps;
  const frontageKit={
    box,place,arch:roundArch,rail:railLoop,flat,plaster:coloredPlaster,glass:pane,
    glow,roof,signage,
  };
  const stradaVillages=await loadStradaVillages(renderer.u,{junctions,contextPolygons,trees,propsOnly:true});
  makeHanoiFrontages(scene,frontageKit,village,photos);
  makeDistrictLandmarks(scene,village,frontageKit,photos,districtSites);
  const shophouses=makeHanoiShophouses(scene,frontageKit,village,districtSites,getRenderedOutlines(),stradaVillages);
  stradaVillages.finishCustomLots();
  scene.add(stradaVillages.root);
  renderer.villages=stradaVillages;
  const lyThaiTo=makeLyThaiToComplex(scene,renderer.u);
  makeDistrictBackdrop(scene,groundMaterials,renderer.u,shophouses);
  for(let i=trees.length-1;i>=0;i--){
    const t=trees[i];
    if(shophouses.some(b=>Math.hypot(b.x-t.x,b.z-t.z)<b.r+1.2&&pointInside(t.x,t.z,b.outline)))trees.splice(i,1);
  }
  streetSigns(junctions);
  squareDetails(scene);
  const landmarkAnchors=makeLandmarks(scene,photos,village);
  makeHoanKiemRepoLandmarks(scene,village,frontageKit);
  makeLakeMonuments(scene,{box,tree,signage,village});
  addStreetProps({box,place,flat,glow,signage});
  addHanoiStreetLife(scene,junctions,shophouses);
  renderer.reflectExcluded.push(...makeSpeedway(scene,renderer.road));
  flush(scene);
  // Lush emerald tropical backdrop grove behind Tượng đài Lý Thái Tổ & framing Nhà Bát Giác
  // rendered cleanly through Strada's 60 FPS multi-LOD botanical StreetTrees!
  const [ox,oz]=OCTAGONAL_HOUSE_POS;
  const parkGrove=[
    [68.5,41.2,8.4,0],[71.0,47.0,9.0,0],[70.2,65.2,8.5,0],[67.4,69.6,7.8,1],
    [61.5,38.4,7.4,1],[62.0,70.2,7.6,0],
    [91.5,46.0,8.4,0],[94.0,54.2,9.0,0],[92.8,64.0,8.4,1],[86.8,69.2,7.8,0],
    // Photorealistic botanical garden trees framing UBND Thành phố Hà Nội & 69 Đinh Tiên Hoàng lawn
    [57.2,-16.5,7.4,0],[57.2,-25.5,7.8,0],[57.2,-35.0,8.2,1],[57.2,-44.5,7.4,0],
  ];
  for(const [gx,gz,gsize,gid] of parkGrove){
    if(Math.hypot(gx-ox,gz-oz)<7.2)continue;
    tree(gx,gz,gsize,gid);
  }
  buildWestLakeWorld(scene,tree);
  renderer.trees=new StreetTrees(scene,renderer.u,treeModels,trees,renderer.handheld||renderer.software);
  scene.traverse((node)=>{
    if(node.isMesh&&node.material.transparent&&node.renderOrder===0) {
      node.layers.set(2);
    }
  });
  renderer.bind(scene);
  await loadHanoiRepoModels(scene,(root,tag)=>renderer.bind(root,tag),junctions);
  const customAssets=new CustomAssetManager((root,tag)=>renderer.bind(root,tag));
  if(lyThaiTo?.anchors){
    customAssets.registerAnchor('ly-thai-to',{...lyThaiTo.anchors['ly-thai-to'],label:'Tượng đài Lý Thái Tổ'});
    customAssets.registerAnchor('nha-bat-giac',{...lyThaiTo.anchors['nha-bat-giac'],label:'Nhà Bát Giác'});
  }
  if(landmarkAnchors?.opera){
    customAssets.registerAnchor('nha-hat-lon',{group:landmarkAnchors.opera,targetHeight:17.2,label:'Nhà hát Lớn'});
  }
  await customAssets.probePublicManifest();
  scene.add(cockpit.root);
  renderer.cockpit=cockpit;
  const observer=new ResizeObserver(()=>renderer.resize());
  observer.observe(container);
  renderer.resize();
  const plateGeometry=new THREE.PlaneGeometry(.518,.119);
  const paintPlate=(ctx,text)=>{
    ctx.fillStyle='#e7e7df';ctx.fillRect(0,0,448,104);
    ctx.strokeStyle='#3a3e3b';ctx.lineWidth=3;ctx.strokeRect(6,6,436,92);
    ctx.font='bold 73px "Roboto Condensed Variable", Arial';
    ctx.fillStyle='#1c211f';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(text,224,54,398);
    for(const x of [20,428]){
      ctx.beginPath();ctx.arc(x,15,3.5,0,Math.PI*2);ctx.fill();
    }
  };
  const plateCanvases=[];
  const plateMaterials=cars.map((_,id)=>{
    const tex=canvasTexture(448,104,(ctx)=>paintPlate(ctx,'30A–000.0'+id));
    plateCanvases.push(tex);
    return new THREE.MeshStandardMaterial({roughness:.62,map:tex});
  });
  function setPlateText(text){
    const clean=(text||'30A-888.88').toUpperCase().slice(0,12);
    for(const tex of plateCanvases){
      const ctx=tex.image.getContext('2d');
      paintPlate(ctx,clean);
      tex.needsUpdate=true;
    }
  }
  function makeGhostCar(id){
    const ghost=new Motor(grid[id],renderer.u,common,'#4de8ff');
    ghost.traverse(node=>{
      if(node.isMesh&&node.material){
        node.material=new THREE.MeshStandardMaterial({
          color:0x5cecff,
          emissive:0x136a8a,
          emissiveIntensity:0.55,
          roughness:0.25,
          metalness:0.2,
          transparent:true,
          opacity:0.42,
          depthWrite:false,
        });
      }
      node.layers.set(2);
    });
    ghost.visible=false;
    scene.add(ghost);
    return ghost;
  }
  const rearPlateCenters=[[.389,2.279],[.407,2.350],[.344,2.180]];
  function makeCar(id,lite=false){
    const model=new Motor((lite?grid:vehicles)[id],renderer.u,common,cars[id].color,vehicles[0]);
    if(lite)return model;
    const plate=new THREE.Mesh(plateGeometry,plateMaterials[id]);
    plate.position.set(0,...rearPlateCenters[id]);
    model.shell.add(plate);
    renderer.bind(plate,.04);
    model.traverse(node=>node.layers.set(2));
    const depthMaterial=new THREE.ShaderMaterial({
      side:THREE.DoubleSide,colorWrite:false,uniforms:model.params,
      polygonOffset:true,polygonOffsetFactor:.23,polygonOffsetUnits:8,
      vertexShader:model.material.vertexShader,fragmentShader:'void main(){gl_FragColor=vec4(0.);}',
    });
    const cover=new THREE.Mesh(model.shell.geometry,depthMaterial);
    cover.layers.set(9);
    cover.visible=false;
    cover.renderOrder=-35;
    model.shell.add(cover);
    model.cover=cover;
    const reflector=new Motor(grid[id],renderer.u,common,cars[id].color);
    const reflectedPlate=plate.clone();
    reflector.shell.add(reflectedPlate);
    reflector.traverse(node=>node.layers.set(8));
    reflector.visible=false;
    model.reflector=reflector;
    scene.add(reflector);
    return model;
  }
  return {
    scene,camera,makeCar,makeGhostCar,setPlateText,cockpit,
    climate:(mode)=>renderer.climate(mode),
    setFxLevel:(level)=>renderer.setFxLevel(level),
    adaptFrame:(dt,driving)=>renderer.adaptFrame(dt,driving),
    bind:(root,tag)=>renderer.bind(root,tag),
    render:(...args)=>renderer.draw(...args),
    loadLandmarkModel:(id,file)=>customAssets.loadFromFile(id,file),
    resetLandmarkModel:(id)=>customAssets.restoreProcedural(id),
  };
}

