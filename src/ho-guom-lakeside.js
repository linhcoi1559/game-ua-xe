import * as T from 'three';
import geo from './hanoi-map.json' with { type:'json' };
import { frame, lake, nearestSection, pointInside } from './route.js';
import { villageBatch, villageTile as tile } from './strada/village-facade.js';

export const turtleTower=[-35.35,33.55];
export const ngocSonTemple=[-31.2,-119.3];
const [bridgeShore,bridgeIsland]=geo.bridge;
const bridgeMid=bridgeShore.map((v,i)=>(v+bridgeIsland[i])*.5);

const sightlines=[
  [282,bridgeMid,3.0],[298,bridgeMid,3.35],[306,bridgeMid,3.45],[316,bridgeMid,3.6],
  [288,ngocSonTemple,3.4],[314,ngocSonTemple,3.65],
  [376,turtleTower,2.8],[395,turtleTower,3.25],[416,turtleTower,3.0],
  [438,turtleTower,3.1],[461,turtleTower,3.0],[483,turtleTower,3.6],
  [493,turtleTower,3.25],[497,turtleTower,3.6],
].map(([d,[x,z],width])=>{
  const start=frame(d,2.8).position;
  return {start,dx:x-start.x,dz:z-start.z,width};
});

export function inLakeView(x,z){
  if(x < -21 || z < -170 || z > 45)return false;
  return sightlines.some(({start,dx,dz,width})=>{
    const t=((x-start.x)*dx+(z-start.z)*dz)/(dx*dx+dz*dz);
    return t>.04&&t<.96&&Math.hypot(x-start.x-t*dx,z-start.z-t*dz)<width;
  });
}

export function isEastBank(x,z){
  return x>-8&&z>=-164&&z<=132&&nearestSection(x,z).distance>=277;
}

export function isPavedBank(x,z){
  if(isEastBank(x,z))return true;
  if(z<96||x>8)return false;
  const {distance}=nearestSection(x,z);
  return distance>=1150&&distance<=1264;
}

export function openBridgeLanding(x,z){
  return Math.hypot(x-bridgeShore[0],z-bridgeShore[1])<3.3;
}

