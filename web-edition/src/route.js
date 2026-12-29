import * as THREE from 'three';
import geo from './hanoi-map.json' with { type: 'json' };

const gps = [
  [21.02813,105.85123],[21.02853,105.85121],[21.02936,105.85116],
  [21.03047,105.85108],[21.03136,105.85100],[21.03164,105.85116],
  [21.03181,105.85145],[21.03186,105.85199],[21.03168,105.85295],
  [21.03133,105.85333],[21.03074,105.85366],[21.03037,105.85389],
  [21.02882,105.85381],[21.02733,105.85357],[21.02585,105.853328],
  [21.025584,105.853358],[21.025435,105.853552],[21.025248,105.854],[21.02492,105.85515],
  // The route passes the open side of the Opera House square before joining
  // Phan Chu Trinh. Avoid following the individual traffic-island corners.
  [21.024525,105.85656],[21.024463,105.85678],[21.024373,105.85698],
  [21.024225,105.857116],[21.024047,105.857144],[21.023825,105.857094],
  [21.023522,105.857],[21.023371,105.856912],[21.023209,105.856784],
  [21.02315,105.856586],[21.023196,105.856364],[21.02354,105.85537],
  [21.024088,105.85344],[21.024238,105.85316],[21.024444,105.85306],
  [21.02478,105.85308],[21.025136,105.85310],[21.025341,105.85306],[21.025565,105.85284],
  [21.02574,105.85227],[21.025846,105.85188],[21.025995,105.85164],
  [21.026257,105.85152],[21.02678,105.85144],
  [21.02744,105.85130],[21.02789,105.85118],
];

export const toWorld = ([lat, lon]) => new THREE.Vector3(
  (lon - 105.853) * 50000, 0, (21.0285 - lat) * 53500
);

export const road = new THREE.CatmullRomCurve3(gps.map(toWorld), true, 'centripetal');
road.arcLengthDivisions = 2200;
export const length = road.getLength();
export const lanes = 7;
export const lake = geo.lake;
// The closed proving ground occupies its own distance range on the Hà Nội map.
import {
  WESTLAKE_START, onWestLake, westlakeLength, westlakeLap, westlakeRoad,
  westlakeFrame, westlakeRoadHalfWidth, westlakeStreetOffset, westlakeStreetAt, WESTLAKE_LANDMARKS,
} from './westlake-route.js';

export {
  WESTLAKE_START, onWestLake, westlakeLength, westlakeLap, westlakeRoad,
  WESTLAKE_LANDMARKS,
};

export const speedway = {
  start:100000,
  launch:100060,
  brake:108600,
  end:110000,
  x:590,
  z:-230,
};
export const onSpeedway = d => d>=speedway.start-40 && d<=speedway.end+40;
export const lapDistance=d=>THREE.MathUtils.euclideanModulo(d,length);
export function roadHalfWidth(d){
  if(onSpeedway(d))return lanes;
  if(onWestLake(d))return westlakeRoadHalfWidth(d);
  const lap=lapDistance(d);
  return lanes+2*(THREE.MathUtils.smoothstep(lap,790,817)-THREE.MathUtils.smoothstep(lap,849,875));
}
export function streetOffset(d,offset){
  if(onWestLake(d))return westlakeStreetOffset(d,offset);
  const nominal=Math.abs(offset),width=roadHalfWidth(d);
  const lap=lapDistance(d);
  const trangTien=THREE.MathUtils.smoothstep(lap,619,626)-THREE.MathUtils.smoothstep(lap,633,643);
  const operaExit=THREE.MathUtils.smoothstep(lap,880,888)-THREE.MathUtils.smoothstep(lap,896,908);
  const sidewalk=1-.44*(trangTien+operaExit);
  return Math.sign(offset)*(nominal<=lanes?nominal*width/lanes:width+(nominal-lanes)*sidewalk);
}
const speedwaySection={name:'Đường thử Hà Nội',note:'Đường thẳng khép kín · 10 km'};
const brakingSection={name:'Đường thử Hà Nội',note:'Vùng giảm tốc · S để phanh'};

