import * as T from 'three';
import { frame, onSpeedway } from './route.js';
import { sidewalks, stalls, alongCourse } from './street-activity.js';

const box=new T.BoxGeometry(1,1,1);
const orb=new T.SphereGeometry(.5,12,8);
const limb=new T.CylinderGeometry(.43,.52,1,8);
const shadowPlane=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
const umbrella=new T.CylinderGeometry(.055,.50,.31,8);

const wardrobe=[0x445b61,0xa96b58,0xe1d2b7,0x617466,0xb7abaa,0x8a534b,0xc39156,0x42546c,0xbda981,0x6f797c];
const trousers=[0x373c40,0x77776a,0x494b55,0xb2a38e,0x55594a];
const skin=[0xb77d57,0xc89068,0xd1a27d,0xa97050,0xcb966a];

function rnd(seed) {
  let x=seed|0;
  return ()=>{
    x=x+0x6d2b79f5|0;
    let t=Math.imul(x^x>>>15,1|x);
    t^=t+Math.imul(t^t>>>7,61|t);
    return ((t^t>>>14)>>>0)/4294967296;
  };
}

function shadowMaterial() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=32;
  const ctx=canvas.getContext('2d');
  const fade=ctx.createRadialGradient(16,16,3,16,16,15);
  fade.addColorStop(0,'rgba(21,23,17,.78)');
  fade.addColorStop(.52,'rgba(21,23,17,.48)');
  fade.addColorStop(1,'rgba(21,23,17,0)');
  ctx.fillStyle=fade;
  ctx.fillRect(0,0,32,32);
  return new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false});
}

