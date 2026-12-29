import * as T from 'three';
import { frame } from './route.js';
import { stalls } from './street-activity.js';

const leg=new T.CylinderGeometry(.45,.5,1,8);
const cartWheel=new T.CylinderGeometry(.5,.5,1,16).rotateZ(Math.PI/2);
const produce=new T.IcosahedronGeometry(.5,1);
const dish=new T.CylinderGeometry(.50,.40,1,12);
const spokes=Array.from({length:8},(_,i)=>{
  const panel=new T.CylinderGeometry(.038,1,.24,1,1,true,i*Math.PI/4,Math.PI/4);
  return panel;
});

const palettes={
  coffee:{ body:0x527473, canopy:0x496f68, edge:0xd4c29a, sign:'#365754' },
  tea:{ body:0x6b8a7b, canopy:0x607982, edge:0xe4d5af, sign:'#4c6c59' },
  flowers:{ body:0x817a63, canopy:0x91614f, edge:0xe0c39b, sign:'#694c48' },
  iceCream:{ body:0xe8d7ae, canopy:0xd1b975, edge:0xf0e3c9, sign:'#244869' },
  books:{ body:0x775e48, canopy:0x665e80, edge:0xc8ba99, sign:'#594b65' },
  tickets:{ body:0x786355, canopy:0x84382e, edge:0xd8bf97, sign:'#79382b' },
};

