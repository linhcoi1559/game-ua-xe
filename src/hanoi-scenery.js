import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import survey from './hanoi-survey.json' with { type:'json' };
import { length, nearestSection, pointInside, roadHalfWidth, streetOffset } from './route.js';
import { landscapeSurfaces } from './strada/landscape-surface.js';
import { meadowGeometry, meadowMaterial } from './strada/meadow.js';
import { random } from './strada/route.js';
import { inLyThaiToPlaza } from './ly-thai-to-monument.js';

const loopStreets=new Set(['Lê Thái Tổ','Đinh Tiên Hoàng','Tràng Tiền','Hàng Khay','Hai Bà Trưng','Hàng Bài']);
export const mappedStreets=survey.streets.filter(([name,,points])=>{
  if(!name)return false;
  if(!loopStreets.has(name))return true;
  // The driving line bends north into Hàng Bài. Keep the two surveyed
  // branches beyond the bend, so the outside pavement has the real openings.
  if(name==='Hai Bà Trưng')return points.every(([x,z])=>x<=-3&&x>-49&&z>210&&z<232);
  if(name==='Hàng Bài')return points.every(([x,z])=>x<=-1&&x>-20&&z>=220&&z<306);
  return false;
});
export const mappedParks=survey.parks;
const pavingWidth={primary:9,secondary:7.6,tertiary:6,residential:4.6,living_street:4,pedestrian:4,service:3.3};
const center=outline=>outline.reduce(([x,z],[a,b])=>[x+a/outline.length,z+b/outline.length],[0,0]);
const polygon=points=>new T.Shape(points.map(([x,z])=>new T.Vector2(x,-z)));
const operaApron=[[179,202],[198,203],[218,212],[223,228],[219,245],[205,254],[187,239],[178,218]];

export function surveyJunctions(){
  const openings=[];
  for(const [name,kind,line] of mappedStreets){
    const width=pavingWidth[kind];
    for(let i=1;i<line.length;i++){
      const [x,z]=line[i-1],[nx,nz]=line[i];
      const distance=Math.hypot(nx-x,nz-z);
      if(distance<.15)continue;
      for(let offset=0;offset<=distance;offset+=1.5){
        const t=offset/distance,px=T.MathUtils.lerp(x,nx,t),pz=T.MathUtils.lerp(z,nz,t);
        const section=nearestSection(px,pz);
        if(section.separation<roadHalfWidth(section.distance)+.18||section.separation>streetOffset(section.distance,11.6))continue;
        const cross=((nx-x)*section.right.x+(nz-z)*section.right.z)/distance;
        if(Math.abs(cross)<.56)continue;
        const s=(px-section.position.x)*section.right.x+(pz-section.position.z)*section.right.z;
        openings.push({name,side:Math.sign(s),d:section.distance,gap:width*.55/Math.abs(cross)});
      }
    }
  }
  return openings;
}

export function sidewalkSpans(openings,side){
  const intervals=openings.filter(o=>o.side===side).map(o=>[
    Math.max(0,o.d-o.gap),Math.min(length,o.d+o.gap),
  ]).sort((a,b)=>a[0]-b[0]);
  const spans=[];
  let end=0;
  for(const [from,to] of intervals){
    if(from-end>.15)spans.push([end,from]);
    end=Math.max(end,to);
  }
  if(length-end>.15)spans.push([end,length]);
  return spans;
}

function ribbon(points,width,y){
  const vertices=[], faces=[];
  for(let i=0;i<points.length;i++){
    const [x,z]=points[i], [ax,az]=points[Math.max(i-1,0)], [bx,bz]=points[Math.min(i+1,points.length-1)];
    const magnitude=Math.hypot(bx-ax,bz-az)||1;
    const sx=(bz-az)*width*.5/magnitude,sz=(ax-bx)*width*.5/magnitude;
    vertices.push(x+sx,y,z+sz,x-sx,y,z-sz);
    if(i){const a=i*2-2;faces.push(a,a+2,a+1,a+2,a+3,a+1);}
  }
  const mesh=new T.BufferGeometry();
  mesh.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  mesh.setIndex(faces);
  mesh.computeVertexNormals();
  return mesh;
}

function combined(scene,parts,material,shadow=false){
  if(!parts.length)return;
  const mesh=new T.Mesh(mergeGeometries(parts),material);
  mesh.userData.sunCaster=shadow;
  scene.add(mesh);
  for(const part of parts)part.dispose();
}

export function surveyGroundMaterials(u,trees,paving,buildings){
  // Strada builds a contact field for each streamed sector. The city route
  // fits inside one field, and its tree locations are already known.
  const extent=720;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1024;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#000';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  const pixels=canvas.width/extent;
  ctx.lineJoin='round';
  for(const outline of buildings){
    ctx.beginPath();
    for(const [i,[x,z]] of outline.entries()){
      const u=(x+extent/2)*pixels,v=(extent/2-z)*pixels;
      if(i===0)ctx.moveTo(u,v);
      else ctx.lineTo(u,v);
    }
    ctx.closePath();
    for(const [width,strength] of [[5,.10],[2.8,.20],[1.3,.35]]){
      ctx.lineWidth=width*pixels;
      ctx.strokeStyle=`rgba(255,255,255,${strength})`;
      ctx.stroke();
    }
  }
  for(const tree of trees){
    const x=(tree.x+extent/2)*pixels,z=(extent/2-tree.z)*pixels;
    const radius=(.58+tree.scale*1.15)*pixels;
    const shade=ctx.createRadialGradient(x,z,0,x,z,radius);
    shade.addColorStop(0,'rgba(255,255,255,.75)');
    shade.addColorStop(.45,'rgba(255,255,255,.33)');
    shade.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=shade;
    ctx.fillRect(x-radius,z-radius,radius*2,radius*2);
  }
  const contact=new T.CanvasTexture(canvas);
  return landscapeSurfaces(u,contact,extent,paving);
}

