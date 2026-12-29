import { MathUtils } from 'three';
import { length } from './route.js';

export const loop = (distance) => MathUtils.euclideanModulo(distance,length);

export function alongCourse(from,to) {
  return loop(to-from+length*.5)-length*.5;
}

export const sidewalks = [
  { from:0, to:124, side:1, groups:13, use:'lake' },
  { from:4, to:123, side:-1, groups:8, use:'cafe' },
  { from:142, to:168, side:-1, groups:5, use:'cafe' },
  { from:192, to:263, side:1, groups:8, use:'square' },
  { from:278, to:328, side:-1, groups:10, use:'theatre' },
  { from:323, to:382, side:1, groups:7, use:'lake' },
  { from:388, to:564, side:1, groups:12, use:'lake' },
  { from:574, to:636, side:-1, groups:10, use:'books' },
  { from:642, to:751, side:1, groups:11, use:'iceCream' },
  { from:649, to:815, side:-1, groups:13, use:'shop' },
  { from:759, to:820, side:1, groups:6, use:'shop' },
  { from:817, to:856, side:-1, groups:5, use:'square' },
  { from:1068, to:1118, side:-1, groups:5, use:'shop' },
  { from:1216, to:1270, side:1, groups:6, use:'lake' },
  { from:1288, to:length-5, side:1, groups:12, use:'lake' },
  { from:1300, to:length-11, side:-1, groups:7, use:'cafe' },
];

export const stalls = [
  {d:length-52, side:-1, kind:'coffee', label:'CÀ PHÊ PHIN'},
  {d:38, side:1, kind:'bench'},
  {d:59, side:1, kind:'bench'},
  {d:72, side:-1, kind:'tea', label:'TRÀ ĐÁ'},
  {d:99, side:1, kind:'bench'},
  {d:111, side:-1, kind:'flowers', label:'HOA TƯƠI'},
  {d:160, side:-1, kind:'coffee', label:'CÀ PHÊ'},
  {d:253, side:1, kind:'flowers', label:'HOA TƯƠI'},
  {d:290, side:-1, kind:'tickets', label:'VÉ MÚA RỐI'},
  {d:322, side:-1, kind:'tea', label:'NƯỚC MÁT'},
  {d:390, side:1, kind:'bench'},
  {d:448, side:1, kind:'bench'},
  {d:494, side:1, kind:'bench'},
  {d:608, side:-1, kind:'books', label:'SÁCH CŨ'},
  {d:625, side:-1, kind:'books', label:'SÁCH & BƯU THIẾP'},
  {d:692, side:1, kind:'iceCream', label:'KEM TRÀNG TIỀN'},
  {d:730, side:-1, kind:'coffee', label:'CÀ PHÊ'},
  {d:779, side:1, kind:'tea', label:'NƯỚC GIẢI KHÁT'},
  {d:1253, side:1, kind:'bench'},
  {d:1313, side:1, kind:'bench'},
];
