// Bake the existing web plates, switch lettering and cockpit stream for Godot.
// npm install --prefix <temporary directory> @napi-rs/canvas
// node tools/export-driver.mjs <temporary directory>
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import * as THREE from '../web-edition/node_modules/three/build/three.module.js'
import {label} from '../web-edition/src/strada/instrument-type.js'
const {createCanvas}=createRequire(resolve(process.argv[2],'package.json'))('@napi-rs/canvas')
const out='pc-native/assets/avenue/'
const buf=readFileSync('web-edition/public/models/cockpit.bin')
const raw=buf[0]===31?gunzipSync(buf):buf
if(raw.toString('ascii',0,4)!=='CKP3')throw Error('Unsupported cockpit version')
writeFileSync(out+'cockpit.bin',raw)
globalThis.document={createElement:()=>createCanvas(1,1)}
const src=readFileSync('web-edition/src/strada/cockpit-dials.js','utf8')
const plate=src.slice(src.indexOf('const {PI'),src.indexOf('export function makeInstruments')).replaceAll('export ','')
const draw=Function('T','label','clamp','mix',plate+';return {sheet,corsaPlate,trackPlate,stralePlate,engravings}')(THREE,label,THREE.MathUtils.clamp,THREE.MathUtils.lerp)
const specs=JSON.parse(readFileSync('pc-native/assets/data/car_specs.json'))
for(const [i,fn] of [draw.corsaPlate,draw.trackPlate,draw.stralePlate].entries()){
 const ctx=draw.sheet(960,360)
 fn(ctx,false,specs[i].redline)
 writeFileSync(out+'dial'+i+'.png',ctx.canvas.toBuffer('image/png'))
}
writeFileSync(out+'switches.png',draw.engravings().image.toBuffer('image/png'))

const numbers=draw.sheet(768,96)
numbers.fillStyle='black'
numbers.fillRect(0,0,768,96)
numbers.fillStyle='white'
numbers.textAlign='center'
numbers.textBaseline='middle'
numbers.font='bold 80px Arial'
Array.from('0123456789RN').forEach((ch,i)=>numbers.fillText(ch,32+i*64,50))
writeFileSync(out+'digits.png',numbers.canvas.toBuffer('image/png'))

// Bake the sliding grip and wrist rig at uniformly spaced wheel angles.
const {makeGrip}=await import('../web-edition/src/strada/cockpit-hands.js')
const rig=makeGrip(),data=[]
for(let car=0;car<3;car++)for(let i=0;i<=256;i++){
 rig.pose(car,4.43*(i/128-1))
 const u=rig.uniforms
 for(let side=0;side<2;side++){
  data.push(...u.palms.value[side].toArray(),...u.sleeves.value[side].toArray(),
    ...u.wrists.value[side].toArray(),u.gripCurve.value.getComponent(side))
 }
}
writeFileSync(out+'grip.bin',new Uint8Array(new Float32Array(data).buffer))
