import * as T from 'three';
import outlines from './hanoi-frontages.json' with { type: 'json' };
import { nearestSection, pointInside, streetOffset } from './route.js';
import { photoElevation, photoFrontage } from './photo-frontages.js';
import { villageBatch, villageTile as tile } from './strada/village-facade.js';
import { curvedRoof } from './ho-guom-lakeside.js';

const BAY = 2.3;
const named = {
  842605285: 'hanoimoi',
  701882953: 'memoGate',
  701882967: 'pavilion',
  701882971: 'temple',
  1190941789: 'theatre',
  1580455261: 'brush',
  700853410: 'memorial',
  1219991538: 'hoaphong',
  704153620: 'post',
  1582903270: 'information',
  1582903212: 'plaza',
  1117241105: 'iceCream',
  1582903214: 'books',
  1582903215: 'congNhan',
  858616440: 'international',
  37933050: 'opera',
};

const defaults = {
  west:{ plaster:0xd5b17b, trim:0xd8c098, shutters:0x3d574d, glass:0x515a51, levels:2 },
  east:{ plaster:0xb5a78c, trim:0xe0cb9f, shutters:0x665a45, glass:0x4a5c5e, levels:3 },
  trang:{ plaster:0xe1c99e, trim:0xe9d7b6, shutters:0x6d6859, glass:0x404d50, levels:3 },
};

function average(points) {
  return points.reduce(([x,z],[a,b])=>[x+a/points.length,z+b/points.length],[0,0]);
}

function norm(x,z){
  const length=Math.hypot(x,z);
  return length? [x/length,z/length]:[0,1];
}

export function frontSegments(outline) {
  const [cx,cz]=average(outline);
  const origin=nearestSection(cx,cz);
  const [fx,fz]=norm(origin.position.x-cx,origin.position.z-cz);
  const edges=outline.map(([x,z],i)=>{
    const [nx,nz]=outline[(i+1)%outline.length];
    const mx=(x+nx)*.5,mz=(z+nz)*.5,w=Math.hypot(x-nx,z-nz);
    const [tx,tz]=norm(nx-x,nz-z);
    let a=tz,b=-tx;
    if(a*(mx-cx)+b*(mz-cz)<0){a=-a;b=-b;}
    const lane=nearestSection(mx,mz);
    const facing=a*fx+b*fz;
    const along=Math.abs(tx*lane.forward.x+tz*lane.forward.z);
    return { x:mx,z:mz,w,a,b,heading:Math.atan2(a,b),facing,along,
      separation:lane.separation,score:2.2*facing+along+Math.min(w,8)*.09-lane.separation*.065 };
  });
  const candidates=edges.filter(edge=>edge.w>1.65&&edge.facing>.36&&edge.along>.52);
  const best=(candidates.length?candidates:edges).reduce((a,b)=>a.score>b.score?a:b);
  return { origin, edges, best };
}

function theatreFront(outline) {
  // The entrance follows the chamfered Đinh Tiên Hoàng side of the lot.
  const [x,z]=outline[5], [nx,nz]=outline[0];
  const w=Math.hypot(nx-x,nz-z);
  const [tx,tz]=norm(nx-x,nz-z);
  const a=-tz,b=tx;
  const mx=(x+nx)*.5,mz=(z+nz)*.5;
  const bow=Math.max(0,...outline.slice(5).map(([px,pz])=>a*(px-mx)+b*(pz-mz)));
  return {x:mx+a*(bow+.046),z:mz+b*(bow+.046),w,a,b,heading:Math.atan2(a,b)};
}

const viewBuildings=Object.entries(outlines).map(([id,record])=>{
  const type=named[id]??'';
  // The widened game streets border three sides of the Plaza. Contract the
  // block around its centre before fitting so the southern corner keeps a
  // sidewalk along Hai Bà Trưng while the other two frontages stay clear.
  const outline=type==='plaza'
    ? record.outline.map(([x,z])=>[25+(x-18)*.80,200.5+(z-200)*.75])
    : record.outline;
  const [x,z]=average(outline);
  const {best}=frontSegments(outline);
  const radius=Math.max(4,...outline.map(([a,b])=>Math.hypot(a-x,b-z)));
  return {...record,outline,id,type,x,z,best,radius};
});

const byType=new Map(viewBuildings.filter(b=>b.type).map(b=>[b.type,b]));
const renderedOutlines=[];
export function occupiesFrontage(x,z) {
  return viewBuildings.some(b=>Math.hypot(b.x-x,b.z-z)<b.radius+3&&pointInside(x,z,b.outline));
}
export function occupiesRenderedFrontage(x,z) {
  return renderedOutlines.some(b=>Math.hypot(b.x-x,b.z-z)<b.radius+3&&pointInside(x,z,b.outline));
}
export function getRenderedOutlines() {
  return renderedOutlines;
}

