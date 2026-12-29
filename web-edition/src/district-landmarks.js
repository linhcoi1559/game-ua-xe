import frontageLots from './hanoi-frontages.json' with {type:'json'};
import {CylinderGeometry,ExtrudeGeometry,Shape} from 'three';
import {contextLandmarks} from './hanoi-context.js';
import {fitStreetOutline,frontSegments} from './hanoi-frontages.js';
import {facadeWindow,photoPanel} from './photo-frontages.js';
import {villageBatch,villageTile as tile} from './strada/village-facade.js';
import {curvedRoof} from './ho-guom-lakeside.js';

const white=0xece7d9, iron=0x32483d;
const bayCentres=(width,count)=>Array.from({length:count},(_,i)=>(i+.5-count/2)*width/count);
const dialOutline=new Shape();
dialOutline.absarc(0,0,.5,0,Math.PI*2,false);
const dial=new ExtrudeGeometry(dialOutline,{depth:1,bevelEnabled:false,curveSegments:10}).translate(0,0,-.5);

function frameWindow(add,x,y,w,h,stone,tint,arch){
  facadeWindow(add,x,y,w,h,{trim:stone,paint:iron,window:tint,arch,offset:.18});
}

function band(add,width,y,tint=white,depth=.18){
  add(tint,0,y,depth,width+.08,.19,.48,tile.trim);
  add(tint,0,y+.116,depth+.058,width+.16,.10,.55,tile.trim);
}

function plaque(g,edge,text,y,w,h,bg,fg,depth){
  const {x,z,a,b,heading}=edge;
  g.box(0xffffff,x+a*depth,y,z+b*depth,w,h,.02,heading,g.signage(text,bg,fg));
}

function buildInternational(scene,village,g,outline){
  const batch=villageBatch(scene,village,'International Centre · 17 Ngô Quyền');
  batch.shell(outline,18.25,0xe2dfd3);
  const {edges}=frontSegments(outline);
  for(const index of [0,1,2,3,4,5,8]){
    const edge=edges[index],add=batch.face(edge),w=edge.w,n=Math.max(1,Math.round(w/2.0)),pitch=w/n;
    for(const y of [.22,3.35,6.25,15.65,18.04])band(add,w,y);
    for(const x of bayCentres(w,n)){
      for(const y of [1.73,4.85])
        frameWindow(add,x,y,pitch*.79,2.56,0xa58c61,0x687674);
      for(const y of [7.41,9.28,11.13,12.98,14.84,16.96])
        frameWindow(add,x,y,pitch*.68,1.39,white,0x657979);
      add(0xe9e4da,x-pitch*.47,3.1,.345,.13,5.7,.33,tile.trim);
    }
  }
  plaque(g,edges[0],'INTERNATIONAL CENTRE',3.57,edges[0].w*.82,.41,'#dedace','#2f3e3b',.34);
  plaque(g,edges[4],'LOUIS VUITTON',3.59,edges[4].w*.72,.38,'#645445','#f6e6c7',.34);
  batch.finish();
}

function buildHotel(scene,village,g,photos,outline){
  const batch=villageBatch(scene,village,'Khách sạn Métropole · Ngô Quyền');
  batch.shell(outline,11.25,0xeae8dc);
  const {edges}=frontSegments(outline);
  for(const index of [0,1,2,3,4,5,9,10,11,16,19,20]){
    const edge=edges[index],add=batch.face(edge),w=edge.w,n=Math.max(1,Math.round(w/2.7)),pitch=w/n;
    for(const y of [3.06,5.63,8.47,11.08])band(add,w,y);
    for(const x of bayCentres(w,n)){
      for(const y of [1.57,4.24,7.03,9.80]){
        frameWindow(add,x,y,pitch*.48,y===1.57?2.07:1.60,0xf4f1e6,0x69847d,y<7.3?g.arch:undefined);
        for(const side of [-1,1])
          add(0x3c6054,x+side*pitch*.37,y,.29,pitch*.16,y===1.57?1.80:1.39,.142,tile.paint);
      }
      add(white,x-pitch*.48,5.57,.26,.21,9.61,.36,tile.trim);
      add(white,x,5.65,.43,pitch*.66,.15,.73,tile.trim);
      add(white,x,6.16,.78,pitch*.65,.10,.10,tile.trim);
      for(let i=0;i<5;i++)
        add(white,x+(i-2)*pitch*.128,5.91,.76,.071,.43,.10,tile.trim,1,batch.column);
    }
  }
  const marquee=edges[3],add=batch.face(marquee);
  add(white,0,3.67,1.02,9.2,.34,2.05,tile.trim);
  add(0x78834c,0,4.02,1.02,8.9,.42,1.82,tile.paint);
  for(const x of [-4.28,-1.43,1.43,4.28])
    add(white,x,1.79,1.82,.35,3.47,.39,tile.trim,1,batch.column);
  const image=photos.get('metropole');
  if(image)photoPanel(scene,image,[[258,258],[472,218],[478,250],[258,283]],0,3.63,4.85,.44,2.051,marquee);
  batch.finish();
}

function buildExchange(scene,village,g,photos,outline){
  const stone=0xe0ccb0,pink=0xc5ab97;
  const batch=villageBatch(scene,village,'Sở Giao dịch Chứng khoán Hà Nội');
  batch.shell(outline,10.8,pink);
  const {edges}=frontSegments(outline);
  for(const index of [0,1,3,6]){
    const edge=edges[index],add=batch.face(edge),w=edge.w,n=Math.max(2,Math.round(w/2.65)),pitch=w/n;
    add(stone,0,3.69,.11,w,7.20,.24,tile.stone);
    for(const y of [.22,3.07,7.09,10.62])band(add,w,y,stone);
    for(const x of bayCentres(w,n)){
      frameWindow(add,x,1.59,pitch*.75,2.51,stone,0x535e57);
      frameWindow(add,x,4.99,pitch*.73,2.68,white,0x687d77,g.arch);
      frameWindow(add,x,8.86,pitch*.68,2.01,pink,0x7d8886);
      add(white,x-pitch*.48,4.80,.38,.195,2.79,.24,tile.trim,1,batch.column);
    }
    add(iron,0,3.25,.65,w,.20,.97,tile.metal);
  }
  const corner=edges[11],round=batch.face(corner);
  round(stone,0,5.82,-1.23,4.7,7.9,4.7,tile.trim,1,batch.column);
  round(0xd5c2a4,0,9.92,-1.23,4.98,.28,4.97,tile.stone,1,batch.column);
  round(0xd4c0a4,0,10.03,-1.23,4.77,4.05,4.77,tile.trim,1,batch.dome);
  frameWindow(round,0,5.21,1.79,2.60,stone,0x5b7b78,g.arch);
  const image=photos.get('hanoi-stock-exchange');
  if(image)photoPanel(scene,image,[[434,526],[488,524],[491,552],[434,555]],0,2.87,1.36,.55,.46,corner);
  batch.finish();
}

function buildBank(scene,village,g,outline){
  const gray=0xc4bbac;
  const batch=villageBatch(scene,village,'Ngân hàng Nhà nước · Lý Thái Tổ');
  batch.shell(outline,10.24,gray);
  const {edges}=frontSegments(outline);
  for(const index of [11,12,14,15]){
    const edge=edges[index],add=batch.face(edge),w=edge.w,n=Math.max(3,Math.round(w/2.9)),pitch=w/n;
    for(const y of [.36,2.14,9.89])band(add,w,y,gray);
    for(const x of bayCentres(w,n)){
      frameWindow(add,x,5.38,pitch*.54,5.24,gray,0x747b71);
      add(0xcfc6b8,x-pitch*.48,5.7,.47,.40,7.60,.60,tile.stone);
      add(0xbcb2a1,x,8.54,.31,pitch*.37,.54,.22,tile.trim,1,batch.column);
    }
  }
  const corner=edges[4],rotunda=batch.face(corner);
  for(const [y,w,h] of [[10.05,7.46,.31],[10.52,7.14,.77],[11.08,6.84,.30],[11.52,6.31,.57],[11.93,5.36,.25]])
    rotunda(gray,0,y,-2.31,w,h,w,tile.stone,1,batch.column);
  for(const x of [-2.07,-.70,.70,2.07])
    rotunda(0xd2c8b8,x,5.55,.35,.29,8.04,.37,tile.stone,1,batch.column);
  plaque(g,corner,'NGÂN HÀNG NHÀ NƯỚC',9.43,6.47,.29,'#b7ada0','#534239',.50);
  batch.finish();
}

