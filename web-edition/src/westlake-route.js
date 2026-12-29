import * as THREE from 'three';

export const WESTLAKE_START = 200000;
export const WESTLAKE_LANES = 7.2;

// Closed ~2.3 km circuit centered near (-1400, -1400):
// Thanh Niên causeway runs between Hồ Tây (west) and Hồ Trúc Bạch (east),
// loops along Trích Sài / Nguyễn Đình Thi lakeside promenade, passes Đền Quán Thánh,
// and sweeps back onto Thanh Niên past Chùa Trấn Quốc peninsula.
const westlakePoints = [
  [-1360, -1120], // 0: Thanh Niên Nam (gần Đền Quán Thánh)
  [-1392, -1280], // 1: Giữa Đường Thanh Niên (giữa 2 hồ)
  [-1425, -1460], // 2: Ngã rẽ Chùa Trấn Quốc
  [-1460, -1650], // 3: Thanh Niên Bắc - Yên Phụ
  [-1550, -1820], // 4: Đường Nghi Tàm - Quảng An
  [-1730, -1890], // 5: Hồ Tây Đông Bắc
  [-1920, -1820], // 6: Phố Nhật Chiêu
  [-2020, -1640], // 7: Đường ven Hồ Tây
  [-2000, -1410], // 8: Phố Trích Sài (Bắc)
  [-1910, -1200], // 9: Phố Trích Sài (Nam)
  [-1760, -1040], // 10: Đường Nguyễn Đình Thi
  [-1580, -960],  // 11: Vườn hoa Lý Tự Trọng
  [-1430, -1010], // 12: Cổng Đền Quán Thánh
].map(([x, z]) => new THREE.Vector3(x, 0, z));

export const westlakeRoad = new THREE.CatmullRomCurve3(westlakePoints, true, 'catmullrom', 0.45);
export const westlakeLength = westlakeRoad.getLength();

export const onWestLake = (d) => d >= WESTLAKE_START - 40 && d < 300000;

export const westlakeLap = (d) => THREE.MathUtils.euclideanModulo(d - WESTLAKE_START, westlakeLength);

export const westlakeSections = [
  { start: 0, name: 'Đường Thanh Niên', note: 'Cầu nối Hồ Tây & Trúc Bạch' },
  { start: westlakeLength * 0.14, name: 'Chùa Trấn Quốc', note: 'Bán đảo Kim Ngưu · Hồ Tây' },
  { start: westlakeLength * 0.28, name: 'Đường Yên Phụ · Quảng An', note: 'Ven hồ phía Bắc' },
  { start: westlakeLength * 0.48, name: 'Đường Nhật Chiêu', note: 'Khúc cua tốc độ cao ven hồ' },
  { start: westlakeLength * 0.66, name: 'Phố Trích Sài', note: 'Đường dạo ven Hồ Tây' },
  { start: westlakeLength * 0.82, name: 'Nguyễn Đình Thi · Quán Thánh', note: 'Hướng về Đường Thanh Niên' },
];

export const WESTLAKE_LANDMARKS = {
  center: { x: -1680, z: -1420 },
  thanhNienMid: { x: -1405, z: -1360 },
  tranQuoc: { x: -1515, z: -1440 },
  quanThanh: { x: -1365, z: -1025 },
  trucBachCenter: { x: -1235, z: -1340 },
  westLakeCenter: { x: -1720, z: -1440 },
};

export function westlakeRoadHalfWidth(d) {
  const lap = westlakeLap(d);
  // Slightly wider lakeside promenade near Trích Sài / Nhật Chiêu
  const widen = THREE.MathUtils.smoothstep(lap, westlakeLength * 0.44, westlakeLength * 0.5)
    - THREE.MathUtils.smoothstep(lap, westlakeLength * 0.68, westlakeLength * 0.74);
  return WESTLAKE_LANES + 1.4 * widen;
}

export function westlakeStreetOffset(d, offset) {
  const nominal = Math.abs(offset);
  const width = westlakeRoadHalfWidth(d);
  return Math.sign(offset) * (nominal <= WESTLAKE_LANES ? nominal * width / WESTLAKE_LANES : width + (nominal - WESTLAKE_LANES));
}

export function westlakeFrame(distance, offset = 0) {
  const t = westlakeLap(distance) / westlakeLength;
  const position = westlakeRoad.getPointAt(t);
  const forward = westlakeRoad.getTangentAt(t);
  const right = new THREE.Vector3(-forward.z, 0, forward.x);
  position.addScaledVector(right, offset);
  return { position, forward, right, angle: Math.atan2(forward.x, forward.z) };
}

export function westlakeStreetAt(distance) {
  const lap = westlakeLap(distance);
  return westlakeSections.findLast((s) => lap >= s.start) || westlakeSections[0];
}