export function frame(distance, offset = 0) {
  if(onSpeedway(distance))return {
    position:new THREE.Vector3(speedway.x+offset,0,speedway.z-(distance-speedway.start)),
    forward:new THREE.Vector3(0,0,-1),right:new THREE.Vector3(1,0,0),angle:Math.PI,
  };
  if(onWestLake(distance))return westlakeFrame(distance,offset);
  const t = lapDistance(distance)/length;
  const position = road.getPointAt(t);
  const forward = road.getTangentAt(t);
  const right = new THREE.Vector3(-forward.z, 0, forward.x);
  position.addScaledVector(right, offset);
  return { position, forward, right, angle: Math.atan2(forward.x, forward.z) };
}

export function pointInside(x, z, polygon = lake) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [a, b] = polygon[i];
    const [c, d] = polygon[j];
    if ((b > z) !== (d > z) && x < (c - a) * (z - b) / (d - b) + a) inside = !inside;
  }
  return inside;
}

const step=1.7;
export const course = Array.from({ length: 360 }, (_, i) => frame(length * i / 360).position);

const survey = Array.from({ length: Math.ceil(length/step) }, (_, i) => frame(i*step));
export function nearestSection(x,z) {
  let index=0, min=Infinity;
  for(let i=0;i<survey.length;i++){
    const p=survey[i].position;
    const sq=(p.x-x)**2+(p.z-z)**2;
    if(sq<min){index=i;min=sq;}
  }
  const {position,forward,right}=survey[index];
  return {position,forward,right,distance:index*step,separation:Math.sqrt(min)};
}

export const streetSections = [
  {key:'west', start:0, name:'Lê Thái Tổ',note:'Đình Nam Hương · Bờ tây Hồ Gươm'},
  {key:'west', start:130, name:'Lê Thái Tổ',note:'Nhà Thủy Tạ'},
  {key:'square', start:217, name:'Đông Kinh Nghĩa Thục',note:'Quảng trường đầu hồ'},
  {key:'east', start:274, name:'Đinh Tiên Hoàng',note:'Nhà hát Múa rối Thăng Long'},
  {key:'east', start:343, name:'Đinh Tiên Hoàng',note:'Tháp Bút · Cầu Thê Húc'},
  {key:'east', start:472, name:'Đinh Tiên Hoàng',note:'Vườn hoa & Tượng đài Lý Thái Tổ'},
  {key:'east', start:523, name:'Đinh Tiên Hoàng',note:'Bưu điện Bờ Hồ · Tháp Hòa Phong'},
  {key:'east', start:609, name:'Đinh Tiên Hoàng',note:'Trung tâm Thông tin Triển lãm'},
  {key:'trang', start:642, name:'Tràng Tiền',note:'Góc Tràng Tiền Plaza'},
  {key:'trang', start:685, name:'Tràng Tiền',note:'Kem Tràng Tiền · Rạp Công Nhân'},
  {key:'trang', start:752, name:'Tràng Tiền',note:'Phố Pháp · Hướng Nhà hát Lớn'},
  {key:'opera', start:818, name:'Nhà hát Lớn',note:'Quảng trường Cách mạng Tháng Tám'},
  {key:'return', start:895, name:'Hai Bà Trưng',note:'Khu phố Pháp'},
  {key:'return', start:1092, name:'Hàng Bài',note:'Tràng Tiền Plaza'},
  {key:'return', start:1160, name:'Hàng Khay',note:'Bờ nam Hồ Gươm'},
  {key:'west', start:1230, name:'Lê Thái Tổ',note:'Tòa soạn Báo Hànộimới'},
];

export function streetAt(distance) {
  if(onSpeedway(distance))return distance>=speedway.brake?brakingSection:speedwaySection;
  if(onWestLake(distance))return westlakeStreetAt(distance);
  const lap=lapDistance(distance);
  return streetSections.findLast(section=>lap>=section.start);
}
