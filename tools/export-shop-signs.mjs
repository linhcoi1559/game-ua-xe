// From the repository root, npm install --prefix release-native/sign-tools @napi-rs/canvas@1.2.1
// then node tools/export-shop-signs.mjs. Uses the web painter without editing the web build.
import {createRequire} from 'node:module';
import {writeFileSync,copyFileSync} from 'node:fs';
import {getHanoiSignMaterial,getShopWindowMaterial} from '../web-edition/src/hanoi-facade-painter.js';
const {createCanvas}=createRequire(new URL('../release-native/sign-tools/package.json',import.meta.url))('@napi-rs/canvas');
globalThis.document={createElement:()=>createCanvas(512,128)};
const names=[
  ['CÀ PHÊ HỒ','TIỆM BÁNH','LỤA HÀ NỘI','NHÀ SÁCH','TRÀ SEN','PHỞ HÀ NỘI'],
  ['MỘC • COFFEE','BÁNH MÌ 36','GẤM PHỐ','SÁCH CŨ','SEN TÂY HỒ','BÚN CHẢ'],
  ['HỒNG VÂN','BẾP NHỎ','TƠ TẰM','THƯ QUÁN','HƯƠNG SEN','BÚN THANG'],
  ['CÀ PHÊ NÂU','LÒ BÁNH','TIỆM MAY','SÁCH XƯA','TRÀ MỘC','BÚN RIÊU']
];
const types=['cafe','food','boutique','books','heritage','food'];
const subtitles=['CÀ PHÊ RANG XAY','BÁNH NƯỚNG MỖI NGÀY','LỤA TƠ TẰM','SÁCH · VĂN PHÒNG PHẨM','TRÀ ƯỚP SEN','ẨM THỰC HÀ NỘI'];
const out='pc-native/assets/avenue/';
const windows=createCanvas(1536,256);
types.forEach((type,x)=>{
  const display=getShopWindowMaterial(type);
  windows.getContext('2d').drawImage(display.map.image,x*256,0);
});
writeFileSync(out+'shop-windows.png',windows.toBuffer('image/png'));
const atlas=createCanvas(3072,512);
const ctx=atlas.getContext('2d');
names.forEach((row,y)=>row.forEach((name,x)=>{
  const sign=getHanoiSignMaterial(name,types[x],subtitles[x]);
  ctx.drawImage(sign.map.image,x*512,y*128);
}));
writeFileSync(out+'shop-signs.png',atlas.toBuffer('image/png'));
for(const name of ['rooms','overlay']) copyFileSync('web-edition/public/fenestra/'+name+'.webp',out+name+'.webp');