export function addStreetProps(g) {
  const {box,place,flat,glow,signage}=g;
  function localPlacement(distance,offset,rotation=0){
    const {position,angle}=frame(distance,offset);
    const yaw=angle+rotation;
    const pos=(x,z)=>[position.x+Math.cos(yaw)*x+Math.sin(yaw)*z,
      position.z-Math.sin(yaw)*x+Math.cos(yaw)*z];
    return {
      pos,
      add:(color,x,y,z,w,h,d,material=flat,shape=null)=>{
        const [wx,wz]=pos(x,z);
        if(shape)place(shape,material,color,wx,y,wz,w,h,d,yaw);
        else box(color,wx,y,wz,w,h,d,yaw,material);
      },
      plaque:(label,color,y,z,w,h)=>{
        const m=signage(label,color,'#fff0cb');
        const [x,wz]=pos(0,z);
        box(0xffffff,x,y,wz,w,h,.035,yaw,m);
      },
    };
  }
  function bench(d,side){
    const place=localPlacement(d,side*10.28,Math.PI/2);
    const a=place.add;
    for(const x of [-.76,.76]){
      a(0x9a9b86,x,.32,0,.15,.44,.46);
      a(0x747667,x,.14,0,.23,.15,.47);
    }
    a(0x91816a,0,.54,0,2.04,.107,.47);
    a(0xa08f76,0,.78,-.23,1.98,.23,.074);
    a(0x777362,-.73,.75,-.25,.081,.49,.076);
    a(0x777362,.73,.75,-.25,.081,.49,.076);
  }

  function seats(distance,side,color,tableItems) {
    const p=localPlacement(distance,side*10.42);
    const a=p.add;
    a(0x515a55,0,.38,0,.09,.55,.09,flat,leg);
    a(0x9d9c80,0,.655,0,.64,.064,.64,flat,dish);
    a(0x51554b,0,.14,0,.38,.052,.38);
    for(const x of [-.60,.60]){
      a(color,x,.36,.10,.28,.055,.26);
      for(const px of [-.096,.096])for(const pz of [-.088,.088]){
        a(color,x+px,.209,.10+pz,.044,.282,.046);
      }
    }
    if(tableItems){
      for(const [x,z] of [[-.12,-.14],[.13,.09]]){
        a(0xe2ddbc,x,.708,z,.072,.095,.072,flat,dish);
        a(0xb0864e,x,.757,z,.064,.006,.064,flat,dish);
      }
    }
  }

  function canopy(p,colors,radius) {
    const a=p.add;
    a(0x827965,.10,1.37,-.04,.057,2.53,.055,flat,leg);
    spokes.forEach((shape,i)=>a(i%2===0?colors.canopy:colors.edge,.10,2.57,-.04,radius,1.25,radius,flat,shape));
    a(colors.canopy,.10,2.75,-.04,.18,.24,.18,flat,produce);
    a(0xffdb95,0,2.48,.03,.13,.083,.124,glow,dish);
  }

  function stand(entry){
    const {d,side,kind,label}=entry;
    const paint=palettes[kind];
    // Place the open service side toward the pedestrian path and visible
    // from either approach along the road.
    const p=localPlacement(d,side*10.72,side*Math.PI*.24);
    const a=p.add;
    const width=kind==='tickets'?1.42:kind==='books'?1.31:1.16;
    const mobile=kind!=='tickets'&&kind!=='books';
    if(mobile){
      for(const x of [-width*.47,width*.47]){
        a(0x282925,x,.308,.02,.109,.42,.42,flat,cartWheel);
        a(0xa5a28e,x*1.026,.308,.02,.118,.22,.22,flat,cartWheel);
        a(0x67675d,x*1.04,.31,.020,.13,.075,.075,flat,cartWheel);
      }
      a(0x484737,0,.54,-.348,width*.93,.104,.097);
    } else {
      for(const x of [-width*.43,width*.43]){
        a(0x64584c,x,.43,.24,.066,.65,.078);
        a(0x64584c,x,.43,-.24,.066,.65,.078);
      }
    }
    a(paint.body,0,.69,0,width,.47,.61);
    a(0xd6c6a3,0,.946,0,width+.12,.071,.69);
    a(0x8b7855,0,.49,0,width+.04,.078,.64);
    p.plaque(label,kind==='tickets'?1.882:.761,kind==='tickets'?.367:.335,width*(kind==='tickets'?1.07:.92),.183,paint.sign);

    if(kind==='iceCream'){
      a(0xf0e6c8,0,1.012,-.07,width*.85,.079,.39);
      a(0xd9eeea,0,1.062,-.06,width*.79,.024,.32);
      for(let i=0;i<4;i++){
        a([0xf2ac67,0xe4cf95,0xc4dbbc,0xe5a696][i],(i-1.5)*.19,1.103,.215,.088,.099,.055,flat,dish);
      }
      canopy(p,paint,.88);
    }else if(kind==='flowers'){
      for(const [x,z,c] of [[-.36,.05,0xeec678],[0,-.07,0xc56a68],[.35,.08,0xe8dbbc]]){
        a(0x686557,x,1.14,z,.215,.37,.22,flat,dish);
        for(let j=0;j<7;j++){
          const theta=j*2.38;
          a(0x536243,x+Math.cos(theta)*.069,1.37,z+Math.sin(theta)*.063,.024,.42,.021,flat,leg);
          a(c,x+Math.cos(theta)*.12,1.49+(j%3)*.048,z+Math.sin(theta)*.103,.105,.085,.11,flat,produce);
        }
      }
      canopy(p,paint,.79);
    }else if(kind==='books'){
      const covers=[0xc98b68,0x6b8c7b,0xc8ad7e,0x736d80,0xa35f54,0xb9a98a];
      for(let i=0;i<6;i++){
        const x=(i-2.5)*.20;
        for(let row=0;row<2+(i%3);row++){
          a(0xe1cfab,x,1.003+row*.040,i%2?.069:-.06,.15,.032,.217);
          a(covers[(i+row)%covers.length],x,1.023+row*.040,i%2?.069:-.06,.168,.009,.233);
        }
      }
      a(0x765f47,0,1.24,-.257,width+.08,.058,.20);
      for(let i=0;i<5;i++)a(covers[i],(i-2)*.22,1.196,-.219,.166,.261,.045);
      canopy(p,paint,.87);
    }else if(kind==='tickets'){
      a(0x76584a,-.61,1.36,-.205,.065,.99,.068);
      a(0x76584a,.61,1.36,-.205,.065,.99,.068);
      a(0x7e5143,0,1.47,-.271,1.38,.76,.10);
      for(let i=0;i<3;i++){
        const color= [0xd0a766,0xb97957,0xb4a58b][i];
        a(color,(i-1)*.372,1.49,-.213,.30,.44,.021);
      }
      a(paint.canopy,0,1.961,-.227,width+.18,.11,.50);
    }else{
      a(0x878778,.225,1.147,-.098,.29,.391,.25,flat,dish);
      a(0xc5b799,.225,1.364,-.098,.268,.045,.246,flat,dish);
      a(0xb89a74,-.327,1.06,.037,.22,.183,.258);
      for(let i=0;i<4;i++){
        a(0xe6d2a5,-.332+i*.132,1.035,.216,.071,.104,.071,flat,dish);
        a(0xa17853,-.332+i*.132,1.092,.216,.063,.009,.063,flat,dish);
      }
      canopy(p,paint,.91);
    }
    if(kind==='coffee'||kind==='tea'){
      seats(d-1.72,side,kind==='coffee'?0x955149:0x496c85,true);
      seats(d+1.72,side,kind==='coffee'?0x3f7778:0xab5547,true);
    }
  }

  for(const entry of stalls){
    if(entry.kind==='bench')bench(entry.d,entry.side);
    else stand(entry);
  }
}
