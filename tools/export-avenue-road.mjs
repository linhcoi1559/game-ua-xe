import fs from 'node:fs';
const dst='pc-native/assets/avenue/';
fs.mkdirSync(dst,{recursive:true});
for(const file of ['chip.png','weather.png','fields.png']){
  fs.copyFileSync('web-edition/public/strada/'+file,dst+file);
}

import {bladeMap,foldedBlade} from '../web-edition/src/strada/street-leaves.js';
const blade=foldedBlade(1);
fs.writeFileSync(dst+'blade.json',JSON.stringify({
  positions:[...blade.attributes.position.array],
  normals:[...blade.attributes.normal.array],
  uv:[...blade.attributes.uv.array],
  triangles:[...blade.index.array]
}));
fs.writeFileSync(dst+'blade.bin',bladeMap().image.data);