function buildOperaHotel(scene,village,g,outline){
  const cream=0xede3cd,stone=0xd6c6ac,bronze=0x685b48;
  const batch=villageBatch(scene,village,"Hôtel de l’Opéra · 29 Tràng Tiền");
  batch.shell(outline,15.05,cream);
  const {edges}=frontSegments(outline);
  for(const [index,bays] of [[0,5],[1,7],[3,7]]){
    const edge=edges[index],add=batch.face(edge),w=edge.w,pitch=w/bays;
    for(const y of [3.7,6.4,12.2,14.78])band(add,w,y,cream);
    for(const x of bayCentres(w,bays)){
      frameWindow(add,x,1.95,pitch*.72,2.9,stone,0x7f8980);
      for(const y of [5.10,8.03,10.85,13.58])
        frameWindow(add,x,y,pitch*.57,y===13.58?1.51:2.13,cream,0x7a8988);
      add(cream,x-pitch*.48,9.2,.43,.35,5.60,.42,tile.trim,1,batch.column);
    }
  }
  const main=edges[0],add=batch.face(main);
  add(bronze,0,3.34,.99,main.w*.71,.52,2.0,tile.metal);
  add(stone,0,3.81,.98,main.w*.77,.27,2.12,tile.stone);
  add(cream,0,4.08,.95,main.w*.78,.19,1.81,tile.trim);
  for(const x of [-4.9,4.9]){
    add(stone,x,1.61,1.57,.40,3.22,.41,tile.stone,1,batch.column);
    add(0x334638,x,.2,1.09,.54,.39,.54,tile.metal);
  }
  for(const x of bayCentres(main.w*.73,13))
    add(0x506344,x,4.28,1.55,.76,.40,.38,tile.paint,1,batch.dome);
  plaque(g,main,"HÔTEL DE L’OPÉRA",3.35,6.6,.33,'#695841','#f6e8c7',2.01);
  batch.finish();
}

function buildFlamingo(scene,village,g,outline){
  const plaster=0xf0e9df,stone=0xded1c1,gold=0xc6a05d;
  const batch=villageBatch(scene,village,'Tòa nhà Flamingo · 24 Tràng Tiền');
  batch.shell(outline,14.65,plaster);
  const {edges}=frontSegments(outline);
  for(const [index,bays] of [[0,5],[1,4],[3,3]]){
    const edge=edges[index],add=batch.face(edge),w=edge.w,pitch=w/bays;
    for(const y of [3.55,6.42,10.02,13.58,14.49])band(add,w,y,plaster);
    for(const x of bayCentres(w,bays)){
      frameWindow(add,x,1.86,pitch*.81,2.66,stone,0x8c9b94);
      for(const y of [5.03,8.12,11.67])
        frameWindow(add,x,y,pitch*.68,2.40,plaster,0x81938e);
      add(stone,x-pitch*.48,8.64,.34,.19,9.68,.43,tile.trim);
      add(plaster,x,9.54,.27,pitch*.83,.21,.47,tile.trim);
      for(const dx of [-.21,.21])
        add(0x585c4f,x+dx*pitch,7.25,.44,.055,.97,.078,tile.metal);
      add(0x6e7463,x,7.72,.43,pitch*.69,.055,.076,tile.metal);
      add(0x4d5c40,x,14.81,-.34,pitch*.94,.68,.67,tile.paint,1,batch.dome);
    }
  }
  plaque(g,edges[1],'FLAMINGO',14.03,5.0,.48,'#e9e0d1','#8c6b3a',.17);
  plaque(g,edges[1],'HERMÈS',3.75,3.08,.31,'#e3d6c6','#51422e',.43);
  batch.face(edges[1])(gold,0,.41,.30,edges[1].w,.072,.24,tile.metal);
  batch.finish();
}

function buildAgrexport(scene,village,photos,outline){
  const plaster=0xe9e1d2,stone=0xcfc9bb,green=0x425c50;
  const batch=villageBatch(scene,village,'Mặt tiền lịch sử · 6 Tràng Tiền');
  batch.shell(outline,8.3,plaster);
  const edge=frontSegments(outline).edges[1],add=batch.face(edge),w=edge.w;
  for(const y of [.24,3.92,7.43,8.17])band(add,w,y,stone);
  const image=photos.get('6-trang-tien');
  for(const [i,x] of bayCentres(w,4).entries()){
    const entrance=i===1||i===2;
    frameWindow(add,x,2.07,1.49,2.91,stone,green);
    frameWindow(add,x,5.77,1.14,2.19,plaster,green);
    add(plaster,x-w/8,4.46,.32,.24,6.21,.42,tile.trim);
    add(stone,x-w/8,6.87,.38,.46,.25,.49,tile.stone);
    add(stone,x,8.10,.43,1.87,.105,.08,tile.trim);
    for(const dx of [-.58,-.29,0,.29,.58])
      add(plaster,x+dx,7.88,.44,.12,.36,.14,tile.trim,1,batch.column);
    photoPanel(scene,image,[[25,20],[83,19],[87,134],[26,135]],x,5.73,1.00,1.94,.241,edge);
    if(!entrance)
      photoPanel(scene,image,[[20,232],[96,231],[97,365],[24,370]],x,1.99,1.30,2.48,.241,edge);
  }
  batch.finish();
}

function buildSteakhouse(scene,village,g,outline){
  const ochre=0xd1a161,cream=0xe7cda4,brick=0x8f5e46;
  const batch=villageBatch(scene,village,'Nhà phố · 11 Tràng Tiền');
  batch.shell(outline,7.65,ochre);
  const edge=frontSegments(outline).edges[3],add=batch.face(edge);
  add(brick,0,1.62,.10,edge.w,3.23,.22,tile.stone);
  for(const y of [.21,3.46,6.63,7.47])band(add,edge.w,y,cream);
  for(const x of bayCentres(edge.w,3)){
    frameWindow(add,x,1.58,1.02,2.48,brick,0x796a54);
    frameWindow(add,x,5.05,1.18,2.16,cream,0x7d7663,g.arch);
    add(0x564838,x,4.25,.55,1.10,.065,.07,tile.metal);
    for(const dx of [-.4,-.2,0,.2,.4])
      add(0x564838,x+dx,3.95,.55,.038,.54,.065,tile.metal);
  }
  plaque(g,edge,'EL GAUCHO',3.06,2.58,.30,'#614a3d','#e3c59a',.245);
  batch.finish();
}

function buildOperaOffices(scene,village,outline){
  const stone=0xd5c9b7,trim=0xe9dfca;
  const batch=villageBatch(scene,village,'Opera Business Centre · 60 Lý Thái Tổ');
  batch.shell(outline,23.1,stone);
  const {edges}=frontSegments(outline);
  for(const index of [7,8,9,10,11,12]){
    const edge=edges[index],add=batch.face(edge),w=edge.w,n=Math.max(1,Math.round(w/2.4));
    const pitch=w/n;
    for(const x of bayCentres(w,n))
      frameWindow(add,x,1.93,pitch*.75,2.93,trim,0x718789);
    for(let floor=0;floor<9;floor++){
      const y=4.45+floor*2.03;
      add(0x78919b,0,y,.185,w*.94,1.32,.08,tile.glass,.82);
      for(const x of bayCentres(w,n))
        add(0xc9cec9,x,y,.228,.059,1.36,.065,tile.metal);
      band(add,w,y+.82,trim,.12);
    }
    band(add,w,22.84,trim,.21);
  }
  batch.finish();
}