export function openSpaceAt(distance,side) {
  if(distance>=209&&distance<=268)return true;
  if(side===1&&distance>=244&&distance<=636)return true;
  if(side===1&&distance>=115&&distance<=194)return true;
  if(side===-1&&distance>=1336&&distance<=1392)return true;
  return side===-1&&distance>=476&&distance<=525;
}

function movedOutline(building){
  const {outline,best}=building;
  if(['memoGate','pavilion','temple'].includes(building.type)){
    const off=Math.max(0, ...outline.map(([x,z])=>9.6-(nearestSection(x,z).position.x-x)));
    return outline.map(([x,z])=>[x-off,z]);
  }
  // The game road is wider than its contracted geographic survey. Preserve
  // the lot shape and push the front only as far as the arcade kerb requires.
  const depth=building.type==='brush'||building.type==='hoaphong'?9.1:9.6;
  const closest=Math.min(best.separation,...outline.map(([x,z])=>nearestSection(x,z).separation));
  const shift=Math.max(0,depth-closest);
  return outline.map(([x,z])=>[x-best.a*shift,z-best.b*shift]);
}

export function fitStreetOutline(outline,main){
  // Main streets are widened for the driving corridor. Move the entire
  // surveyed footprint toward the lot, testing the corner as well as the face.
  const boundary=outline.flatMap(([x,z],i)=>{
    const [a,b]=outline[(i+1)%outline.length];
    const samples=Math.max(1,Math.ceil(Math.hypot(a-x,b-z)/3));
    return Array.from({length:samples},(_,j)=>[x+(a-x)*j/samples,z+(b-z)*j/samples]);
  });
  const preferred=Math.atan2(-main.b,-main.a);
  const directions=[0,.38,-.38,.77,-.77,1.15,-1.15].map(angle=>[Math.cos(preferred+angle),Math.sin(preferred+angle)]);
  for(let shift=0;shift<=17;shift+=.5){
    for(const [dx,dz] of directions){
      const x=shift*dx,z=shift*dz;
      if(boundary.every(([a,b])=>{
        const road=nearestSection(a+x,b+z);
        return road.separation>=streetOffset(road.distance,10.4);
      }))return outline.map(([a,b])=>[a+x,b+z]);
    }
  }
  return null;
}

function joinedFace(edges,start,end){
  const a=edges[start],b=edges[end], span=a.w+b.w;
  return {...a,w:span,x:(a.x*a.w+b.x*b.w)/span,z:(a.z*a.w+b.z*b.w)/span};
}

const taper=new T.CylinderGeometry(.47,.62,1,16);
const round=new T.SphereGeometry(.5,10,8);
const rockBoulder=new T.IcosahedronGeometry(.5,0);
const capRoof=new T.CylinderGeometry(.35,.73,1,12);
const brushPoint=new T.ConeGeometry(.5,1,8);