export function makePavedBank(scene,stone,box){
  const vertices=[],uv=[],indices=[];
  let along=0;
  const bank=[];
  for(let i=0;i<lake.length-1;i++){
    const [x,z]=lake[i];
    if(!isPavedBank(x,z))continue;
    const [ax,az]=lake[(i+lake.length-2)%(lake.length-1)], [bx,bz]=lake[(i+1)%(lake.length-1)];
    const span=Math.hypot(bx-ax,bz-az);
    let nx=(bz-az)/span,nz=(ax-bx)/span;
    if(pointInside(x+nx*.85,z+nz*.85)){nx=-nx;nz=-nz;}
    const near=nearestSection(x,z);
    const width=T.MathUtils.clamp(near.separation-11.3,.46,3.55);
    bank.push({i,x,z,nx,nz,width});
  }
  for(let i=0;i<bank.length;i++){
    const {x,z,nx,nz,width}=bank[i];
    const prior=bank[i-1];
    const adjacent=prior&&bank[i].i===prior.i+1;
    if(adjacent)along+=Math.hypot(x-prior.x,z-prior.z);
    vertices.push(x,.074,z,x+nx*width,.079,z+nz*width);
    uv.push(along/2,0,along/2,width/2);
    if(adjacent){const p=i*2;indices.push(p-2,p,p-1,p,p+1,p-1);}
    if(!adjacent)continue;
    const mx=(x+prior.x)*.5,mz=(z+prior.z)*.5;
    if(openBridgeLanding(mx,mz))continue;
    const depth=Math.hypot(x-prior.x,z-prior.z),angle=Math.atan2(x-prior.x,z-prior.z);
    box(0x8e8573,mx,-.01,mz,.43,.40,depth+.035,angle);
    box(0xc1b298,mx,.205,mz,.49,.106,depth+.012,angle);
    if(!inLakeView(mx,mz)){
      box(0x53564b,mx,.658,mz,.068,.064,depth+.02,angle);
      for(let step=.8;step<depth;step+=2.4){
        const t=step/depth;
        box(0x606458,T.MathUtils.lerp(prior.x,x,t),.43,T.MathUtils.lerp(prior.z,z,t),.074,.49,.074,angle);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  scene.add(new T.Mesh(geometry,stone));
}

// Sweeping upturned Vietnamese temple roof (curvedRoofGeo adapted from
// code-vagabond/hoguom-crossing): concave tiled sweep, upturned dragon-horn
// eaves corners, carved ridge beam & golden lotus roof pearl.
export function curvedRoof(scene,x,y,z,width,depth,height,angle,color,ornate=true){
  const top=[],indices=[];
  const cols=18,rows=14;
  for(let row=0;row<=rows;row++)for(let col=0;col<=cols;col++){
    const a=col/cols*2-1,b=row/rows*2-1;
    const falloff=Math.max(Math.abs(a)*.45,Math.abs(b));
    // Concave pagoda sweep with authentic upturned corner tips (đầu đao cong vút)
    const corner=Math.pow(Math.abs(a*b),3.2)*height*.54;
    const eaveLift=Math.pow(Math.max(Math.abs(a),Math.abs(b)),5)*height*.12;
    const rib=col%2===0?.020:0;
    top.push(a*width*.5,height*(1-.54*falloff-.46*falloff**2)+corner+eaveLift+rib,b*depth*.5);
    if(row&&col){const i=row*(cols+1)+col;indices.push(i,i-1,i-cols-1,i-1,i-cols-2,i-cols-1);}
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(top,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const group=new T.Group();
  group.position.set(x,y,z);
  group.rotation.y=angle;
  const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({color,roughness:.84,side:T.DoubleSide}));
  mesh.userData.sunCaster=true;
  group.add(mesh);
  if(ornate){
    const ridgeMat=new T.MeshStandardMaterial({color:0xb5a68c,roughness:.76});
    const goldMat=new T.MeshStandardMaterial({color:0xd8b156,roughness:.36,metalness:.55});
    const ridgeW=width*.56;
    const ridge=new T.Mesh(new T.BoxGeometry(ridgeW,.14,.15),ridgeMat);
    ridge.position.set(0,height+.05,0);
    ridge.userData.sunCaster=true;
    group.add(ridge);
    // Upturned dragon-tail ridge horns (kìm nóc) at both ends of ridge
    for(const sx of [-1,1]){
      const horn=new T.Mesh(new T.BoxGeometry(.20,.30,.14),ridgeMat);
      horn.position.set(sx*(ridgeW*.5+.04),height+.18,0);
      horn.rotation.z=-sx*.38;
      horn.userData.sunCaster=true;
      group.add(horn);
    }
    // Golden roof lotus pearl / sun emblem (hồ lô / lưỡng long chầu nguyệt)
    const pearl=new T.Mesh(new T.SphereGeometry(.14,10,8),goldMat);
    pearl.position.set(0,height+.24,0);
    group.add(pearl);
    // Four upturned corner finial scrolls (đầu đao bốn góc mái)
    for(const sx of [-1,1])for(const sz of [-1,1]){
      const tip=new T.Mesh(new T.BoxGeometry(.16,.24,.16),ridgeMat);
      tip.position.set(sx*width*.49,height*.52,sz*depth*.49);
      tip.rotation.set(sz*.42,0,-sx*.42);
      tip.userData.sunCaster=true;
      group.add(tip);
    }
  }
  scene.add(group);
}

function elevation(){
  const wall=new T.Shape();
  wall.moveTo(-.5,-.5);wall.lineTo(.5,-.5);wall.lineTo(.5,.5);wall.lineTo(-.5,.5);wall.closePath();
  return wall;
}

function opening(wall,x,base,w,h,pointed){
  const arch=new T.Path(),half=w*.5, spring=base+h*(pointed?.62:.77);
  arch.moveTo(x-half,base);arch.lineTo(x+half,base);arch.lineTo(x+half,spring);
  arch.quadraticCurveTo(x+half*.91,base+h*(pointed?.80:1),x,base+h);
  arch.quadraticCurveTo(x-half*.91,base+h*(pointed?.80:1),x-half,spring);
  arch.closePath();
  wall.holes.push(arch);
}

const thicknessShape=(shape)=>new T.ExtrudeGeometry(shape,{depth:1,bevelEnabled:false,curveSegments:9}).translate(0,0,-.5);
const orientation=(x,z,heading)=>({x,z,heading,a:Math.sin(heading),b:Math.cos(heading)});
const bayX=(n,span)=>Array.from({length:n},(_,i)=>(i+.5-n*.5)*span);

function makeTurtleTower(scene,box,village){
  const stone=0xa7a497, weathered=0x88887b, trim=0xb9b3a0;
  const [tx,tz]=turtleTower;
  const batch=villageBatch(scene,village,'Tháp Rùa · vòm xuyên và tầng mái');
  const scale=.78, wide=4.54*scale,long=6.28*scale;
  box(weathered,tx,.38,tz,wide+.55,.56,long+.53);
  box(trim,tx,.65,tz,wide+.45,.15,long+.44);
  for(const [base,w,d,h] of [[.71,wide,long,1.83],[2.68,3.64*scale,4.8*scale,1.58]]){
    for(const side of [-1,1]){
      for(const [axis,span,across,count] of [[0,w,d,2],[1,d,w,3]]){
        const edge=orientation(tx+(axis?side*across*.5:0),tz+(axis?0:side*across*.5),
          axis?side*Math.PI/2:side===1?0:Math.PI);
        const add=batch.face(edge),wall=elevation();
        for(const x of bayX(count,1/count))opening(wall,x,-.488,.63/count,.79,true);
        const arch=thicknessShape(wall);
        add(stone,0,base+h*.5,-.13,span,h,.26,tile.stone,1,arch);
        arch.dispose();
        for(const x of bayX(count+1,span/count*.96))
          add(weathered,x,base+h*.52,.012,.106,h*.91,.093,tile.trim);
        for(const [y,lift] of [[base+.06,.12],[base+h-.06,.21],[base+h+.06,.095]])
          add(trim,0,y,.035,span+.22,lift,.44,tile.stone);
        add(weathered,0,base+h+.32,.043,span,.085,.111,tile.trim);
        for(const x of bayX(Math.round(span/.17),.16))
          add(stone,x,base+h+.20,.043,.054,.23,.09,tile.stone);
      }
    }
    box(0x78776b,tx,base+.025,tz,w-.19,.11,d-.19);
    box(trim,tx,base+h+.03,tz,w+.19,.095,d+.19);
  }
  for(const turn of [0,Math.PI,Math.PI/2,-Math.PI/2]){
    const edge=orientation(tx+Math.sin(turn)*.87,tz+Math.cos(turn)*.87,turn);
    const add=batch.face(edge);
    if(turn===Math.PI/2){
      const face=elevation(),round=new T.Path();
      round.absarc(0,.03,.131,0,Math.PI*2,false);face.holes.push(round);
      const geometry=thicknessShape(face);
      add(stone,0,4.90,-.09,1.76,1.35,.18,tile.stone,1,geometry);
      geometry.dispose();
    }else add(stone,0,4.90,-.09,1.76,1.35,.18,tile.stone);
    for(const x of [-.77,.77])add(trim,x,4.91,.055,.12,1.32,.14,tile.stone);
    add(weathered,0,5.51,.025,1.85,.15,.19,tile.stone);
  }
  batch.finish();
  curvedRoof(scene,tx,5.04,tz,2.14,2.22,.40,0,0x636055,false);
  curvedRoof(scene,tx,5.60,tz,2.28,2.40,.76,0,0x686557,true);
  // Traditional sculpted weathered stone lotus finial crowning Tháp Rùa
  const spire=new T.Mesh(new T.ConeGeometry(.14,.48,8),new T.MeshStandardMaterial({color:0x86826e,roughness:.82}));
  spire.position.set(tx,6.68,tz);
  spire.userData.sunCaster=true;
  scene.add(spire);
}

export function makeLakeMonuments(scene,{box,tree,signage,village}){
  const wood=0x71372d,stone=0xa0a49a, upper=0x8a9894;
  makeTurtleTower(scene,box,village);
  const bridgeVector=new T.Vector3(bridgeIsland[0]-bridgeShore[0],0,bridgeIsland[1]-bridgeShore[1]);
  const bridgeLength=bridgeVector.length(),rotation=Math.atan2(bridgeVector.x,bridgeVector.z);
  const cross=new T.Vector3(Math.cos(rotation),0,-Math.sin(rotation));
  function bridgePoint(t,side=0,lift=0){
    return new T.Vector3(bridgeShore[0],.37+Math.sin(t*Math.PI)*1.27+lift,bridgeShore[1])
      .addScaledVector(bridgeVector,t).addScaledVector(cross,side);
  }
  const landing=bridgePoint(-.035);
  box(0xb8a992,landing.x,.146,landing.z,3.2,.28,1.72,rotation);
  const approach=bridgePoint(-.106);
  box(0xbcaf95,approach.x,.045,approach.z,3.75,.17,2.48,rotation);
  const beams=[],up=new T.Vector3(0,1,0);
  function beam(from,to,thickness,color){beams.push({from,to,thickness,color});}
  for(let i=0;i<15;i++){
    const a=i/15,b=(i+1)/15,p=bridgePoint((a+b)*.5);
    box(i%3===0?0xb34b33:0xad422c,p.x,p.y,p.z,2.85,.19,bridgeLength/15+.066,rotation);
    for(const side of [-1,1]){
      const post=bridgePoint(a,1.38*side);
      box(0xb92e21,post.x,post.y+.43,post.z,.14,.93,.14,rotation);
      box(0x783229,post.x,post.y*.45,post.z,.21,post.y*1.14,.25,rotation);
      beam(bridgePoint(a,side*1.38,.86),bridgePoint(b,side*1.38,.86),.122,0xbc3728);
      beam(bridgePoint(a,side*1.38,.16),bridgePoint(b,side*1.38,.16),.094,0xa33125);
      beam(bridgePoint(a,side*1.38,.18),bridgePoint(b,side*1.38,.78),.060,0xb63828);
      beam(bridgePoint(a,side*1.38,.78),bridgePoint(b,side*1.38,.18),.060,0xb63828);
    }
  }
  const bridgeRails=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshStandardMaterial({roughness:.75}),beams.length);
  const direction=new T.Vector3(),quaternion=new T.Quaternion(),matrix=new T.Matrix4(),tint=new T.Color();
  beams.forEach(({from,to,thickness,color},index)=>{
    direction.copy(to).sub(from);
    const length=direction.length();
    quaternion.setFromUnitVectors(up,direction.normalize());
    matrix.compose(from.clone().lerp(to,.5),quaternion,new T.Vector3(thickness,length,thickness));
    bridgeRails.setMatrixAt(index,matrix);bridgeRails.setColorAt(index,tint.set(color));
  });
  bridgeRails.userData.sunCaster=true;
  scene.add(bridgeRails);

  // Golden finial orbs & warm vermilion silk bridge lanterns along Cầu Thê Húc
  // (adapted from code-vagabond/hoguom-crossing)
  const orbMat=new T.MeshStandardMaterial({color:0xe2b955,roughness:.32,metalness:.62});
  const lanternMat=new T.MeshStandardMaterial({color:0xd8462c,emissive:0xff9c48,emissiveIntensity:.55,roughness:.45});
  const orbGeo=new T.SphereGeometry(.125,10,8);
  const lanternGeo=new T.SphereGeometry(.15,10,8);
  lanternGeo.scale(1,1.25,1);
  for(const t of [0,.25,.5,.75,1]){
    for(const side of [-1,1]){
      const postTop=bridgePoint(t,1.38*side,.98);
      const orb=new T.Mesh(orbGeo,orbMat);
      orb.position.copy(postTop);
      scene.add(orb);
      if(t>0&&t<1){
        const lan=new T.Mesh(lanternGeo,lanternMat);
        lan.position.set(postTop.x,postTop.y+.24,postTop.z);
        scene.add(lan);
      }
    }
  }

  const [ex,ez]=ngocSonTemple;
  const angle=.145, ca=Math.cos(angle),sa=Math.sin(angle);
  function hallBlock(c,x,y,z,w,h,d,material){
    box(c,ex+ca*x+sa*z,y,ez-sa*x+ca*z,w,h,d,angle,material);
  }
  hallBlock(0xaa9a80,0,.38,.10,10.4,.40,12.4);
  // The south-facing forehall, main sanctuary and rear sanctuary have
  // separate roof ridges along the north–south axis of the island.
  for(const [z,w,d,h,rise] of [[3.72,8.57,3.55,2.77,1.59],[-.03,9.20,4.03,2.97,1.78],[-4.14,7.84,3.92,2.96,1.45]]){
    hallBlock(0xc5ae8c,0,1.55,z-d*.13,w-.57,2.29,d*.72);
    hallBlock(wood,0,h-.06,z,w,.28,d);
    for(const x of bayX(6,w*.176)){
      hallBlock(wood,x,1.72,z+d*.40,.205,2.52,.205);
      if(z<1)hallBlock(0x805447,x,1.62,z+d*.31,w*.14,1.95,.14);
    }
    for(const side of [-1,1]){
      hallBlock(wood,side*w*.49,1.69,z-.72,.15,2.26,.16);
      hallBlock(0x6d503d,side*w*.493,1.74,z+.12,.12,1.62,1.16);
      hallBlock(stone,side*w*.438,.55,z+.80,.49,.26,.49);
    }
    curvedRoof(scene,ex+sa*z,h,ez+ca*z,w+.97,d+.86,rise,angle,0x7b5140);
    hallBlock(0x87634a,0,h+rise-.04,z,w*.82,.12,.14);
  }
  for(let step=0;step<3;step++)
    hallBlock(0xb7aa92,0,.18+step*.105,6.31-step*.25,4.23,.12,.96);
  hallBlock(0xffffff,0,2.52,5.38,2.11,.34,.059,signage('NGỌC SƠN','#6b3b29','#e8d295'));

  // Align Đắc Nguyệt Lâu with the end of the bridge. Both the passage and
  // the moon window are openings in the masonry.
  const normal=bridgeVector.clone().normalize().negate();
  const gateHeading=Math.atan2(normal.x,normal.z);
  const [gx,gz]=[-23.25,-122.63];
  const gate=villageBatch(scene,village,'Đắc Nguyệt Lâu · cửa vòm và cửa nguyệt');
  const gateFace=gate.face(orientation(gx,gz,gateHeading));
  const entrance=elevation();
  opening(entrance,0,-.487,.555,.79,false);
  const door=thicknessShape(entrance);
  gateFace(stone,0,1.98,0,4.74,3.13,1.30,tile.stone,1,door);
  door.dispose();
  const moonWall=elevation(),moon=new T.Path();
  moon.absellipse(0,0,.135,.297,0,Math.PI*2,false);
  moonWall.holes.push(moon);
  const panel=thicknessShape(moonWall);
  gateFace(upper,0,4.02,0,3.39,1.45,1.02,tile.stone,1,panel);
  gateFace(0x539498,0,4.02,.524,3.22,1.24,.055,tile.paint,1,panel);
  panel.dispose();
  const rim=new T.TorusGeometry(.5,.043,7,28);
  gateFace(0xd5cbbb,0,4.02,.57,.94,.94,.88,tile.trim,1,rim);
  rim.dispose();
  for(const side of [-1,1]){
    gateFace(upper,side*2.04,2.29,.37,.405,3.72,1.01,tile.stone);
    gateFace(0xdaceb6,side*2.04,1.81,.95,.24,1.90,.065,tile.trim);
    gateFace(0x599b9b,side*1.14,4.01,.58,.58,.66,.062,tile.paint);
    gateFace(0xbc9f65,side*1.04,4.09,.63,.41,.13,.079,tile.trim);
    gateFace(0xa6aaa0,side*3.01,1.28,.06,1.24,1.84,.98,tile.stone);
    gateFace(0x639b96,side*3.01,1.31,.57,.84,.93,.07,tile.paint);
    gateFace(stone,side*3.62,1.54,.09,.26,2.37,1.17,tile.stone);
  }
  for(const [y,w] of [[.45,5.10],[3.46,4.85],[4.72,3.61]])
    gateFace(0xb7b7a8,0,y,0,w,.17,1.45,tile.trim);
  gate.finish();
  curvedRoof(scene,gx,4.68,gz,4.37,2.55,.82,gateHeading,0x716452);
  curvedRoof(scene,gx,5.43,gz,3.75,2.03,.77,gateHeading,0x695948);
  box(0xffffff,gx+normal.x*.53,5.09,gz+normal.z*.53,
    1.52,.30,.07,gateHeading,signage('ĐẮC NGUYỆT LÂU','#703b2a','#e4c17e'));

  const px=-28.62,pz=-106.47;
  const pavilion=villageBatch(scene,village,'Đình Trấn Ba · hai tầng mái và tám cột');
  const post=pavilion.face(orientation(px,pz,angle));
  post(stone,0,.43,0,4.31,.51,4.70,tile.stone);
  for(const x of [-1.64,1.64])for(const z of [-1.65,1.65]){
    post(0xa7a99b,x,1.64,z,.28,2.14,.29,tile.stone);
    post(0xd2c6aa,x,.68,z,.47,.20,.48,tile.stone);
  }
  for(const x of [-1.05,1.05])for(const z of [-1.11,1.11])
    post(wood,x,2.10,z,.21,2.91,.21,tile.timber,1,pavilion.column);
  post(wood,0,2.74,0,3.43,.21,3.49,tile.timber);
  post(wood,0,3.47,0,2.28,.34,2.36,tile.timber);
  pavilion.finish();
  curvedRoof(scene,px,2.90,pz,4.89,5.00,.91,angle,0x7e5843);
  curvedRoof(scene,px,3.74,pz,3.28,3.35,.85,angle,0x6e503d);
  for(const [x,z,size] of [[-39.2,-126.5,6.5],[-38.8,-112,5.8],[-27.5,-127.1,5.4],[-36.0,-104.4,4.5]])tree(x,z,size,0);
}