function buildSquareOffice(scene,village,g,outline){
  const plaster=0xd8b986,stone=0xe7d5b9,metal=0x514e43;
  const batch=villageBatch(scene,village,'63 Lý Thái Tổ · góc quảng trường');
  batch.shell(outline,20.45,plaster);
  const {edges}=frontSegments(outline);
  for(const [index,bays] of [[0,7],[1,3],[2,5]]){
    const edge=edges[index],add=batch.face(edge),w=edge.w,pitch=w/bays;
    add(stone,0,1.82,.04,w,3.64,.12,tile.stone);
    for(const y of [3.64,7.0,15.39,18.06,20.22])band(add,w,y,stone);
    for(const x of bayCentres(w,bays)){
      frameWindow(add,x,1.70,pitch*.81,2.75,stone,0x788880);
      for(const y of [5.38,8.66,11.42,14.15,16.74,19.12])
        frameWindow(add,x,y,pitch*.70,1.99,stone,0x718893);
      add(plaster,x-pitch*.49,10.34,.23,.18,12.68,.37,tile.trim);
      for(const y of [7.61,13.04])
        add(stone,x,y,.38,pitch*.75,.16,.60,tile.trim);
    }
    add(metal,0,3.79,.43,w,.26,.86,tile.metal);
  }
  const main=edges[1],add=batch.face(main);
  add(stone,0,6.54,.28,1.21,1.18,.46,tile.trim);
  plaque(g,main,'PRADA',3.80,3.42,.25,'#4c4a40','#f4e8d6',.89);
  add(0xe9e3d6,0,6.54,.535,.76,.76,.065,tile.trim,1,dial);
  add(metal,0,6.65,.575,.041,.24,.033,tile.metal);
  add(metal,.102,6.54,.575,.21,.039,.033,tile.metal);
  batch.finish();
}

function buildFormerHilton(scene,village,g,photos,outline){
  const plaster=0xe7d2a9,trim=0xede1c9,roof=0x575957;
  const batch=villageBatch(scene,village,'Khách sạn Hilton Hanoi Opera cũ · 1 Lê Thánh Tông');
  batch.shell(outline,16.14,plaster);
  const {edges}=frontSegments(outline);
  for(const index of [3,4,5,6,8,9,10,11,12,13,14,15,16]){
    const edge=edges[index],add=batch.face(edge),w=edge.w,n=Math.max(1,Math.round(w/2.58));
    const pitch=w/n;
    for(const y of [1.08,4.23,13.04,16.0])band(add,w,y,trim);
    add(roof,0,14.62,.105,w,2.72,.21,tile.roof);
    for(const x of bayCentres(w,n)){
      for(const y of [2.74,5.78,8.60,11.43,14.77])
        frameWindow(add,x,y,pitch*(y>14?.49:.62),y>14?1.34:1.95,trim,0x818780,y===2.74?g.arch:undefined);
      add(trim,x-pitch*.47,8.57,.28,.21,8.75,.39,tile.trim);
      add(0x625c4e,x,6.89,.50,pitch*.63,.066,.095,tile.metal);
    }
  }
  // The pavilion facing the square has a closed arch and a freestanding
  // pair of columns. Use the historical photograph for the small medallion.
  const front=edges[7],add=batch.face(front),w=front.w;
  add(trim,0,7.73,.16,w,15.46,.34,tile.trim);
  add(0xcbbaa0,0,7.46,.34,w*.66,9.46,.19,tile.stone,1,g.arch);
  add(0xf0dfbd,0,7.36,.45,w*.60,9.20,.16,tile.lime,1,g.arch);
  for(const x of [-w*.39,w*.39]){
    add(trim,x,7.31,.98,.63,10.4,.66,tile.trim,1,batch.column);
    add(trim,x,2.02,.98,1.00,.65,.95,tile.stone);
    add(trim,x,12.45,.98,1.02,.56,.95,tile.trim);
  }
  for(const y of [12.92,13.46,14.72,15.37])band(add,w,y,trim,.40);
  const gable=new Shape();
  gable.moveTo(-.5,-.5);
  gable.lineTo(.5,-.5);
  gable.lineTo(0,.5);
  gable.closePath();
  const pediment=new ExtrudeGeometry(gable,{depth:1,bevelEnabled:false}).translate(0,0,-.5);
  add(trim,0,16.39,.34,w+.27,2.55,.72,tile.trim,1,pediment);
  add(plaster,0,16.27,.72,w-.56,1.91,.11,tile.lime,1,pediment);
  pediment.dispose();
  const image=photos.get('hilton-opera');
  photoPanel(scene,image,[[6,4],[39,4],[38,37],[6,37]],0,9.41,1.78,1.35,.545,front);
  batch.finish();
}

function buildTranPhu(scene,village,g,outline){
  const wall=0xe4cfab,trim=0xd3b896,brick=0x986155,shutter=0x65544a,ironwork=0x315c5d;
  const batch=villageBatch(scene,village,'Trường Trần Phú – Hoàn Kiếm · 8 Hai Bà Trưng');
  batch.shell(outline,7.62,wall);
  const {edges}=frontSegments(outline);
  for(const [index,bays] of [[1,2],[3,2],[5,5],[7,2],[9,2],[10,3]]){
    const edge=edges[index],add=batch.face(edge),w=edge.w,pitch=w/bays;
    add(brick,0,.76,.057,w,1.49,.14,tile.stone);
    for(const y of [3.52,7.38])band(add,w,y,brick);
    for(const x of bayCentres(w,bays)){
      frameWindow(add,x,1.92,pitch*.55,2.2,trim,0x777c66);
      frameWindow(add,x,5.24,pitch*.58,2.92,trim,0x6a7970,g.arch);
      for(const dx of [-.38,.38])
        add(shutter,x+pitch*dx,5.02,.29,pitch*.16,2.32,.18,tile.timber);
    }
  }
  // The central pavilion and wings have separate ridges and projecting eaves.
  for(const [index,w,d,rise] of [[1,7.55,11.1,2.45],[5,14.43,8.86,2.22],[9,7.14,11.69,2.53]]){
    const {x,z,a,b,heading}=edges[index];
    g.roof(scene,x-a*d*.47,7.53,z-b*d*.47,w,d,rise,0x675450,heading);
  }
  const front=edges[5],add=batch.face(front);
  add(wall,0,7.19,.42,4.91,5.18,1.05,tile.lime);
  band(add,5.18,9.13,brick,.13);
  g.roof(scene,front.x,9.54,front.z,5.53,2.85,1.40,0x70544b,front.heading);
  frameWindow(add,0,5.64,1.60,2.39,trim,0x748079,g.arch);
  add(trim,0,8.22,1.0,.93,.93,.11,tile.trim,1,dial);
  add(shutter,0,8.22,1.08,.046,.42,.045,tile.metal);
  add(shutter,.102,8.22,1.08,.22,.044,.045,tile.metal);

  // The street gate has its own pitched roof and masonry piers.
  const depth=2.75;
  const gate={...front,x:front.x+front.a*depth,z:front.z+front.b*depth};
  const post=batch.face(gate);
  for(const side of [-1,1]){
    post(wall,side*2.66,1.59,0,.75,3.18,.76,tile.stone);
    post(trim,side*2.66,3.03,.03,1.01,.16,.97,tile.trim);
    post(ironwork,side*1.15,1.16,0,2.21,2.31,.095,tile.metal);
    post(wall,side*5.0,.49,-.02,3.92,.98,.34,tile.stone);
    for(const x of bayCentres(3.84,14))
      post(ironwork,side*5.0+x,1.44,0,.052,.95,.055,tile.metal);
    post(ironwork,side*5.0,1.88,.02,3.9,.075,.09,tile.metal);
  }
  post(brick,0,3.24,.04,6.05,.35,1.53,tile.timber);
  g.roof(scene,gate.x,3.40,gate.z,6.38,2.84,1.03,0x6c4944,gate.heading);
  plaque(g,gate,'TRẦN PHÚ – HOÀN KIẾM',2.97,4.65,.46,'#e7dfcb','#9b342e',.83);
  batch.finish();
}

