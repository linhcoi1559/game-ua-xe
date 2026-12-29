import { MathUtils } from 'three';
import { frame, lanes, length, onSpeedway, onWestLake, westlakeLength, WESTLAKE_START } from '../route.js';

export const { clamp, lerp: mix } = MathUtils;
export const LENGTH = Infinity;
export const bridges = [], tunnels = [], towns = [[0,Infinity]];
export const altitude = () => 12;
export const grade = () => 0;
export const bank = () => 0;
export const tunnelShade = () => 0;
export function smooth(a,b,x) {
  const f = clamp((x-a)/(b-a),0,1);
  return f*f*(3-2*f);
}
export function ranges(d,list,pad=0) {
  return list.find(([a,b])=>d>=a-pad&&d<=b+pad) ?? null;
}
function hash(i) {
  let k=Math.imul(i^0x51b7028f,0x68e31da4);
  k=Math.imul(k^(k>>>14),0x1b56c4e9);
  return ((k^k>>>13)>>>0)/2147483648-1;
}
export function noise(x,z) {
  const i=Math.floor(x), j=Math.floor(z);
  const fx=smooth(0,1,x-i), fz=smooth(0,1,z-j);
  const k=i+j*9311;
  return mix(mix(hash(k),hash(k+1),fx),mix(hash(k+9311),hash(k+9312),fx),fz);
}

const count = Math.ceil(length*2);
const slice = length/count;
const angles = new Float64Array(count+1);
const signedAngle = (a) => Math.atan2(Math.sin(a),Math.cos(a));
for(let i=0;i<=count;i++){
  const {forward} = frame(i*slice);
  const angle = Math.atan2(forward.x,-forward.z);
  angles[i] = i ? angles[i-1]+signedAngle(angle-angles[i-1]) : angle;
}
const winding = angles[count]-angles[0];
const wlCount = Math.ceil(westlakeLength*2);
const wlSlice = westlakeLength/wlCount;
const wlAngles = new Float64Array(wlCount+1);
for(let i=0;i<=wlCount;i++){
  const {forward} = frame(WESTLAKE_START+i*wlSlice);
  const angle = Math.atan2(forward.x,-forward.z);
  wlAngles[i] = i ? wlAngles[i-1]+signedAngle(angle-wlAngles[i-1]) : angle;
}
const wlWinding = wlAngles[wlCount]-wlAngles[0];
export function heading(distance) {
  if(onSpeedway(distance))return 0;
  if(onWestLake(distance)){
    const rel = distance-WESTLAKE_START;
    const lap = Math.floor(rel/westlakeLength);
    const index = (rel-lap*westlakeLength)/wlSlice;
    const a = Math.min(wlCount-1,Math.max(0,Math.floor(index)));
    return mix(wlAngles[a],wlAngles[a+1],index-a)+lap*wlWinding;
  }
  const lap = Math.floor(distance/length);
  const index = (distance-lap*length)/slice;
  const a = Math.min(count-1,Math.floor(index));
  return mix(angles[a],angles[a+1],index-a)+lap*winding;
}
export const curve = (d) => clamp((heading(d+2)-heading(d-2))*.25,-.85/lanes,.85/lanes);

export function random(seed){
  let x=seed|0;
  return ()=>{
    x=x+0x6d2b79f5|0;
    let t=Math.imul(x^x>>>15,1|x);
    t^=t+Math.imul(t^t>>>7,61|t);
    return ((t^t>>>14)>>>0)/4294967296;
  };
}

export function roadPoint(distance,lane=0,raise=0,target){
  const point=frame(distance,lane).position;
  point.y+=raise;
  return target?target.copy(point):point;
}