export function makeHanoiFrontages(scene,g,village,photos) {
  renderedOutlines.length=0;
  const recordRendered=(outline)=>{
    const [x,z]=average(outline);
    const radius=Math.max(4,...outline.map(([a,b])=>Math.hypot(a-x,b-z)));
    renderedOutlines.push({outline,x,z,radius});
  };
  const {box,place,arch,rail,flat,plaster,glass,tiles,glow,roof,signage}=g;
  const labels=new Map();
  function makeSign(label,bg,fg){
    const key=[label,bg,fg].join('|');
    if(!labels.has(key))labels.set(key,signage(label,bg,fg));
    return labels.get(key);
  }
  function shell(outline,height,color){
    const shape=new T.Shape();
    outline.forEach(([x,z],i)=>i?shape.lineTo(x,-z):shape.moveTo(x,-z));
    shape.closePath();
    const geometry=new T.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false}).rotateX(-Math.PI/2);
    const uv=geometry.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*.145,uv.getY(i)*.145);
    const material=plaster.clone();
    material.color.set(color);
    const object=new T.Mesh(geometry,material);
    object.userData.sunCaster=true;
    scene.add(object);
  }
  function front(edge){
    const {x,z,a,b,heading}=edge;
    const pos=(along,depth)=>[x+b*along+a*depth,z-a*along+b*depth];
    const add=(color,along,y,depth,w,h,d,material=flat,shape=null)=>{
      const [wx,wz]=pos(along,depth);
      if(shape)place(shape,material,color,wx,y,wz,w,h,d,heading);
      else box(color,wx,y,wz,w,h,d,heading,material);
    };
    return { ...edge,pos,add,
      sign:(label,y,w,h,bg,fg,out=.19)=>add(0xffffff,0,y,out,w,h,.09,makeSign(label,bg,fg))
    };
  }
  function door(f,x,y,width,height,color,arched=false) {
    f.add(0x413e36,x,y,.08,width,height,.115,flat,arched?arch:null);
    f.add(color,x,y,.16,width*.87,height*.88,.09,glass,arched?arch:null);
    f.add(0x554d40,x,y,.231,.047,height*.89,.046);
    f.add(0x7a6b53,x,y+.25*height,.224,width*.91,.048,.037);
  }
  function articulated(f,building,height,override={}) {
    const style={...defaults[building.street],...override};
    const n=Math.max(1,Math.round((f.w-.32)/BAY));
    const floorCount=Math.max(2,Math.round(height/2.7));
    const interval=height/floorCount;
    const span=f.w/n;
    for(let level=0;level<floorCount;level++){
      const y=(level+.48)*interval;
      const archStage=style.arcades&&level===0;
      f.add(style.trim,0,level*interval+.076,.078,f.w+.03,.152,.29);
      for(let i=0;i<n;i++){
        const x=(i+.5-n*.5)*span,w=Math.min(span*(archStage?.86:.68),2.35);
        const carved=archStage||(building.street==='trang'&&level===1&&style.arcades);
        f.add(style.trim,x,y,.06,w+.22,interval*.82,.18,flat,carved?arch:null);
        door(f,x,y,w,interval*.72,style.glass,carved);
        if(level&&building.street==='west'){
          for(const side of [-1,1]){
            const shutter=x+side*w*.32;
            f.add(style.shutters,shutter,y,.244,.286*w,interval*.62,.06);
            for(let s=-1;s<=1;s++)f.add(0x667867,shutter,y+s*interval*.14,.28,.27*w,.025,.042);
          }
        }
        if(level===1&&(style.balcony||building.street==='trang')){
          const ledge=Math.min(span-.1,w+.52);
          f.add(style.trim,x,y-interval*.36,.34,ledge,.13,.69);
          f.add(0x343632,x,y-interval*.36+.47,.69,ledge,.035,.048);
          for(let j=0;j<=4;j++)f.add(0x343632,x+ledge*(j*.25-.5),y-interval*.36+.26,.69,.029,.39,.043);
          if(style.arcades)f.add(0x454432,x,y-interval*.36+.27,.7,ledge*.42,.35,.061,flat,rail);
        }
        if(style.piers&&i>0)f.add(style.trim,x-span*.5,y,.12,.23,interval*.97,.30);
      }
    }
    f.add(style.trim,0,height-.17,.15,f.w+.12,.34,.40);
    if(style.parapet)f.add(style.plaster,0,height+.19,.15,f.w,.43,.28);
  }

  const heritageBatch = village ? villageBatch(scene, village, 'Di tích ven Hồ Gươm · Đền Vua Lê & Đình Nam Hương') : null;
  function complexLandmark(b,f,outline,h) {
    switch(b.type){
      case 'memoGate':{
        const width=Math.min(f.w,7.2);
        const addV = heritageBatch ? heritageBatch.face(f) : null;
        if(addV){
          // Authentic weathered Hanoi brick & cream-stucco Tam Quan gate (Khu tưởng niệm Vua Lê)
          addV(0x8e8677,0,.22,-.22,width+1.4,.44,1.15,tile.stone);
          for(const x of [-width*.48,-width*.22,width*.22,width*.48]){
            addV(0x8c8577,x,.42,-.18,.52,.42,.56,tile.stone);
            addV(0xa46249,x,1.68,-.18,.42,2.45,.46,tile.lime);
            addV(0xd9c29c,x,2.96,-.16,.56,.20,.60,tile.trim);
            addV(0x744732,x,3.18,-.16,.40,.24,.44,tile.timber);
          }
          // Overhead carved lintel beam & side courtyard walls with coping
          addV(0xb99d79,0,2.78,-.18,width*.98,.32,.46,tile.trim);
          for(const x of [-width*.78,width*.78]){
            addV(0x888172,x,.24,-.18,width*.58,.48,.42,tile.stone);
            addV(0xa26950,x,1.22,-.18,width*.56,1.62,.32,tile.lime);
            addV(0xd6c09a,x,2.08,-.18,width*.60,.16,.42,tile.trim);
          }
        }
        for(const x of [-width*.35,0,width*.35]){
          const [wx,wz]=f.pos(x,-.19);
          curvedRoof(scene,wx,x?2.58:3.18,wz,x?2.25:3.38,1.52,.66,f.heading,0x8f4028,!x);
        }
        f.sign('KHU TƯỞNG NIỆM VUA LÊ',2.76,width*.36,.28,'#633528','#f8dfa8',.11);
        return;
      }
      case 'pavilion':
      case 'temple':{
        // Authentic open-columned Vietnamese communal house & pavilion (Đình Nam Hương & Phương đình)
        const [x,z]=average(outline);
        const low=b.type==='pavilion';
        const w=Math.max(4.4,f.w), d=low?4.4:5.4;
        const addV = heritageBatch ? heritageBatch.face({ ...f, x, z }) : null;
        if(addV){
          // Stepped carved granite podium
          addV(0x9a9384,0,.28,0,w+1.1,.56,d+1.0,tile.stone);
          addV(0xb6ad9a,0,.60,0,w+.7,.14,d+.6,tile.trim);
          // Recessed ochre-lime inner sanctuary wall with dark vermilion timber doors
          addV(0xc9ae82,0,1.88,-.38,w*.76,2.44,d*.56,tile.lime);
          addV(0x4b241c,0,1.68,d*.28-.35,w*.46,1.98,.16,tile.timber);
          for(const dx of [-w*.16,0,w*.16]){
            addV(0xd8b97c,dx,1.72,d*.28-.26,.06,1.86,.06,tile.trim);
          }
          // Perimeter lacquered ironwood columns with stone bases (chân tảng đá)
          for(const sx of [-w*.44,-w*.15,w*.15,w*.44]){
            for(const sz of [-d*.42,d*.42]){
              addV(0x958e7e,sx,.76,sz,.36,.24,.36,tile.stone);
              addV(0x6e2d22,sx,1.96,sz,.22,2.35,.22,tile.timber,1,heritageBatch.column);
            }
          }
          // Carved horizontal tie-beam fascia beneath the overhanging clay-tile eaves
          addV(0x5c261d,0,3.04,0,w+.16,.28,d+.16,tile.timber);
          addV(0xd8b674,0,3.20,0,w+.32,.12,d+.32,tile.trim);
        }
        curvedRoof(scene,x,3.24,z,w+1.65,d+1.55,low?1.60:1.90,f.heading,0x914128,low);
        if(!low){
          curvedRoof(scene,x,4.55,z,(w+1.65)*.64,(d+1.55)*.64,1.05,f.heading,0x98462c,true);
        }
        return;
      }
      case 'memorial':{
        const [x,z]=average(outline);
        const bronze=0x3d3a2c;
        const addV = heritageBatch ? heritageBatch.face({ x, z, a: 0, b: 1, heading: 0 }) : null;
        if(addV){
          addV(0x888378,0,.44,0,3.2,.88,2.6,tile.stone);
          addV(0xa49c8d,0,.96,0,2.85,.24,2.25,tile.trim);
        }
        for(const [offset,delta,height] of [[-.56,.22,1.4],[.05,-.25,1.72],[.48,.15,1.20]]){
          place(taper,flat,bronze,x+offset,1.06+height*.5,z+delta,.42,height,.37);
          place(round,flat,bronze,x+offset,1.13+height,z+delta,.32,.39,.33);
        }
        return;
      }
      case 'brush':
      case 'hoaphong':{
        const [x,z]=average(outline), brush=b.type==='brush';
        const tint=brush?0x7b7162:0x964c3a;
        const addV = heritageBatch ? heritageBatch.face({ x, z, a: 0, b: 1, heading: 0 }) : null;
        if(brush){
          // Sculpted faceted limestone rock mound (núi Độc Tôn — adapted from code-vagabond/hoguom-crossing)
          place(capRoof,flat,0x6e6a5c,x,.64,z,3.65,1.28,3.65);
          for(let k=0;k<8;k++){
            const a=k*.785, r=1.55+(k%2)*.26;
            place(rockBoulder,flat,k%2?0x666a58:0x787364,x+Math.cos(a)*r,.42+(k%3)*.14,z+Math.sin(a)*r,1.12,.72,1.04,a);
          }
          for(let k=0;k<5;k++){
            const a=k*1.25+.3, r=.95;
            place(rockBoulder,flat,0x737062,x+Math.cos(a)*r,.96,z+Math.sin(a)*r,.92,.56,.88,a+.4);
          }
        }
        const n=brush?5:3;
        let y=brush?1.36:0;
        for(let i=0;i<n;i++){
          const w=(brush?1.52:2.08)-i*(brush?.195:.32);
          const size=brush?.82:i===0?1.47:.63;
          if(addV){
            addV(tint,0,y+size*.5,0,w,size,w,tile.stone);
            addV(brush?0x9f927a:0xb4795d,0,y+size,0,w+.24,.13,w+.24,tile.trim);
          }else{
            box(tint,x,y+size*.5,z,w,size,w,0,plaster);
            box(brush?0x9f927a:0xae7157,x,y+size,z,w+.22,.12,w+.22);
          }
          if(i===0&&!brush)for(const angle of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
            place(arch,flat,0x2a2722,x+Math.sin(angle)*(w*.5+.045),y+.61,z+Math.cos(angle)*(w*.5+.045),.94,1.11,.11,angle);
          }
          y+=size;
        }
        // Sculpted lotus-bud brush tip (đỉnh ngòi bút lông) & engraved "Tả Thanh Thiên" plaque
        if(brush){
          place(round,flat,0x8c816d,x,y+.18,z,.52,.42,.52);
          place(brushPoint,flat,0x948974,x,y+.74,z,.46,1.15,.46);
          box(0xffffff,x+.62,3.45,z,1.18,.28,.06,Math.PI/2,makeSign('TẢ THANH THIÊN','#5e5344','#f2dfc0'));
        }else{
          place(taper,flat,0x9a573b,x,y+.35,z,.29,.78,.29);
        }
        return;
      }

    }
  }

  for(const building of viewBuildings){
    if(!building.type||building.type==='opera')continue;
    if(building.type==='books'||building.type==='international'||building.type==='hanoimoi')continue;
    if(Object.hasOwn(photoElevation,building.type)){
      const traced=frontSegments(building.outline);
      const original=building.type==='theatre'?theatreFront(building.outline):traced.edges[photoElevation[building.type]];
      const outline=fitStreetOutline(building.outline,original)??movedOutline(building);
      const {edges}=frontSegments(outline);
      const type=building.type;
      const face=type==='theatre'?theatreFront(outline):
        type==='congNhan'?joinedFace(edges,8,9):edges[photoElevation[type]];
      photoFrontage(scene,village,photos,g,building,outline,edges,face);
      recordRendered(outline);
      continue;
    }
    const outline=movedOutline(building);
    const traced=frontSegments(outline);
    const face=front(building.type==='theatre'?theatreFront(outline):traced.best);
    const height=(building.levels??defaults[building.street].levels)*2.58;
    complexLandmark(building,face,outline,height);
    recordRendered(outline);
  }

  // Historic Tượng đài Vua Lê Thái Tổ (16 Lê Thái Tổ, West bank — King Lê Lợi, 1428):
  // Distinctively authentic ~8.5m tall slender classical white-stone obelisk/column
  // behind the brick Tam Quan gate, topped by a compact bronze statue of King Lê holding
  // the Thuận Thiên sword pointing downward — completely distinct from Tượng đài Lý Thái Tổ!
  const gate=byType.get('memoGate');
  const gateLine=frontSegments(movedOutline(gate)).best, axis=front(gateLine);
  const addV = heritageBatch ? heritageBatch.face(gateLine) : null;
  if(addV){
    // Stepped courtyard stone terrace & tall square fluted white-stone monument pillar (cột trụ đá cao)
    addV(0x9a9181,0,.22,-4.7,6.4,.44,5.8,tile.stone);
    addV(0xb2a896,0,.64,-4.9,2.45,.42,2.35,tile.stone);
    addV(0xd6cab3,0,1.45,-4.9,1.72,1.24,1.62,tile.trim);
    addV(0xe3d8c2,0,2.14,-4.9,1.92,.18,1.82,tile.trim);
    // Tall slender iconic King Lê obelisk column rising proudly above the courtyard gate!
    addV(0xdcd0b8,0,4.25,-4.9,1.02,4.08,1.02,tile.trim);
    addV(0xe7dcc6,0,6.36,-4.9,1.26,.22,1.26,tile.trim);
    addV(0xc7baa1,0,6.60,-4.9,.92,.28,.92,tile.stone);
  }
  // Compact antique-bronze King Lê Lợi statue at the summit holding the downward Thuận Thiên sword
  axis.add(0x3a372a,0,7.38,-4.90,.54,1.26,.46,flat,taper);
  axis.add(0x454132,0,8.14,-4.89,.31,.35,.32,flat,round);
  axis.add(0x3c3728,.22,7.18,-4.62,.065,1.06,.065); // vertical downward Thuận Thiên sword
  axis.sign('VUA LÊ THÁI TỔ · 1385–1433',1.52,1.56,.28,'#5b4c39','#f8e2ae',-4.02);
  heritageBatch?.finish();
}