function buildSunCity(scene,village,g,outline){
  const limestone=0xd6d2c0,granite=0x505653,blueGlass=0x698985;
  const batch=villageBatch(scene,village,'Sun City · 13 Hai Bà Trưng');
  batch.shell(outline,27.8,limestone);
  const {edges}=frontSegments(outline);
  for(const [index,bays] of [[0,1],[1,2],[2,2],[5,3],[6,4],[7,1],[8,5]]){
    const edge=edges[index],add=batch.face(edge),w=edge.w,pitch=w/bays;
    add(granite,0,2.13,.15,w,4.26,.32,tile.stone);
    add(granite,0,25.86,.07,w,3.90,.16,tile.roof);
    for(const y of [4.27,8.52,14.71,20.85,24.11])band(add,w,y,limestone,.29);
    for(const x of bayCentres(w,bays)){
      facadeWindow(add,x,1.96,pitch*.79,2.93,{trim:granite,paint:0x404345,window:blueGlass,offset:.32});
      for(let floor=0;floor<9;floor++){
        const y=5.70+floor*2.09;
        add(blueGlass,x,y,.19,pitch*.78,1.97,.087,tile.glass,.82);
        add(limestone,x-pitch*.44,y,.31,.17,2.09,.39,tile.trim);
        add(0xb9c5bd,x,y-.52,.26,pitch*.78,.061,.08,tile.metal);
      }
      facadeWindow(add,x,25.91,pitch*.51,2.77,{trim:limestone,window:blueGlass,offset:.12});
    }
  }
  const main=edges[8],add=batch.face(main);
  add(0x66827b,.55,3.50,.85,5.0,.093,1.71,tile.glass);
  add(granite,.55,3.48,1.63,5.12,.18,.10,tile.metal);
  plaque(g,main,'SUN CITY',3.86,3.12,.35,'#484f4a','#e9e6d8',.33);
  batch.finish();
}

function buildAcb(scene,village,g,outline){
  const plaster=0xdbd7cb,granite=0x6e655b,glass=0x6f8e97;
  const batch=villageBatch(scene,village,'ACB · 10 Phan Chu Trinh');
  batch.shell(outline,23.9,plaster);
  const {edges}=frontSegments(outline);
  for(const [index,bays] of [[0,5],[1,4],[3,3],[8,2]]){
    const edge=edges[index],add=batch.face(edge),w=edge.w,pitch=w/bays;
    add(granite,0,1.85,.10,w,3.7,.22,tile.stone);
    for(const y of [3.65,11.47,19.22,23.64])band(add,w,y,plaster,.24);
    for(const x of bayCentres(w,bays)){
      facadeWindow(add,x,1.77,pitch*.80,2.69,{trim:granite,window:glass,offset:.24});
      for(let floor=0;floor<9;floor++)
        frameWindow(add,x,4.86+floor*2.04,pitch*.49,1.35,plaster,glass);
    }
  }
  const main=edges[0],add=batch.face(main);
  add(0x5b7176,0,3.48,.86,main.w*.91,.16,1.72,tile.metal);
  add(plaster,-main.w*.32,24.5,-.43,2.27,2.4,1.2,tile.trim);
  plaque(g,main,'ACB',3.14,2.76,.35,'#e2e2da','#254d8d',.63);
  batch.finish();
}

function buildEducationNews(scene,village,g,outline){
  const plaster=0xd8c7a9,trim=0xe8dac0,shutter=0x49686a;
  const batch=villageBatch(scene,village,'Báo Giáo dục và Thời đại · 15 Hai Bà Trưng');
  batch.shell(outline,6.64,plaster);
  const {edges}=frontSegments(outline);
  for(const index of [2,3,4,5]){
    const edge=edges[index],add=batch.face(edge),w=edge.w,n=Math.max(1,Math.round(w/2.9)),span=w/n;
    for(const y of [.29,3.17,6.39])band(add,w,y,trim);
    for(const x of bayCentres(w,n)){
      frameWindow(add,x,1.54,span*.68,2.43,trim,0x70736a,g.arch);
      frameWindow(add,x,4.87,span*.48,2.13,trim,shutter);
      for(const side of [-1,1])
        add(shutter,x+side*span*.31,4.85,.34,span*.16,2.04,.13,tile.timber);
      add(trim,x-span*.48,1.62,.26,.17,2.88,.40,tile.trim);
    }
  }
  const main=edges[4],add=batch.face(main);
  add(0x5e5a4f,0,3.16,1.01,main.w+.14,.12,2.02,tile.metal);
  add(0x9b968b,0,3.24,.92,main.w,.06,1.83,tile.roof);
  for(const x of bayCentres(main.w,7)){
    add(0x51493e,x,3.18,.95,.094,.15,1.83,tile.metal);
    add(0x51493e,x,2.83,.32,.085,.57,.70,tile.metal);
  }
  g.roof(scene,main.x-main.a*2.42,6.58,main.z-main.b*2.42,main.w,5.12,1.22,0x605b54,main.heading);
  plaque(g,main,'GIÁO DỤC & THỜI ĐẠI',3.66,main.w*.69,.78,'#b89447','#752a38',.43);
  batch.finish();
}

function buildPvcomBank(scene,village,g,outline){
  const teal=0x658782,stone=0x9faaa4,dark=0x415958;
  const batch=villageBatch(scene,village,'PVcomBank · 22 Ngô Quyền');
  batch.shell(outline,21.3,stone);
  const {edges}=frontSegments(outline);
  for(const index of [0,1,2,3,4,5]){
    const edge=edges[index],add=batch.face(edge),w=edge.w;
    const bays=Math.max(1,Math.round(w/1.55));
    add(dark,0,2.12,.07,w,4.24,.16,tile.stone);
    for(const x of bayCentres(w,bays))
      add(teal,x,1.89,.19,w/bays*.94,2.90,.10,tile.glass,.80);
    for(let floor=0;floor<8;floor++){
      const y=5.29+floor*2.04;
      add(teal,0,y,.11,w+.05,1.88,.16,tile.glass,.79);
      add(0xa6b0aa,0,y+1.0,.19,w+.09,.139,.31,tile.metal);
      for(const x of bayCentres(w,bays))
        add(dark,x,y,.203,.051,1.88,.064,tile.metal);
    }
  }
  const corner=edges[2],turn=batch.face(corner);
  turn(dark,0,12.70,-2.55,6.4,18.3,6.4,tile.glass,.83,batch.column);
  for(let i=0;i<9;i++)turn(stone,0,4.0+i*2.11,-2.55,6.57,.13,6.57,tile.metal,1,batch.column);
  turn(stone,0,21.55,-2.55,6.48,.49,6.48,tile.metal,1,batch.column);
  turn(0x728c88,0,3.89,.38,6.08,.14,3.42,tile.glass,1,batch.column);
  turn(stone,0,3.77,.38,6.13,.11,3.49,tile.metal,1,batch.column);
  plaque(g,corner,'PVcomBank',20.81,4.85,.59,'#496665','#f0db8f',.73);
  batch.finish();
}

function buildTachSpaces(scene,village,g,outline){
  const chalk=0xe3dcce,beam=0x473d32;
  const batch=villageBatch(scene,village,'Tách Spaces · 20 Hai Bà Trưng');
  batch.shell(outline,6.52,chalk);
  const {edges}=frontSegments(outline);
  for(const index of [3,5]){
    const edge=edges[index],add=batch.face(edge),w=edge.w;
    frameWindow(add,0,1.69,w*.79,2.81,beam,0x7e8273,g.arch);
    frameWindow(add,0,4.71,w*.70,2.59,chalk,0x7c8980,g.arch);
    band(add,w,6.24,chalk);
    add(beam,0,3.33,.37,w,.24,.72,tile.timber);
    for(const x of bayCentres(w,3))
      add(beam,x,1.42,.281,.041,2.61,.081,tile.timber);
  }
  plaque(g,edges[3],'TÁCH SPACES',3.35,2.60,.21,'#433e37','#f5e7ca',.745);
  batch.finish();
}