class DrawPool {
  constructor(scene) {
    const solid=new T.MeshStandardMaterial({roughness:.79});
    const light=new T.MeshBasicMaterial();
    this.bins=new Map();
    for(const [geometry,material,capacity] of [
      [box,solid,1500],[orb,solid,1800],[limb,solid,2500],
      [umbrella,solid,90],[shadowPlane,shadowMaterial(),270],
    ]){
      const mesh=new T.InstancedMesh(geometry,material,capacity);
      mesh.setColorAt(0,new T.Color());
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.instanceColor.setUsage(T.DynamicDrawUsage);
      mesh.count=0;
      mesh.frustumCulled=false;
      if(geometry===shadowPlane)mesh.renderOrder=9;
      this.bins.set(geometry,mesh);
    }
    this.lights=new T.InstancedMesh(orb,light,480);
    this.lights.setColorAt(0,new T.Color());
    this.lights.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.lights.instanceColor.setUsage(T.DynamicDrawUsage);
    this.lights.count=0;
    this.lights.frustumCulled=false;
    this.group=new T.Group();
    this.group.name='Sinh hoạt quanh Hồ Gươm';
    this.group.add(...this.bins.values(),this.lights);
    scene.add(this.group);
    this.root=new T.Matrix4();
    this.local=new T.Matrix4();
    this.world=new T.Matrix4();
    this.p=new T.Vector3();
    this.size=new T.Vector3();
    this.rotation=new T.Quaternion();
    this.up=new T.Vector3(0,1,0);
    this.euler=new T.Euler(0,0,0,'YXZ');
    this.v=new T.Vector3();
    this.color=new T.Color();
  }
  begin(){
    for(const mesh of this.bins.values())mesh.count=0;
    this.lights.count=0;
  }
  actor(x,y,z,yaw,scale=1,lean=0){
    this.rotation.setFromEuler(this.euler.set(0,yaw,lean));
    this.root.compose(this.p.set(x,y,z),this.rotation,this.size.setScalar(scale));
  }
  part(geometry,color,x,y,z,w,h,d,rx=0,ry=0,rz=0,lit=false){
    this.rotation.setFromEuler(this.euler.set(rx,ry,rz));
    this.local.compose(this.p.set(x,y,z),this.rotation,this.size.set(w,h,d));
    this.push(lit?this.lights:this.bins.get(geometry),color);
  }
  link(color,a,b,width) {
    this.v.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const height=this.v.length();
    this.rotation.setFromUnitVectors(this.up,this.v.normalize());
    this.local.compose(this.p.set((a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5),
      this.rotation,this.size.set(width,height,width));
    this.push(this.bins.get(limb),color);
  }
  push(mesh,color){
    if(mesh.count===mesh.instanceMatrix.count)return;
    const i=mesh.count++;
    mesh.setMatrixAt(i,this.world.multiplyMatrices(this.root,this.local));
    mesh.setColorAt(i,this.color.set(color));
  }
  end(){
    for(const mesh of [...this.bins.values(),this.lights]){
      mesh.instanceMatrix.needsUpdate=true;
      mesh.instanceColor.needsUpdate=true;
    }
  }
}

function face(pool,person,y,z) {
  const { complexion,shirt,id }=person;
  pool.part(orb,complexion,0,y,z,.212,.242,.212);
  pool.part(orb,id%9===0?0x74726a:0x2d2925,0,y+.075,z-.027,.225,.148,.213);
  if(id%7===0)pool.part(orb,0x423a31,0,y+.014,z-.11,.127,.182,.133);
  if(id%8===0)pool.part(box,shirt,0,y+.075,z+.092,.206,.034,.164);
}

function personPart(pool,person,phase,standing=false,sitting=false,gesture=0) {
  const seated=sitting;
  const seatDrop=seated?.225:0;
  const walk=standing?0:Math.sin(phase);
  const sway=standing?0:Math.cos(phase*2)*.021;
  const pelvis=sitting?.77-seatDrop:.93+sway;
  const shoulder=sitting?1.27-seatDrop:1.43+sway;
  const vertical=sitting?-.14:0;
  const {shirt,pants,complexion,id}=person;
  pool.part(orb,pants,0,pelvis,.004,.327,.259,.244);
  pool.part(orb,shirt,0,(shoulder+pelvis)*.5,.025-vertical*.29,.414,shoulder-pelvis+.17,.265,-vertical);
  face(pool,person,shoulder+.207,.035);
  pool.part(limb,complexion,0,shoulder+.102,.042,.091,.118,.098);
  for(const side of [-1,1]){
    const t=walk*side,kick=standing?0:Math.max(0,t)*.09;
    const reach=side===1?gesture:0;
    const arm=[side*.233,shoulder-.048,.04];
    const elbow=[side*(sitting?.238:.245),shoulder-.24+reach*.075,(seated?.17:-t*.127)+reach*.13];
    const hand=[side*(sitting?.266:.217),shoulder-(seated?.41:.47)+reach*.29,
      (seated?.25:-t*.23+.02)+reach*.29];
    pool.link(shirt,arm,elbow,.113);
    pool.link(complexion,elbow,hand,.074);
    pool.part(orb,complexion,...hand,.075,.083,.074);
    const thigh=[side*.101,pelvis-.057,0];
    const knee=[side*(sitting?.17:.10),sitting?.57-seatDrop*.44:.455+kick*.65,sitting?.32:t*.18+.034];
    const foot=[side*(sitting?.18:.10),.058+kick,sitting?.24:t*.245];
    pool.link(pants,thigh,knee,.159);
    pool.link(pants,knee,foot,.131);
    pool.part(orb,id%3===0?0xd3c7a9:0x363639,foot[0],foot[1],foot[2]+.045,.117,.082,.223);
  }
  if(!sitting&&id%5===2){
    pool.part(box,0x636063,.023,shoulder-.26,-.171,.242,.29,.105);
    pool.part(box,0x373737,-.13,shoulder-.14,.113,.032,.29,.041);
  }
}

function appearance(id,random){
  return { id,shirt:wardrobe[id%wardrobe.length],pants:trousers[(id*3)%trousers.length],
    complexion:skin[(id*7)%skin.length],height:.91+random()*.17 };
}

export class StreetLife {
  constructor(scene) {
    this.time=0;
    this.pool=new DrawPool(scene);
    this.root=this.pool.group;
    const random=rnd(47213);
    let id=1;
    this.people=sidewalks.flatMap(section=>{
      const walkers=[];
      for(let i=0;i<section.groups;){
        const pair=i%3===0&&i+1<section.groups;
        const pace=.72+random()*.73;
        const start=(i+.55)/section.groups+random()*.035;
        const odd=i%2===0;
        const sideShift=random()*.32;
        for(let j=0;j<(pair?2:1);j++){
          walkers.push({...appearance(id++,random), ...section, pace, start, odd,
            sideShift:sideShift+j*.63, swing:random()*2.9});
        }
        i+=pair?2:1;
      }
      return walkers;
    });
    this.waiting=stalls.flatMap(({d,side,kind},i)=>{
      const count=kind==='iceCream'?6:kind==='tickets'?5:kind==='books'?3:kind==='bench'?2:3;
      const counter=frame(d,side*10.72).position;
      return Array.from({length:count},(_,j)=>{
        const person=appearance(id++,random);
        const seated=kind==='bench';
        const server=!seated&&j===0;
        const dd=seated?d+(j-.5)*1.02:server?d:d-side*(.42+(j-1)*.76);
        const {position,angle}=frame(dd,side*(seated?10.25:server?11.35:9.72+(j%2)*.13));
        const facing=seated?angle+Math.PI/2:Math.atan2(counter.x-position.x,counter.z-position.z);
        return {person, kind,position, angle:facing, phase:i*1.39+j*.82, server};
      });
    });
  }
  step(dt) {
    this.time+=dt;
  }
  draw(player,camera,weather,compact) {
    const {pool,time}=this;
    const near=compact?98:151;
    const c=camera.position;
    pool.begin();
    if(onSpeedway(player.d))return;
    for(const person of this.people){
      const span=person.to-person.from;
      const raw=(person.start+time*person.pace/span)%2;
      const along=raw>1?2-raw:raw;
      const d=person.from+(person.odd?along:1-along)*span;
      if(Math.abs(alongCourse(player.d,d))>near+42)continue;
      const off=person.side*(8.44+person.sideShift+.071*Math.sin(time*.6+person.id));
      const {position,angle}=frame(d,off);
      if(position.distanceToSquared(c)>near*near)continue;
      const phase=time*(5.2+person.pace*1.12)+person.swing;
      const turn=.58*person.pace/span;
      const rotation=raw<=1
        ? Math.PI*(T.MathUtils.smoothstep(raw,1-turn,1+turn)-1+T.MathUtils.smoothstep(raw,-turn,turn))
        : Math.PI*(T.MathUtils.smoothstep(raw,1-turn,1+turn)+T.MathUtils.smoothstep(raw,2-turn,2+turn));
      pool.actor(position.x,.097,position.z,angle+rotation+(person.odd?0:Math.PI),person.height,.016*Math.sin(phase));
      pool.part(shadowPlane,0xffffff,0,-.079,0,.64,1,.72);
      personPart(pool,person,phase);
      if(weather===1&&person.id%3===0){
        pool.link(0x454846,[.22,1.02,.063],[.085,1.957,.045],.025);
        pool.part(umbrella,wardrobe[(person.id+5)%wardrobe.length],.085,1.949,.045,.87,.85,.87);
      }
    }
    for(const {person,kind,position,angle,phase,server} of this.waiting){
      if(position.distanceToSquared(c)>(near*.88)**2)continue;
      const sway=Math.sin(time*.69+phase);
      pool.actor(position.x,.097,position.z,angle+sway*.08,person.height,.013*sway);
      pool.part(shadowPlane,0xffffff,0,-.071,.02,.61,1,.72);
      const gesture=Math.pow(Math.max(0,Math.sin(time*.91+phase)),4)*(server?.94:.51);
      personPart(pool,person,phase,true,kind==='bench',gesture);
    }
    pool.end();
  }
}