const surveyedPaths=survey.paths.filter(points=>!points.some(([x,z])=>pointInside(x,z)));

export function makeSurveyGround(scene,{asphalt:road,stone:foot,lawn:grass},openings=surveyJunctions()){
  combined(scene,mappedStreets.map(([,kind,points])=>ribbon(points,pavingWidth[kind],-.012)),road);
  const apron=new T.Mesh(new T.ShapeGeometry(polygon(operaApron)).rotateX(-Math.PI/2),road);
  apron.position.y=-.037;
  scene.add(apron);
  combined(scene,surveyedPaths.map(points=>ribbon(points,1.75,.013)),foot);
  const greens=mappedParks.map(([,outline])=>new T.ShapeGeometry(polygon(outline)).rotateX(-Math.PI/2).translate(0,-.047,0));
  combined(scene,greens,grass);
  return openings;
}

function clearance(points,width){
  return points.slice(1).flatMap(([x,z],i)=>{
    const [ax,az]=points[i];
    const dx=x-ax,dz=z-az,span=dx*dx+dz*dz;
    return span?[{ax,az,dx,dz,span,width,minX:Math.min(ax,x)-width,
      maxX:Math.max(ax,x)+width,minZ:Math.min(az,z)-width,maxZ:Math.max(az,z)+width}]:[];
  });
}

export function plantSurveyLawns(scene,u,compact){
  const clear=[
    ...surveyedPaths.flatMap(points=>clearance(points,1.14)),
    ...mappedStreets.flatMap(([,kind,points])=>clearance(points,pavingWidth[kind]/2+.25)),
  ];
  const rng=random(456023);
  const patches=new Map();
  const spacing=compact?1.65:1.05;
  for(const [,outline] of mappedParks){
    const xs=outline.map(([x])=>x),zs=outline.map(([,z])=>z);
    for(let a=Math.min(...xs);a<Math.max(...xs);a+=spacing){
      for(let b=Math.min(...zs);b<Math.max(...zs);b+=spacing){
        const x=a+rng()*spacing,z=b+rng()*spacing;
        if(!pointInside(x,z,outline)||pointInside(x,z)||pointInside(x,z,operaApron)||inLyThaiToPlaza(x,z))continue;
        const section=nearestSection(x,z);
        if(section.separation<streetOffset(section.distance,11.55)+.24)continue;
        if(clear.some(segment=>{
          const {ax,az,dx,dz,span,width,minX,maxX,minZ,maxZ}=segment;
          if(x<minX||x>maxX||z<minZ||z>maxZ)return false;
          const t=T.MathUtils.clamp(((x-ax)*dx+(z-az)*dz)/span,0,1);
          return (x-ax-t*dx)**2+(z-az-t*dz)**2<width**2;
        }))continue;
        const cell=Math.floor(x/28)+','+Math.floor(z/28);
        if(!patches.has(cell))patches.set(cell,[]);
        patches.get(cell).push({x,z,scale:.25+rng()*.5,angle:rng()*Math.PI*2,tint:.7+rng()*.32,flowers:rng()});
      }
    }
  }
  const geometry=meadowGeometry();
  const material=meadowMaterial(u);
  const stem=new T.Object3D(),tint=new T.Color();
  for(const placements of patches.values()){
    const patch=new T.InstancedMesh(geometry,material,placements.length);
    patch.name='Strada meadow / Hồ Gươm';
    placements.forEach(({x,z,scale,angle,tint:shade,flowers},i)=>{
      stem.position.set(x,-.047,z);
      stem.rotation.y=angle;
      stem.scale.set(scale,.12+scale*.28,scale);
      stem.updateMatrix();
      stem.matrix.elements[3]=flowers>.96?flowers:0;
      patch.setMatrixAt(i,stem.matrix);
      patch.setColorAt(i,tint.setRGB(shade,shade,shade*.91));
    });
    patch.computeBoundingSphere();
    scene.add(patch);
  }
}

export const mappedBuildingCenters=survey.buildings.map(([,outline])=>center(outline));

export function placeSurveyTrees(tree,buildingCenters,occupied){
  const placed=[];
  for(const [id,x,z,avenue,height] of survey.trees){
    if(pointInside(x,z)||occupied(x,z)||buildingCenters.some(([a,b])=>(x-a)**2+(z-b)**2<2.3**2))continue;
    const section=nearestSection(x,z);
    if(section.separation<roadHalfWidth(section.distance)+.55)continue;
    if(placed.some(([a,b])=>(x-a)**2+(z-b)**2<2.9**2))continue;
    const variant=avenue?0:id%3;
    const size=height?height/1.38:(avenue?6.3:5.8)+(id%29)*.086;
    tree(x,z,size,variant);
    placed.push([x,z]);
  }
  return placed;
}