function buildKimDong(scene,village,g,outline){
  const metal=0x8b9697,glass=0x577d8a;
  const batch=villageBatch(scene,village,'Rạp Kim Đồng · Hàng Bài');
  batch.shell(outline,13.51,metal);
  const {edges}=frontSegments(outline);
  const main=edges[1],add=batch.face(main);
  const w=main.w;
  add(0x617877,0,8.11,.16,w,10.36,.41,tile.glass);
  add(0x526970,0,10.18,.40,w*.95,5.63,1.19,tile.glass,.87,batch.column);
  add(metal,0,13.16,.32,w*1.03,.27,1.50,tile.metal,1,batch.column);
  for(const x of bayCentres(w,6)){
    add(metal,x,8.12,.66,.073,9.61,.14,tile.metal);
    frameWindow(add,x,1.75,w*.137,2.40,metal,glass);
  }
  for(const y of [3.85,5.58,7.43,9.34,11.29])
    add(0xb7c0bd,0,y,.54,w+.13,.091,.19,tile.metal);
  add(0x585b55,0,3.16,.85,w*.95,.24,1.69,tile.metal);
  plaque(g,main,'RẠP KIM ĐỒNG',3.18,w*.75,.23,'#4f5655','#e88e71',1.71);
  const side=edges[0],returnWall=batch.face(side);
  // The cinema auditorium has a mostly solid flank and a narrow glazed
  // strip at the Hàng Bài entrance.
  returnWall(0x737b7b,0,8.79,.074,side.w,7.95,.16,tile.metal);
  returnWall(glass,side.w*.37,7.75,.213,side.w*.24,9.0,.16,tile.glass);
  for(const y of [3.73,6.04,8.46,10.86,13.30])band(returnWall,side.w,y,metal,.13);
  batch.finish();
}

function buildTheCrown(scene,village,g,outline){
  const stone=0xe0d3b9,base=0xb3a48e,rail=0x565548;
  const batch=villageBatch(scene,village,'The Crown · góc Hàng Bài – Hai Bà Trưng');
  batch.shell(outline,18.6,stone);
  const {edges}=frontSegments(outline);
  for(const index of [0,1,2,3,4,5,9,14]){
    const edge=edges[index],add=batch.face(edge),w=edge.w;
    const bays=Math.max(1,Math.round(w/2.65)),pitch=w/bays;
    add(base,0,2.54,.09,w,5.1,.22,tile.stone);
    add(0x59584e,0,17.30,.08,w,2.58,.13,tile.roof);
    for(const y of [.31,2.88,5.07,10.05,15.75,18.39])band(add,w,y,stone);
    for(const x of bayCentres(w,bays)){
      frameWindow(add,x,2.47,pitch*.71,4.43,stone,0x79786a,g.arch);
      for(const y of [6.24,8.68,11.26,13.72,17.34])
        frameWindow(add,x,y,pitch*.66,y>16?1.43:1.85,stone,0x879188,y===6.24?g.arch:undefined);
      for(const y of [5.43,10.38]){
        add(stone,x,y,.38,pitch*.87,.14,.78,tile.trim);
        add(rail,x,y+.50,.73,pitch*.81,.052,.077,tile.metal);
        for(const dx of [-.31,-.16,0,.16,.31])
          add(rail,x+dx*pitch,y+.25,.73,.033,.46,.063,tile.metal);
      }
    }
  }
  const main=edges[0],add=batch.face(main);
  add(0x917952,0,3.66,.78,3.22,.75,1.54,tile.metal,1,batch.dome);
  plaque(g,main,'THE CROWN',3.35,2.84,.29,'#675648','#f1e2c2',.72);
  batch.finish();
}

function buildHangBaiCorner(scene,village,g,outline){
  const yellow=0xe0c79c,trim=0xf0ddbb,shutter=0x446358,base=0x544e43;
  const batch=villageBatch(scene,village,'Nhà góc Hàng Khay · 2 Hàng Bài');
  batch.shell(outline,7.28,yellow);
  const {edges}=frontSegments(outline);
  for(const [index,bays] of [[0,2],[1,6],[2,2],[3,5]]){
    const edge=edges[index],add=batch.face(edge),w=edge.w,pitch=w/bays;
    add(base,0,.29,.10,w,.57,.25,tile.stone);
    for(const y of [3.40,6.96])band(add,w,y,trim);
    for(const x of bayCentres(w,bays)){
      frameWindow(add,x,1.70,pitch*.73,2.64,trim,0x758279);
      frameWindow(add,x,5.15,pitch*.45,2.39,trim,shutter);
      for(const side of [-1,1])
        add(shutter,x+side*pitch*.33,5.13,.36,pitch*.17,2.22,.16,tile.timber);
      add(yellow,x-pitch*.48,5.29,.28,.23,3.05,.39,tile.trim);
      if(index!==1)continue;
      add(trim,x,4.02,.53,pitch*.90,.105,.98,tile.trim);
      for(const dx of [-.32,-.16,0,.16,.32])
        add(shutter,x+dx*pitch,4.36,.96,.041,.58,.055,tile.metal);
      add(shutter,x,4.68,.96,pitch*.88,.063,.09,tile.metal);
    }
  }
  const main=edges[1],end=edges[0];
  g.roof(scene,end.x-end.a*8.37,7.20,end.z-end.b*8.37,5.30,16.83,1.55,0x65564d,end.heading);
  plaque(g,main,"McDonald's",3.18,4.48,.37,'#4e453d','#f6ca54',.31);
  batch.finish();
}

function buildHouse1886(scene,village,g,outline){
  const plaster=0xd5b786,trim=0xe0c69c,green=0x3f5650;
  const batch=villageBatch(scene,village,'Nhà cổ · 3 Hàng Khay');
  batch.shell(outline,8.36,plaster);
  const edge=frontSegments(outline).edges[0],add=batch.face(edge),w=edge.w;
  for(const y of [3.20,5.30,7.66,8.11])band(add,w,y,trim);
  for(const x of bayCentres(w,3)){
    for(const y of [4.18,6.49]){
      frameWindow(add,x,y,w*.20,1.71,trim,green);
      add(green,x,y,.245,w*.16,1.54,.075,tile.timber);
      for(let slat=0;slat<7;slat++)
        add(0x526354,x,y-.64+slat*.20,.302,w*.154,.037,.04,tile.timber);
    }
    add(trim,x-w*.156,5.81,.31,.11,3.9,.30,tile.trim);
  }
  frameWindow(add,0,1.65,w*.74,2.53,trim,0x777d70);
  plaque(g,edge,'1886',7.83,.74,.25,'#d6bb8b','#705e44',.53);
  batch.finish();
}

function buildHangKhayShop(scene,village,g,outline,hotel){
  const plaster=hotel?0xdfd1b6:0xded2b6,leaf=0x829178,metal=0x49594c;
  const batch=villageBatch(scene,village,hotel?'Silk Path Boutique · 21 Hàng Khay':'S’Patisserie · 17 Hàng Khay');
  const height=hotel?12.75:8.84;
  batch.shell(outline,height,plaster);
  const edge=frontSegments(outline).edges[0],add=batch.face(edge),w=edge.w;
  for(const y of [3.38,6.07,8.76])band(add,w,y,plaster);
  for(const y of (hotel?[4.92,7.53,10.15,11.91]:[4.92,7.40])){
    frameWindow(add,0,y,w*.67,1.92,plaster,0x808b81,hotel?g.arch:undefined);
    add(plaster,0,y-.98,.35,w*.75,.12,.53,tile.stone);
  }
  if(hotel){
    frameWindow(add,0,1.66,w*.75,2.79,plaster,0x888674,g.arch);
    for(const side of [-1,1]){
      add(plaster,w*.43*side,1.68,.64,.22,2.92,.24,tile.stone,1,batch.column);
      add(plaster,w*.43*side,3.10,.65,.44,.18,.43,tile.trim);
    }
    add(plaster,0,3.39,.56,w+.18,.17,.85,tile.stone);
    band(add,w,12.55,plaster);
    plaque(g,edge,'SILK PATH',3.25,w*.61,.24,'#65594a','#f8e8cf',.998);
  }else{
    add(leaf,0,1.52,.10,w,3.04,.23,tile.paint);
    facadeWindow(add,-w*.19,1.68,w*.42,2.32,{trim:leaf,paint:metal,window:0x798678,offset:.23});
    facadeWindow(add,w*.27,1.68,w*.31,2.32,{trim:leaf,paint:metal,window:0x88927d,offset:.23});
    add(leaf,0,3.02,.38,w,.35,.52,tile.paint);
    plaque(g,edge,'S’PATISSERIE',3.03,w*.89,.24,'#7b8b74','#f3e4a9',.655);
  }
  batch.finish();
}

function buildBaTrieuCorner(scene,village,g,outline){
  const chalk=0xe9e3d5,stone=0xd6cdb9,metal=0x6d6b5d;
  const batch=villageBatch(scene,village,'Nhà Hanoi Tourist · 1 Bà Triệu');
  batch.shell(outline,12.76,chalk);
  const {edges}=frontSegments(outline);
  for(const [index,n] of [[0,4],[3,5],[4,5],[5,2],[6,4]]){
    const edge=edges[index],add=batch.face(edge),w=edge.w,pitch=w/n;
    for(const y of [.34,3.43,11.23,12.51])band(add,w,y,stone);
    for(const x of bayCentres(w,n)){
      frameWindow(add,x,1.92,pitch*.74,3.15,stone,0x8d9485,g.arch);
      for(const y of [4.97,7.46,9.95]){
        frameWindow(add,x,y,pitch*.58,1.75,chalk,0x768780);
        add(chalk,x,y-1.00,.42,pitch*.75,.14,.89,tile.stone,1,batch.column);
        for(const dx of [-.28,-.14,0,.14,.28])
          add(metal,x+dx*pitch,y-.72,.86,.034,.44,.067,tile.metal);
        add(metal,x,y-.47,.84,pitch*.64,.054,.075,tile.metal);
      }
    }
  }
  plaque(g,edges[6],'UNIQLO',3.66,1.6,.42,'#a9292e','#fff2de',.50);
  batch.finish();
}

function buildHangTrongPost(scene,village,g,outline){
  const ochre=0xd5a77c,trim=0xe2be91,green=0x3d645d,slate=0x586368;
  const batch=villageBatch(scene,village,'Bốt Hàng Trống · Tràng Thi – Lê Thái Tổ');
  batch.shell(outline,6.50,ochre);
  const {edges}=frontSegments(outline);
  for(const [index,n] of [[0,4],[2,5],[6,3]]){
    const edge=edges[index],add=batch.face(edge),w=edge.w,pitch=w/n;
    for(const y of [.35,3.20,6.23])band(add,w,y,trim);
    for(const x of bayCentres(w,n)){
      frameWindow(add,x,1.69,pitch*.63,2.44,trim,green,g.arch);
      frameWindow(add,x,4.79,pitch*.54,2.45,trim,green);
      add(green,x,4.74,.255,pitch*.43,2.32,.098,tile.timber);
      for(let i=0;i<8;i++)add(0x56746a,x,3.83+i*.27,.326,pitch*.42,.043,.047,tile.timber);
      add(trim,x-pitch*.45,4.54,.27,.17,3.19,.41,tile.trim);
    }
  }
  const facade=batch.face(edges[1]);
  const mansard=new CylinderGeometry(.31,.5,1,4).rotateY(Math.PI/4).scale(Math.SQRT2,1,Math.SQRT2);
  for(const x of [-1.91,1.91]){
    facade(ochre,x,3.21,.20,1.77,6.42,.41,tile.lime);
    facadeWindow(facade,x,1.76,.90,2.45,{trim,window:green,arch:g.arch,offset:.42});
    facadeWindow(facade,x,4.62,.89,2.28,{trim,window:green,offset:.42});
    facade(trim,x,3.24,.57,1.63,.15,.84,tile.trim);
    facade(trim,x,6.45,.04,2.00,.22,1.68,tile.trim);
    facade(slate,x,7.46,-.03,1.83,1.95,1.55,tile.roof,1,mansard);
    facade(trim,x,7.65,.74,.50,.50,.10,tile.trim,1,dial);
    facade(slate,x,7.65,.80,.34,.34,.035,tile.metal,1,dial);
  }
  mansard.dispose();
  frameWindow(facade,0,1.70,1.72,2.82,trim,0x52645a,g.arch);
  g.roof(scene,edges[1].x+edges[1].a*.18,3.52,edges[1].z+edges[1].b*.18,2.57,1.45,.71,0x6d5d51,edges[1].heading);
  facade(0x4d594f,0,3.15,.51,2.58,.12,1.00,tile.metal);
  const turret=new CylinderGeometry(.035,.50,1,20);
  facade(ochre,0,6.46,-1.32,1.67,2.61,1.59,tile.lime,1,batch.column);
  facade(0x8f5249,0,8.89,-1.32,1.75,2.31,1.75,tile.roof,1,turret);
  turret.dispose();
  batch.finish();
}

function buildWestLake(scene,village,g,sites){
  if(sites.newspaper){
    const edge=frontSegments(sites.newspaper).edges[1];
    const batch=villageBatch(scene,village,'Báo Hànộimới · 44 Lê Thái Tổ');
    const plaster=0xe5b34c,trim=0xf8f1df,green=0x16442f;
    batch.shell(sites.newspaper,9.05,plaster);
    const w=edge.w,add=batch.face(edge),pitch=w/5;
    for(const y of [.32,3.3,5.99,8.78])band(add,w,y,trim);
    for(const x of bayCentres(w,5)){
      for(const y of [1.72,4.57,7.23]){
        frameWindow(add,x,y,pitch*.56,y===1.72?2.70:1.96,trim,green,y===1.72?g.arch:undefined);
        if(y===1.72)continue;
        for(const side of [-1,1])
          add(green,x+side*pitch*.39,y,.33,pitch*.18,1.84,.16,tile.timber);
      }
      add(trim,x-pitch*.47,4.64,.35,.19,8.10,.38,tile.trim);
    }
    add(0x1e4a35,0,3.23,.78,w*.66,.17,1.59,tile.metal);
    for(const x of bayCentres(w*.61,5))
      add(0x28362e,x,2.90,.53,.092,.52,.90,tile.metal);
    // Iconic crimson-framed Báo Hànộimới street newspaper display case (44 Lê Thái Tổ)
    add(0xa8251e,w*.37,1.42,.47,2.30,1.42,.15,tile.paint);
    for(const x of [.15,.92,1.69])
      add(0xf6f0e2,w*.37+x-.92,1.42,.56,.62,.96,.024,tile.trim);
    plaque(g,edge,'BÁO HÀNỘIMỚI',3.56,4.05,.48,'#9e251d','#fae5a8',.74);
    g.roof(scene,edge.x-edge.a*2.2,9.01,edge.z-edge.b*2.2,w+.48,5.4,1.85,0xa43a20,edge.heading);
    batch.finish();
  }

  if(sites.highlandsLake){
    const main=frontSegments(sites.highlandsLake).edges[1];
    const batch=villageBatch(scene,village,'Biệt thự · 38–40 Lê Thái Tổ');
    const plaster=0xe4b654,trim=0xf8f1df,green=0x17452f;
    batch.shell(sites.highlandsLake,7.45,plaster);
    const {edges}=frontSegments(sites.highlandsLake);
    for(const [index,n] of [[0,3],[1,5],[2,3]]){
      const edge=edges[index],add=batch.face(edge),w=edge.w,pitch=w/n;
      for(const y of [.29,3.52,6.92,7.32])band(add,w,y,trim);
      for(const x of bayCentres(w,n)){
        frameWindow(add,x,1.76,pitch*.74,2.56,trim,0x495b53,g.arch);
        frameWindow(add,x,5.22,pitch*.54,2.45,trim,green,g.arch);
        for(const side of [-1,1])
          add(green,x+side*pitch*.36,5.20,.32,pitch*.17,2.18,.14,tile.timber);
        add(trim,x-pitch*.46,5.22,.31,.18,3.02,.37,tile.trim);
        add(0x242f2a,x,4.12,.69,pitch*.76,.071,.084,tile.metal);
        for(const side of [-.25,0,.25])
          add(0x242f2a,x+side*pitch,3.92,.69,.040,.38,.064,tile.metal);
      }
    }
    const add=batch.face(main);
    add(0x8a2820,0,3.48,.58,main.w*.82,.27,1.16,tile.metal);
    plaque(g,main,'HIGHLANDS COFFEE',3.50,main.w*.63,.28,'#84251e','#faeed6',1.17);
    g.roof(scene,main.x-main.a*3.6,7.42,main.z-main.b*3.6,main.w+.44,7.8,1.75,0xa23a22,main.heading);
    batch.finish();
  }

  if(sites.theodore){
    const main=frontSegments(sites.theodore).edges[3];
    const batch=villageBatch(scene,village,'22–32 Lê Thái Tổ · Kiến trúc Pháp cổ');
    const plaster=0xe2bd6c,trim=0xf8f2e2,iron=0x262c28;
    batch.shell(sites.theodore,16.4,plaster);
    const {edges}=frontSegments(sites.theodore);
    for(const [index,n] of [[2,3],[3,15],[4,3],[9,4]]){
      const edge=edges[index],add=batch.face(edge),w=edge.w,pitch=w/n;
      add(0xaa9c84,0,1.67,.09,w,3.3,.21,tile.stone);
      for(const y of [3.35,5.92,10.40,12.75,15.90,16.27])band(add,w,y,trim);
      for(const x of bayCentres(w,n)){
        frameWindow(add,x,1.72,pitch*.79,2.78,trim,0x495b54,g.arch);
        for(const y of [4.68,7.10,9.35,11.67,14.31]){
          frameWindow(add,x,y,pitch*.56,1.95,trim,0x3d5852,y===7.10||y===14.31?g.arch:undefined);
          // Classic Hanoi emerald-green shutters on warm butter-yellow facade
          for(const sd of [-1,1])
            add(0x184730,x+sd*pitch*.36,y,.26,pitch*.14,1.82,.10,tile.timber);
        }
        add(trim,x-pitch*.47,8.34,.31,.28,9.82,.40,tile.trim);
        for(const y of [6.17,10.77,13.33]){
          add(trim,x,y,.49,pitch*.85,.14,.94,tile.stone,1,batch.column);
          add(iron,x,y+.50,.92,pitch*.83,.059,.071,tile.metal);
          for(const dx of [-.30,-.15,0,.15,.30])
            add(iron,x+dx*pitch,y+.26,.92,.036,.42,.062,tile.metal);
          add(0x2a5730,x-pitch*.21,y+.27,.82,pitch*.32,.38,.32,tile.paint,1,batch.dome);
        }
      }
    }
    const add=batch.face(main);
    add(0x4b4133,0,3.19,.78,7.5,.21,1.60,tile.metal);
    plaque(g,main,'LÊ THÁI TỔ · HOÀN KIẾM',3.48,5.8,.36,'#523d28','#f8e8c0',.48);
    batch.finish();
  }
}

function buildLakeEdge(scene,village,g,sites){
  const make=(outline,name,height,base,accent,sign)=>{
    if(!outline)return;
    const {edges}=frontSegments(outline);
    const main=edges.find(e=>e.w>2.7&&e.facing>.25)??edges[0];
    const batch=villageBatch(scene,village,name);
    batch.shell(outline,height,base);
    const visible=edges.filter(e=>e===main||e.w>2.2);
    const levels=Math.max(2,Math.round(height/2.95));
    const floorH=height/levels;
    for(const edge of visible){
      const add=batch.face(edge), n=Math.max(1,Math.min(7,Math.round(edge.w/2.4))), pitch=edge.w/n;
      for(let lv=0;lv<=levels;lv++)band(add,edge.w,lv===0?.24:lv===levels?height-.24:lv*floorH,accent);
      for(const x of bayCentres(edge.w,n)){
        for(let lv=0;lv<levels;lv++){
          const y=(lv+.5)*floorH;
          const winW=Math.min(pitch*.58,1.45);
          frameWindow(add,x,y,winW,floorH*(lv===0?.72:.62),accent,0x45605b,lv===0||lv===1?g.arch:undefined);
          if(lv>0&&pitch>1.8){
            for(const side of [-1,1])
              add(0x234c3b,x+side*(winW*.5+.18),y,.24,.26,floorH*.56,.08,tile.timber);
            add(accent,x,y-floorH*.34,.42,Math.min(pitch*.78,winW+.42),.11,.56,tile.trim);
            add(0x272d29,x,y-floorH*.34+.42,.68,Math.min(pitch*.76,winW+.40),.045,.05,tile.metal);
          }
        }
        if(n>1)add(accent,x-pitch*.48,height*.5,.22,.16,height*.94,.28,tile.trim);
      }
    }
    if(sign)plaque(g,main,sign,Math.min(3.34,floorH+.18),Math.min(main.w*.7,5.7),.33,'#4d4235','#f6ebd0',.38);
    batch.finish();
  };
  // Iconic Nhà hàng Thủy Tạ (Lê Thái Tổ): gleaming white curved Art-Deco lakeside
  // pavilion extending over Hồ Gươm water on white piers with double-tier emerald
  // turquoise curved pagoda tiled roofs & riverside terrace!
  if(sites.thuyTa){
    const outline=sites.thuyTa,batch=villageBatch(scene,village,'Nhà hàng Thủy Tạ · Lê Thái Tổ');
    const whiteWall=0xf3efe4, jadeTile=0x2a6d62, trim=0xfaf6ec;
    batch.shell(outline,4.25,whiteWall);
    const {edges}=frontSegments(outline),edge=edges.find(e=>e.w>4)??edges[0],add=batch.face(edge);
    for(const y of [.28,3.72,4.15])band(add,edge.w,y,trim);
    for(const x of bayCentres(edge.w,6)){
      frameWindow(add,x,1.88,Math.min(1.22,edge.w/6.5),2.55,trim,0x2c5652,g.arch);
      add(trim,x-edge.w/12,1.90,.30,.18,2.95,.26,tile.trim,1,batch.column);
    }
    // Iconic lakeside curved terrace & white piers cantilevered out over Hồ Gươm water
    const [tx,tz]=outline.reduce(([x,z],[px,pz])=>[x+px/outline.length,z+pz/outline.length],[0,0]);
    const lakeAdd=batch.face({x:tx+3.2,z:tz,a:1,b:0,heading:Math.PI/2,w:11.0});
    lakeAdd(whiteWall,0,.38,.9,12.2,.42,4.8,tile.stone,.96);
    lakeAdd(trim,0,1.02,3.15,12.2,.12,.14,tile.trim,.98);
    for(const lx of [-5.2,-2.6,0,2.6,5.2]){
      lakeAdd(trim,lx,-.35,2.95,.34,1.35,.34,tile.stone,.94,batch.column);
      lakeAdd(trim,lx,2.10,2.95,.26,3.25,.26,tile.trim,.96,batch.column);
      lakeAdd(trim,lx,.70,3.15,.08,.56,.08,tile.trim,.92);
    }
    lakeAdd(whiteWall,0,3.88,.9,12.4,.36,5.1,tile.trim,.98);
    plaque(g,edge,'NHÀ HÀNG THỦY TẠ',3.58,Math.min(5.6,edge.w*.74),.46,'#1f5e53','#f6eccf',.44);
    batch.finish();
    // Signature double-tier emerald-jade curved pagoda roofs (mái ngói xanh Thủy Tạ)
    curvedRoof(scene,tx+1.2,4.18,tz,10.8,14.2,1.65,0,jadeTile,false);
    curvedRoof(scene,tx+1.2,5.38,tz,6.6,9.2,1.25,0,0x246258,true);
  }
  make(sites.apricot,'Apricot Hotel · 136 Hàng Trống',22.8,0xf2ede0,0xfaf6ec,'APRICOT HOTEL');
  make(sites.noteCoffee,'The Note Coffee · 64 Lương Văn Can',10.8,0xd49a4c,0xf6e6c6,'THE NOTE COFFEE');
  // Iconic tiered cantilevered "Hàm Cá Mập" (1–3–5 / 7–9 Đinh Tiên Hoàng) overlooking
  // Quảng trường Đông Kinh Nghĩa Thục with stepped café balconies & glowing LED screen!
  if(sites.squareScreen){
    const outline=sites.squareScreen,batch=villageBatch(scene,village,'Tòa nhà Hàm Cá Mập · Đông Kinh Nghĩa Thục');
    const cream=0xebe1cc, ochre=0xdcb05c, darkGlass=0x2a3b40, iron=0x252a2b;
    batch.shell(outline,13.6,cream);
    const {edges}=frontSegments(outline);
    const main=edges.find(e=>e.w>4&&e.facing>.2)??edges[0];
    for(const edge of edges.filter(e=>e===main||e.w>2.8)){
      const add=batch.face(edge), w=edge.w;
      // Stepped overhanging tiered shark-jaw terrace decks (tầng bậc đặc trưng Hàm Cá Mập!)
      for(const [lv,y,proj] of [[0,3.4,1.15],[1,6.8,1.55],[2,10.2,1.95],[3,13.4,1.65]]){
        add(cream,0,y,proj*.5,w+.9,.36,proj,tile.trim,.98);
        add(ochre,0,y-.18,proj*.95,w+.95,.14,.16,tile.paint,.94);
        add(darkGlass,0,y-1.65,.12,w*.92,2.75,.14,tile.glass,.72);
        // Panoramic rooftop & terrace balustrades
        add(iron,0,y+.78,proj-.08,w+.7,.06,.06,tile.metal,.88);
        for(let i=-4;i<=4;i++)add(iron,i*w*.11,y+.40,proj-.08,.04,.74,.04,tile.metal,.82);
        if(lv===1&&edge===main)add(0x962520,0,y-.28,proj+.35,w*.86,.26,.78,tile.paint,.92);
      }
    }
    batch.finish();
    plaque(g,main,'HIGHLANDS COFFEE · HỒ GƯƠM',6.58,Math.min(main.w*.84,7.4),.52,'#8e211b','#fae8c0',1.78);
    plaque(g,main,'ĐÔNG KINH NGHĨA THỤC · HÀ NỘI',11.65,Math.min(main.w*.92,8.2),2.15,'#15355a','#f6e6a8',2.08);
  }
  make(sites.squareCoffee,'Café góc quảng trường · Đông Kinh Nghĩa Thục',8.8,0xdfa94b,0xf6e6c4,'CÀ PHÊ BỜ HỒ');
  make(sites.squareCorner,'Dãy phố Cầu Gỗ · Đông Kinh Nghĩa Thục',11.6,0xdc9f52,0xf4dfb8,'PHỐ CẦU GỖ');
}

export function prepareDistrictSites(){
  const original=frontageLots[858616440].outline;
  const international=fitStreetOutline(original,frontSegments(original).edges[4])??original;
  const dx=international[0][0]-original[0][0],dz=international[0][1]-original[0][1];
  const hotel=contextLandmarks.hotel.map(([x,z])=>[x+dx,z+dz]);
  const base=contextLandmarks.exchange;
  const exchange=fitStreetOutline(base,frontSegments(base).edges[0])??base;
  const {operaHotel,flamingo,agrexport,operaOffices,steakhouse,operaSquareOffice,formerHilton,
    tranPhu,sunCity,acb,educationNews,pvcomBank,tachSpaces,kimDong,theCrown,
    hangBaiCorner,house1886,patisserie,silkPath,baTrieuCorner,hangTrongPost,
    theodore,highlandsLake,newspaper,apricot,thuyTa,noteCoffee,squareCoffee,squareCorner,squareScreen}=contextLandmarks;
  const align=(outline,edge)=>fitStreetOutline(outline,frontSegments(outline).edges[edge]);
  // Move the two adjoining lots as a block so the shared wall stays joined.
  const block=[...operaOffices,agrexport[1],agrexport[0]];
  const fitted=fitStreetOutline(block,frontSegments(operaOffices).edges[12]);
  const east=fitted?{
    operaOffices:fitted.slice(0,operaOffices.length),
    agrexport:[fitted.at(-1),fitted.at(-2),fitted.at(-3),fitted[0]],
  }:{};
  const hangKhayCorner=fitStreetOutline([...hangBaiCorner,...house1886],frontSegments(hangBaiCorner).edges[1]);
  const corner=hangKhayCorner?{
    hangBaiCorner:hangKhayCorner.slice(0,hangBaiCorner.length),
    house1886:hangKhayCorner.slice(hangBaiCorner.length),
  }:{};
  return {international,hotel,exchange,bank:contextLandmarks.bank,...east,
    operaHotel:align(operaHotel,0),flamingo:align(flamingo,1),steakhouse:align(steakhouse,3),
    operaSquareOffice:align(operaSquareOffice,1),formerHilton:align(formerHilton,7),
    tranPhu:align(tranPhu,5),sunCity:align(sunCity,8),acb:align(acb,0),
    educationNews:align(educationNews,4),pvcomBank:align(pvcomBank,4),tachSpaces:align(tachSpaces,3),
    kimDong:align(kimDong,0),theCrown:align(theCrown,1),...corner,
    patisserie:align(patisserie,0),silkPath:align(silkPath,0),
    baTrieuCorner:align(baTrieuCorner,6),hangTrongPost:align(hangTrongPost,0),
    theodore:align(theodore,3),highlandsLake:align(highlandsLake,1),newspaper:align(newspaper,1),
    apricot:align(apricot,0),
    thuyTa:thuyTa.map(([x,z])=>[x+4.2,z]),
    noteCoffee:align(noteCoffee,1),
    squareCoffee:align(squareCoffee,0), squareCorner:align(squareCorner,0),
    squareScreen:align(squareScreen,0)};
}

export function makeDistrictLandmarks(scene,village,g,photos,sites){
  buildInternational(scene,village,g,sites.international);
  buildHotel(scene,village,g,photos,sites.hotel);
  buildExchange(scene,village,g,photos,sites.exchange);
  buildBank(scene,village,g,sites.bank);
  if(sites.operaHotel)buildOperaHotel(scene,village,g,sites.operaHotel);
  if(sites.flamingo)buildFlamingo(scene,village,g,sites.flamingo);
  if(sites.agrexport)buildAgrexport(scene,village,photos,sites.agrexport);
  if(sites.steakhouse)buildSteakhouse(scene,village,g,sites.steakhouse);
  if(sites.operaOffices)buildOperaOffices(scene,village,sites.operaOffices);
  if(sites.operaSquareOffice)buildSquareOffice(scene,village,g,sites.operaSquareOffice);
  if(sites.formerHilton)buildFormerHilton(scene,village,g,photos,sites.formerHilton);
  if(sites.tranPhu)buildTranPhu(scene,village,g,sites.tranPhu);
  if(sites.sunCity)buildSunCity(scene,village,g,sites.sunCity);
  if(sites.acb)buildAcb(scene,village,g,sites.acb);
  if(sites.educationNews)buildEducationNews(scene,village,g,sites.educationNews);
  if(sites.pvcomBank)buildPvcomBank(scene,village,g,sites.pvcomBank);
  if(sites.tachSpaces)buildTachSpaces(scene,village,g,sites.tachSpaces);
  if(sites.kimDong)buildKimDong(scene,village,g,sites.kimDong);
  if(sites.theCrown)buildTheCrown(scene,village,g,sites.theCrown);
  if(sites.hangBaiCorner)buildHangBaiCorner(scene,village,g,sites.hangBaiCorner);
  if(sites.house1886)buildHouse1886(scene,village,g,sites.house1886);
  if(sites.patisserie)buildHangKhayShop(scene,village,g,sites.patisserie,false);
  if(sites.silkPath)buildHangKhayShop(scene,village,g,sites.silkPath,true);
  if(sites.baTrieuCorner)buildBaTrieuCorner(scene,village,g,sites.baTrieuCorner);
  if(sites.hangTrongPost)buildHangTrongPost(scene,village,g,sites.hangTrongPost);
  buildWestLake(scene,village,g,sites);
  buildLakeEdge(scene,village,g,sites);
}
