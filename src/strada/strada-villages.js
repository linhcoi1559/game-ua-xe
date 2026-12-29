// Strada lakeside village kit & shader (adapted from Leonxlnx/Strada src/villages.js).
// Places Strada's Blender-authored multi-story buildings, shopfronts, lanterns,
// cafes, benches, planters, bicycles, kiosks, and festive pennant cables along
// both sides of the Hà Nội street loop and the 10 km proving ground.
import * as T from 'three';
import { common } from './light.js';
import { clamp, curve, heading, random, roadPoint } from './route.js';
import { frame, lake, length, nearestSection, onSpeedway, pointInside, speedway, streetOffset } from '../route.js';
import { occupiesRenderedFrontage, openSpaceAt } from '../hanoi-frontages.js';
import { inLakeView, openBridgeLanding } from '../ho-guom-lakeside.js';
import { fenestraGLSL } from '../graphics/fenestra-interior.js';

const V = T.Vector3;
const cm = (r, g = r, b = r) => [r, g, b];
const IRON = 7;
const coal = cm(.115, .11, .103);
const uvScale = 512, rgbaScale = 220;
const MAP_W = 2048, MAP_H = 4096, PAVING_Y = 2224;

function villageSurface(u, atlas, shelter) {
  atlas.anisotropy = 4;
  atlas.name = 'Strada / Case di lago';
  return new T.ShaderMaterial({
    name: 'Strada village / painted lime, timber and masonry',
    uniforms: { ...u, village: { value: atlas }, shadowAtlas: { value: shelter } },
    vertexShader: /*glsl*/`
      attribute vec4 info;
      attribute vec2 uvShelter;
      uniform float clock;
      varying vec3 P,N,Tint;
      varying vec2 repeatUV,shadeUV;
      flat varying float tile,occupied;
      varying float localLamp;
      void main(){
        shadeUV=uvShelter/vec2(16384.,32768.);
        vec3 p=position;
        N=normalize(mat3(modelMatrix)*normal);
        Tint=info.rgb/220.;
        tile=mod(info.a,64.);
        occupied=step(128.,info.a);
        repeatUV=uv/512.;
        localLamp=0.;
        if(info.a==67.){
          localLamp=info.b/255.;
          Tint.b=Tint.g;
        }else if(info.a==66.){
          float phase=clock*2.16+dot(p.xz,vec2(.457,.923));
          float edge=step(.16,repeatUV.y);
          p.z+=edge*.103*(sin(phase)+.154*sin(phase*3.1));
          p.y+=edge*.032*cos(phase*2.);
        }
        P=(modelMatrix*vec4(p,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
      }`,
    fragmentShader: common + fenestraGLSL + /*glsl*/`
      uniform sampler2D village,shadowAtlas,luce,tramonto;
      uniform float cityNight;
      varying vec3 P,N,Tint;
      varying vec2 repeatUV,shadeUV;
      flat varying float tile,occupied;
      varying float localLamp;
      void main(){
        vec2 st=vec2(mod(tile,8.),7.-floor(tile*.125))*.125;
        vec2 dx=dFdx(repeatUV),dy=dFdy(repeatUV);
        float spread=min(.065,.416*max(length(dx),length(dy)));
        vec2 f=clamp(fract(repeatUV),vec2(spread),vec2(1.-spread));
        vec2 uv0=st+(f*376.+4.)/3072.;
        vec4 im=textureGrad(village,uv0,clamp(dx,-.133,.133)*.12239583,clamp(dy,-.133,.133)*.12239583);
        vec3 n=safeNorm(N);
        vec3 V=safeNorm(cameraPosition-P);
        vec3 wall=im.rgb*(tile==14.?mix(vec3(1.),Tint,1.-im.a):Tint);
        float shelter=texture2D(shadowAtlas,shadeUV).r;
        float shade=surfaceLight(P+.06*n*(1.-abs(n.y)),n);
        if(passId<.5 && tile<8.5){
          vec3 a=dFdx(P),b=dFdy(P);
          vec3 rx=cross(b,n),ry=cross(n,a);
          float det=dot(a,rx);
          float value=dot(im.rgb,vec3(.39,.5,.11));
          vec3 slope=(dFdx(value)*rx+dFdy(value)*ry)*sign(det)/max(abs(det),.0000001);
          float strength=tile==1.?.021:tile==3.?.017:tile==4.?.013:.006;
          strength*=1.-smoothstep(33.,89.,distance(cameraPosition,P));
          n=safeNorm(n-clamp(strength*slope,vec3(-.175),vec3(.175)));
        }
        float nl=sat(dot(n,sun));
        vec3 weather=texture2D(fields,P.xz*.052+P.y*vec2(.017,.113)).rgb;
        float wear=(weather.x-.5)*.177+(weather.z-.5)*.095;
        if(tile==0. && repeatUV.y<.56){
          vec3 mineral=texture2D(fields,vec2(P.x+P.z,P.y*.326)*.637).rgb;
          float waterline=repeatUV.y+.152*(mineral.r-.5)+.08*(weather.x-.5);
          float grime=1.-smoothstep(.119,.376,waterline);
          wall*=1.-grime*(.125+.173*mineral.g);
          wall+=vec3(.068,.063,.054)*grime*smoothstep(.525,.758,mineral.b);
        }
        vec3 fill=ambientLight(n,P)+vec3(.064,.046,.023)*(1.-max(0.,n.y));
        vec3 beam=keyLight*(.118+.712*nl)*shade;
        vec3 col=wall*(fill*mix(.124,1.,shelter)+beam*mix(.511,1.,shelter))*(.982+wear);
        if(tile==3.){
          float wet=smoothstep(.285,.623,weather.g*.65+weather.r*.35);
          float ground=smoothstep(.1,.77,n.y);
          col*=.842+.094*weather.z-.117*wet;
          vec3 R=reflect(-V,n);
          col+=.165*wet*ground*bounce*shade*shelter*(.55+.45*sunShaft(R));
          col+=wall*vec3(.454,.286,.121)*localLamp*max(dusk,cityNight)*shelter;
        }
        if(tile==9. || tile==10. || tile==11. || tile==15. || tile==17.){
          vec3 winId=floor(vec3((P.x+P.z)*.48,P.y*.36,(P.x-P.z)*.48));
          vec3 glassCol=shadeFenestraGlass(P,n,V,f,winId,shelter,shade,cityNight);
          float glowMix=max(dusk,cityNight*.95);
          vec3 warmGlow=vec3(.96,.62,.26)*(tile==11.?.22+.55*glowMix:glowMix*occupied*.55);
          col=mix(col,glassCol+warmGlow,1.-im.a);
          col+=max(0.,.38-im.a)*.42*wall;
        }
        if(tile==7. || tile==20. || tile==47. || tile==62. || tile==3.){
          vec3 r=reflect(-V,n);
          float spec=pow(sat(dot(r,sun)),tile==3.?27.:65.);
          col+=spec*shade*keyLight*(tile==3.?.255:.43);
        }
        if(tile==63.)col=wall*(.753+.542*max(dusk,cityNight));
        col+=wall*streetLight(P,n)*.42;
        vec3 display=aerial(col,P);
        gl_FragColor=vec4(passId>1.5?pow(max(display,0.),vec3(2.2)):display,1.);
      }`
  });
}

async function unpack(buffer) {
  const dv = new DataView(buffer), decode = new TextDecoder();
  if (decode.decode(new Uint8Array(buffer, 0, 4)) !== 'SER1') throw new Error('Unsupported village model data');
  const kit = new Map(), num = dv.getUint32(4, true);
  const shorts = new Int16Array(buffer, 0, buffer.byteLength >>> 1);
  const bytes = new Uint8Array(buffer), norms = new Int8Array(buffer);
  let offset = 8;
  for (let i = 0; i < num; i++) {
    const name = decode.decode(bytes.subarray(offset, offset + 32)).split('\0')[0];
    const count = dv.getUint32(offset + 32, true), n = dv.getUint32(offset + 36, true);
    offset += 40;
    const points = new Float32Array(count * 3), normal = new Int8Array(count * 3);
    const uv = new Int16Array(count * 2), data = new Uint8Array(count * 4);
    for (let k = 0; k < count; k++, offset += 18) {
      const o = offset >>> 1;
      points[k * 3] = shorts[o] / 512;
      points[k * 3 + 1] = shorts[o + 1] / 512;
      points[k * 3 + 2] = shorts[o + 2] / 512;
      uv[k * 2] = shorts[o + 3]; uv[k * 2 + 1] = shorts[o + 4];
      normal[k * 3] = norms[offset + 10]; normal[k * 3 + 1] = norms[offset + 11]; normal[k * 3 + 2] = norms[offset + 12];
      data[k * 4 + 3] = bytes[offset + 13] + 128 * bytes[offset + 17];
      data[k * 4] = bytes[offset + 14]; data[k * 4 + 1] = bytes[offset + 15]; data[k * 4 + 2] = bytes[offset + 16];
    }
    const indices = new Uint16Array(buffer, offset, n);
    kit.set(name, { points, normal, uv, data, indices, count });
    offset += n * 2;
  }
  const ao = new Uint8Array(MAP_W * MAP_H).fill(255);
  if (offset + 12 < buffer.byteLength && typeof DecompressionStream !== 'undefined') {
    const rows = dv.getUint32(offset + 4, true), width = dv.getUint32(offset + 8, true);
    if (decode.decode(bytes.subarray(offset, offset + 4)) !== 'AOM1' || rows !== PAVING_Y || width !== MAP_W) {
      throw new Error('Unsupported village lighting data');
    }
    const stream = new Blob([bytes.subarray(offset + 12)]).stream().pipeThrough(new DecompressionStream('deflate'));
    const baked = await new Response(stream).arrayBuffer();
    let o = 0;
    for (const obj of kit.values()) {
      obj.shelter = new Uint16Array(baked, o, 2 * obj.count).slice();
      o += obj.count * 4;
    }
    ao.set(new Uint8Array(baked, o));
  }
  return { kit, ao };
}

const widths = {
  Luna: 12.15, Fiori: 8.73, Albergo: 16.7, Stella: 11.15, Belvedere: 14.12, Cicli: 9.38, Sole: 11.35,
  Gelato: 10.61, Pane: 8.91, Castello: 10.28, Rocca: 14.07, Libri: 12.35, Alba: 13.49, Rosa: 9.56,
  Pineta: 10.45, SanLuca: 9.5, Bottega: 10.28, DuePini: 13.42,
};
const streetPalettes = {
  west: ['Luna', 'Rosa', 'Gelato', 'Belvedere', 'Cicli', 'Alba', 'Sole', 'Fiori', 'Pane'],
  east: ['DuePini', 'Bottega', 'Albergo', 'Sole', 'Rosa', 'Belvedere', 'Cicli', 'Fiori', 'Libri'],
  trang: ['Albergo', 'Libri', 'Luna', 'SanLuca', 'Castello', 'Gelato', 'Alba', 'DuePini'],
  return: ['Castello', 'Rocca', 'Belvedere', 'Stella', 'Alba', 'Bottega', 'Sole', 'DuePini', 'Luna'],
  speed: ['Albergo', 'Rocca', 'Belvedere', 'Stella', 'Castello', 'Luna', 'DuePini', 'Libri', 'Bottega', 'Sole'],
};
const tintOptions = [
  cm(1), cm(.945, .982, .995), cm(.998, .928, .845),
  cm(.91, .895, .865), cm(1.03, .972, .935), cm(.975, .922, .865),
];
const closeOnly = new Set(['menu', 'bicycle', 'market', 'cafe', 'planter', 'bench', 'leaves']);
const sideHeading = (d, side) => heading(d) + side * Math.PI * .5;

class VillageSector {
  constructor(start, end) {
    this.start = start;
    this.end = end;
    this.center = roadPoint((start + end) * .5);
    this.items = [];
    this.faces = [];
    this.mesh = null;
    this.near = false;
  }
  object(id, d, l, h, a, tone = cm(1), sx = 1, sy = 1, sz = 1) {
    const p = roadPoint(d, l, h).sub(this.center);
    this.items.push({ id, p, d, l, si: Math.sin(a), co: Math.cos(a), tone, sx, sy, sz });
  }
  worldObject(id, x, y, z, outA, outB, tone = cm(1), sx = 1, sy = 1, sz = 1) {
    const p = new V(x, y, z).sub(this.center);
    // Outward facade normal (-y in Blender) maps to (-si, 0, co) => si = -outA, co = outB
    this.items.push({ id, p, d: 0, l: 0, si: -outA, co: outB, tone, sx, sy, sz });
  }
  surface(a, b, c, d, slot, tone, w = 1, h = 1, off = 0, detail = false) {
    const n = c.clone().sub(a).cross(d.clone().sub(b)).normalize().multiplyScalar(127);
    this.faces.push({ points: [a, b, c, d], n, slot, tone, w, h, off, detail });
  }
  build(kit, near) {
    let nv = 0, ni = 0;
    const surfaces = this.faces.filter((f) => near || !f.detail);
    const parts = [];
    for (const obj of this.items) {
      if (!near && closeOnly.has(obj.id)) continue;
      const model = kit.get(obj.id + (near ? '' : '.far')) ?? kit.get(obj.id);
      if (!model) continue;
      parts.push([obj, model]);
      nv += model.count;
      ni += model.indices.length;
    }
    nv += 4 * surfaces.length;
    ni += 6 * surfaces.length;
    if (!nv) return null;
    const points = new Float32Array(nv * 3), normal = new Int8Array(nv * 3);
    const uv = new Int16Array(nv * 2), info = new Uint8Array(nv * 4), shelter = new Uint16Array(nv * 2);
    const indices = nv < 65536 ? new Uint16Array(ni) : new Uint32Array(ni);
    let v = 0, i = 0, radius2 = 0;
    for (const [obj, model] of parts) {
      const { p, si, co, tone, sx, sy, sz } = obj;
      const { points: xyz, normal: n, data, count, indices: idx } = model;
      uv.set(model.uv, v * 2);
      if (model.shelter) shelter.set(model.shelter, v * 2);
      for (let j = 0; j < idx.length; j++) indices[i++] = v + idx[j];
      for (let j = 0; j < count; j++, v++) {
        const a = j * 3, b = v * 3, c = j * 4, k = v * 4;
        const x = xyz[a] * sx, y = xyz[a + 1] * sy;
        points[b] = p.x + co * x + si * y;
        points[b + 1] = p.y + xyz[a + 2] * sz;
        points[b + 2] = p.z + si * x - co * y;
        radius2 = Math.max(radius2, points[b] * points[b] + (points[b + 1] - 4) ** 2 + points[b + 2] * points[b + 2]);
        normal[b] = Math.round(co * n[a] + si * n[a + 1]);
        normal[b + 1] = n[a + 2];
        normal[b + 2] = Math.round(si * n[a] - co * n[a + 1]);
        info[k] = Math.min(255, Math.round(data[c] * tone[0]));
        info[k + 1] = Math.min(255, Math.round(data[c + 1] * tone[1]));
        info[k + 2] = Math.min(255, Math.round(data[c + 2] * tone[2]));
        info[k + 3] = data[c + 3];
      }
    }
    const center = this.center;
    for (const f of surfaces) {
      indices[i++] = v; indices[i++] = v + 1; indices[i++] = v + 2;
      indices[i++] = v + 2; indices[i++] = v + 3; indices[i++] = v;
      if (f.shelter) shelter.set(f.shelter, v * 2);
      for (let j = 0; j < 4; j++, v++) {
        const p = f.points[j], b = v * 3, c = v * 4;
        points[b] = p.x - center.x; points[b + 1] = p.y - center.y; points[b + 2] = p.z - center.z;
        radius2 = Math.max(radius2, points[b] * points[b] + (points[b + 1] - 4) ** 2 + points[b + 2] * points[b + 2]);
        normal[b] = Math.round(f.n.x); normal[b + 1] = Math.round(f.n.y); normal[b + 2] = Math.round(f.n.z);
        uv[v * 2] = Math.round(((j === 1 || j === 2 ? f.w : 0) + f.off) * uvScale);
        uv[v * 2 + 1] = Math.round((j >= 2 ? f.h : 0) * uvScale);
        info[c] = Math.round(f.tone[0] * rgbaScale);
        info[c + 1] = Math.round(f.tone[1] * rgbaScale);
        info[c + 2] = Math.round(f.tone[2] * rgbaScale);
        info[c + 3] = f.slot;
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(points, 3));
    g.setAttribute('normal', new T.BufferAttribute(normal, 3, true));
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    g.setAttribute('info', new T.BufferAttribute(info, 4));
    g.setAttribute('uvShelter', new T.BufferAttribute(shelter, 2));
    g.setIndex(new T.BufferAttribute(indices, 1));
    g.boundingSphere = new T.Sphere(new V(0, 4, 0), Math.sqrt(radius2) + .2);
    return g;
  }
  activate(kit, material, near, root) {
    if (this.mesh && this.near === near) return;
    const g = this.build(kit, near);
    if (!g) return;
    if (this.mesh) {
      this.mesh.geometry.dispose();
      this.mesh.geometry = g;
    } else {
      this.mesh = new T.Mesh(g, material);
      this.mesh.name = 'Strada roadside · ' + Math.round(this.start) + ' m';
      this.mesh.position.copy(this.center);
      this.mesh.updateMatrix();
      this.mesh.matrixAutoUpdate = false;
      this.mesh.layers.enable(3);
      root.add(this.mesh);
    }
    this.near = near;
  }
  dispose() {
    if (!this.mesh) return;
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh = null;
    this.near = false;
  }
}

function cable(sector, a, b, sag, flags = false) {
  const span = a.distanceTo(b), n = Math.max(4, Math.ceil(span / 1.55));
  const dir = b.clone().sub(a).normalize();
  const at = (t) => {
    const v = a.clone().lerp(b, t);
    v.y -= 4 * t * (1 - t) * sag;
    return v;
  };
  const up = (v, h) => new V(v.x, v.y + h, v.z);
  const bias = dir.clone().cross(new V(0, 1, 0)).multiplyScalar(.014);
  for (let i = 0; i < n; i++) {
    const p = at(i / n), q = at((i + 1) / n), w = span / n;
    sector.surface(p, q, up(q, .022), up(p, .022), IRON, coal, w, .04);
    sector.surface(q, p, up(p, .022), up(q, .022), IRON, coal, w, .04);
    sector.surface(p.clone().sub(bias), q.clone().sub(bias), q.clone().add(bias), p.clone().add(bias), IRON, coal, w, .026, 0, true);
  }
  if (!flags) return;
  const fabric = [cm(.227, .522, .444), cm(1, .907, .718), cm(.884, .292, .195)];
  for (let j = 0; j < 21; j++) {
    const k = (j + 1) / 22;
    const p0 = at(k - .016), p1 = at(k + .016), e = at(k);
    e.y -= .42 + .094 * Math.cos(j * .466);
    e.addScaledVector(bias, 5.3 * Math.sin(j * 1.823));
    const c = e.clone().addScaledVector(dir, .018), d = e.clone().addScaledVector(dir, -.018);
    sector.surface(p0, p1, c, d, 66, fabric[j % 3], .24, .31);
    sector.surface(p1, p0, d, c, 66, fabric[j % 3], .24, .31);
  }
}

export async function loadStradaVillages(u, { junctions, contextPolygons, trees, propsOnly = false }) {
  const [buffer, atlas] = await Promise.all([
    fetch('./strada/villages.bin').then((r) => {
      if (!r.ok) throw new Error('Strada village models unavailable');
      return r.arrayBuffer();
    }),
    new T.TextureLoader().loadAsync('./strada/villages.webp'),
  ]);
  const { kit, ao } = await unpack(buffer);
  const shelter = new T.DataTexture(ao, MAP_W, MAP_H, T.RedFormat);
  shelter.minFilter = shelter.magFilter = T.LinearFilter;
  shelter.name = 'Strada village occlusion';
  shelter.needsUpdate = true;

  const material = villageSurface(u, atlas, shelter);
  const root = new T.Group();
  root.name = 'Phố Strada · hai bên đường';

  const rng = random(0x7a319f);
  const pick = (list) => list[Math.floor(rng() * list.length)];
  const wrapDist = (a, b) => {
    const diff = Math.abs(a - b) % length;
    return Math.min(diff, length - diff);
  };
  const nearJunction = (d, s, margin) => junctions.some(
    (j) => j.side === s && wrapDist(d, j.d) < j.gap + margin,
  );
  const landmarkClear = (x, z) => {
    if (pointInside(x, z, lake) || inLakeView(x, z)) return false;
    if (occupiesRenderedFrontage(x, z)) return false;
    if (contextPolygons.some((poly) => pointInside(x, z, poly))) return false;
    // Post Office (75 Đinh Tiên Hoàng) & Opera House footprints
    if (Math.abs(x - 39.5) < 11 && Math.abs(z - 112) < 19) return false;
    if (Math.hypot(x - 240.8, z - 237.2) < 27) return false;
    return true;
  };
  const placedFootprints = [];
  const canPlaceBuilding = (center, s, span, lateral) => {
    if (openSpaceAt(center, s)) return false;
    if (nearJunction(center, s, span * .46 + .6)) return false;
    const f = frame(center);
    for (const uStep of [-.46, 0, .46]) {
      for (const depth of [0, 3.6, 7.6]) {
        const off = streetOffset(center, s * (lateral + depth));
        const wx = f.position.x + f.right.x * off + f.forward.x * (uStep * span);
        const wz = f.position.z + f.right.z * off + f.forward.z * (uStep * span);
        if (!landmarkClear(wx, wz)) return false;
        const nearest = nearestSection(wx, wz);
        if (nearest.separation < streetOffset(nearest.distance, 10.65)) return false;
      }
    }
    return true;
  };
  const canPlaceProp = (d, s, lateral, margin = 1.1) => {
    if (nearJunction(d, s, margin)) return false;
    const off = streetOffset(d, s * lateral);
    const { position: p } = frame(d, off);
    if (pointInside(p.x, p.z, lake) || inLakeView(p.x, p.z) || openBridgeLanding(p.x, p.z)) return false;
    if (occupiesRenderedFrontage(p.x, p.z)) return false;
    if (contextPolygons.some((poly) => pointInside(p.x, p.z, poly))) return false;
    const nearest = nearestSection(p.x, p.z);
    return nearest.separation >= streetOffset(nearest.distance, 7.25);
  };

  // 1. Populate both sides of the Hà Nội street loop in 120m sectors
  const loopCount = Math.ceil(length / 120);
  const loopStep = length / loopCount;
  const loopSectors = Array.from({ length: loopCount }, (_, i) => new VillageSector(i * loopStep, (i + 1) * loopStep));
  const loopSectorAt = (d) => loopSectors[clamp(Math.floor(d / loopStep), 0, loopCount - 1)];
  const placeLoop = (name, d, s, l, h = .135, a = 0, tone = cm(1), sx = 1, sy = 1, sz = 1) => {
    const off = streetOffset(d, s * l);
    loopSectorAt(d).object(name, d, off, h, sideHeading(d, s) - a, tone, sx, sy, sz);
  };

  const paletteAt = (d) => (
    d < 230 || d > 1230 ? streetPalettes.west
      : d < 645 ? streetPalettes.east
        : d < 850 ? streetPalettes.trang
          : streetPalettes.return
  );

  for (const s of [-1, 1]) {
    const used = [];
    let d = 14;
    while (d < length - 12) {
      const choices = paletteAt(d);
      const distinct = choices.filter((n) => !used.includes(n));
      const name = pick(distinct.length ? distinct : choices);
      const span = widths[name];
      const sx = .93 + rng() * .11;
      const clearance = span * .5 * sx / Math.max(.68, 1 - Math.max(0, curve(d) * s) * 18);
      const center = d + clearance;
      const edge = center + clearance;
      if (edge > length - 8) break;
      const l = 11.75 + rng() * .85;
      if (!propsOnly && canPlaceBuilding(center, s, span * sx, l)) {
        const shade = pick(tintOptions);
        const sy = .92 + rng() * .15, sz = .88 + rng() * .16;
        placeLoop(name, center, s, l, .135, (rng() - .5) * .025, shade, sx, sy, sz);
        const fCenter = frame(center);
        placedFootprints.push({
          x: fCenter.position.x, z: fCenter.position.z,
          fx: fCenter.forward.x, fz: fCenter.forward.z,
          rx: fCenter.right.x * s, rz: fCenter.right.z * s,
          halfW: span * sx * .5 + .7,
          minL: streetOffset(center, l) - .6,
          maxL: streetOffset(center, l + 8.6),
        });
        used.push(name);
        if (used.length > 4) used.shift();
        const local = (x) => clamp(center - x * s / Math.max(.7, 1 - s * curve(center) * l), 4, length - 4);
        const decor = (prop, x, depth, angle = 0) => {
          const p = local(x);
          if (canPlaceProp(p, s, l - depth, .7)) placeLoop(prop, p, s, l - depth, .125, angle);
        };
        if (name === 'Bottega' || name === 'Pane' || name === 'Fiori') {
          decor('market', -span * .30, 1.35);
          decor('menu', span * .31, 1.65, .65 * s);
        } else if (name === 'Luna' || name === 'DuePini' || name === 'Gelato') {
          decor('cafe', -span * .28, 1.45, .04);
          decor('menu', span * .33, 1.50, .75 * s);
        } else if (name === 'Cicli') {
          decor('bicycle', -1.85, .85, -.18);
          decor('bicycle', .55, .92, -.32);
        } else if (name === 'Albergo' || name === 'Alba') {
          decor('planter', -span * .28, 1.6);
          decor('planter', span * .28, 1.6);
        } else if (rng() < .68) {
          decor('planter', -span * .34, .85);
        }
        d = edge + .5 + rng() * 1.2;
      } else {
        // Inside Hồ Gươm (`propsOnly`), omit Italian market carts, bistro tables, and
        // European kiosks so authentic Hanoi street life (scooters, Trà Đá, cyclos,
        // Hanoi benches & stalls) owns the lakeside sidewalks cleanly.
        if (!propsOnly && canPlaceProp(center, s, 9.75, 1.4)) {
          const r = rng();
          if (r < .34) placeLoop('bench', center, s, 9.75, .125);
          else if (r < .62) placeLoop('cafe', center, s, 9.85, .125, .12);
          else if (r < .82) placeLoop('planter', center, s, 9.70, .125);
          else placeLoop('kiosk', center, s, 10.1, .125);
          if (rng() < .42 && canPlaceProp(center - 2.2, s, 9.65, .8)) placeLoop('bicycle', center - 2.2, s, 9.65, .125, .25);
        }
        d += 4.5 + rng() * 2.5;
      }
    }
    // Subtle kerbside Hanoi autumn leaves along sidewalks (no European streetlamps inside Hồ Gươm)
    for (let ld = s > 0 ? 18 : 26; ld < length - 12; ld += 24 + rng() * 9) {
      if (canPlaceProp(ld, s, 7.45, 1.0)) placeLoop('leaves', ld, s, 7.45, .042, 0, cm(.76 + rng() * .28), .8 + rng() * .45);
      if (!propsOnly && canPlaceProp(ld + 6, s, 8.95, 1.1) && rng() < .52) placeLoop('lanterna', ld + 6, s, 8.95, .125);
    }
  }

  // Keep festive Strada triangular bunting only outside the historic Hồ Gươm loop
  if (!propsOnly) {
    for (const d of [68, 676, 738, 968, 1032, 1280]) {
      if (nearJunction(d, -1, 2.2) || nearJunction(d, 1, 2.2)) continue;
      for (const s of [-1, 1]) placeLoop('pole', d, s, 8.55, .12);
      const a = roadPoint(d, streetOffset(d, -8.55), 6.95);
      const b = roadPoint(d, streetOffset(d, 8.55), 6.95);
      cable(loopSectorAt(d), a, b, .68, true);
    }
    if (canPlaceProp(206, -1, 12.2, 2.5)) placeLoop('Torre', 206, -1, 12.2, .135);
    if (canPlaceProp(958, -1, 12.6, 4.0)) placeLoop('Cappella', 958, -1, 12.6, .135);
  }

  // Prune any survey/avenue trees that fall inside a placed Strada building footprint
  for (let i = trees.length - 1; i >= 0; i--) {
    const t = trees[i];
    const inside = placedFootprints.some((b) => {
      const dx = t.x - b.x, dz = t.z - b.z;
      const along = dx * b.fx + dz * b.fz;
      const across = dx * b.rx + dz * b.rz;
      return Math.abs(along) < b.halfW && across > b.minL && across < b.maxL;
    });
    if (inside) trees.splice(i, 1);
  }

  // Build all Hà Nội loop sectors right away (small ~1.34 km loop, 100% full detail)
  for (const sector of loopSectors) {
    sector.activate(kit, material, true, root);
  }

  // 2. Populate both sides of the 10 km Speedway (Đường thử) in streamed 240m sectors
  const swStart = speedway.start + 35, swEnd = speedway.end - 35;
  const swCount = Math.ceil((swEnd - swStart) / 240);
  const swStep = (swEnd - swStart) / swCount;
  const swSectors = Array.from({ length: swCount }, (_, i) => new VillageSector(swStart + i * swStep, swStart + (i + 1) * swStep));
  const swAt = (d) => swSectors[clamp(Math.floor((d - swStart) / swStep), 0, swCount - 1)];
  const placeSw = (name, d, s, l, h = 0, a = 0, tone = cm(1), sx = 1, sy = 1, sz = 1) => {
    swAt(d).object(name, d, s * l, h, sideHeading(d, s) - a, tone, sx, sy, sz);
  };
  for (const s of [-1, 1]) {
    let d = swStart + 25;
    while (d < swEnd - 25) {
      // Cluster buildings every ~320m + paddock structures near launch & brake zones
      const inTown = d < swStart + 520 || d > speedway.brake - 260 || ((Math.floor(d / 450)) % 2 === 0);
      if (inTown) {
        const name = pick(streetPalettes.speed);
        const span = widths[name], sx = .98 + rng() * .12;
        const center = d + span * .5 * sx;
        if (center + span * .5 < swEnd - 18) {
          placeSw(name, center, s, 12.2 + rng() * 1.4, .05, 0, pick(tintOptions), sx, .95 + rng() * .15, .92 + rng() * .14);
          if (rng() < .55) placeSw(rng() < .5 ? 'cafe' : 'planter', center, s, 10.2, .02);
        }
        d += span * sx + 3.2 + rng() * 4.5;
      } else {
        placeSw('hortus', d, s, 10.6, .02);
        if (rng() < .5) placeSw('bench', d + 4, s, 9.8, .02);
        d += 28 + rng() * 16;
      }
    }
  }
  for (let d = speedway.launch; d <= speedway.brake; d += 1000) {
    for (const s of [-1, 1]) placeSw('pole', d, s, 9.2, .02);
    cable(swAt(d), roadPoint(d, -9.2, 6.95), roadPoint(d, 9.2, 6.95), .62, true);
  }

  let lastD = -Infinity;
  function update(d) {
    if (!onSpeedway(d)) {
      if (onSpeedway(lastD)) {
        for (const s of swSectors) s.dispose();
      }
      lastD = d;
      return;
    }
    if (Math.abs(d - lastD) < 18) return;
    lastD = d;
    for (const s of swSectors) {
      const dist = Math.max(s.start - d, d - s.end);
      if (dist > 720) {
        s.dispose();
        continue;
      }
      s.activate(kit, material, dist < 240, root);
    }
  }

  // Hanoi French-colonial warm ochre/butter-yellow/cream palette applied to Strada's
  // 18 Blender-sculpted Cycles-AO 3D buildings so every roadside lot has authentic
  // sculpted balconies, shutters, overhanging terracotta tile roofs & baked AO!
  const hanoiLotTints = [
    cm(1.07, 0.96, 0.72), // Vàng bơ Hà Nội
    cm(1.04, 0.92, 0.67), // Vàng nghệ cổ
    cm(1.03, 0.98, 0.88), // Kem ngà Pháp thuộc
    cm(1.08, 0.95, 0.77), // Vàng nắng Hồ Gươm
    cm(0.99, 0.93, 0.80), // Vôi cổ ấm
    cm(1.05, 0.94, 0.74), // Vàng đất dịu
  ];
  const buildingNames = Object.keys(widths);
  const customLotSectors = new Map();
  let customIdx = 0;

  function placeOnLot({ edge, width, depth, levels }) {
    // Pick among the 3 Blender buildings whose width matches this Hanoi OSM lot best
    const ranked = buildingNames
      .map((name) => ({ name, diff: Math.abs(widths[name] - width) }))
      .sort((a, b) => a.diff - b.diff);
    const chosen = ranked[customIdx % Math.min(3, ranked.length)].name;
    const natW = widths[chosen];
    const sx = clamp(width / natW, 0.46, 1.38);
    const sy = clamp(depth / 9.2, 0.56, 1.18);
    const sz = clamp((levels * 3.05) / 11.6, 0.72, 1.28);

    // Pull front wall slightly back so overhanging 3D balconies & eaves stay strictly behind kerb
    let setback = 0.65;
    for (let push = 0; push < 5; push++) {
      const hw = width * 0.46;
      const fx = edge.x - edge.a * setback;
      const fz = edge.z - edge.b * setback;
      const eaveFront = 0.95; // account for Strada's ~1m projecting awnings/balconies
      const pts = [
        [fx + edge.a * eaveFront + edge.b * hw, fz + edge.b * eaveFront - edge.a * hw],
        [fx + edge.a * eaveFront - edge.b * hw, fz + edge.b * eaveFront + edge.a * hw],
        [fx + edge.a * eaveFront, fz + edge.b * eaveFront],
      ];
      const ok = pts.every(([px, pz]) => {
        const s = nearestSection(px, pz);
        return s.separation >= streetOffset(s.distance, 10.25) && !pointInside(px, pz, lake);
      });
      if (ok) break;
      setback += 0.75;
    }

    const bx = edge.x - edge.a * setback;
    const bz = edge.z - edge.b * setback;
    const cellKey = Math.floor(bx / 95) + ':' + Math.floor(bz / 95);
    if (!customLotSectors.has(cellKey)) {
      const sec = new VillageSector(0, 0);
      sec.center = new V(Math.floor(bx / 95) * 95 + 47.5, 0, Math.floor(bz / 95) * 95 + 47.5);
      customLotSectors.set(cellKey, sec);
    }
    const tone = hanoiLotTints[customIdx % hanoiLotTints.length];
    customLotSectors.get(cellKey).worldObject(chosen, bx, 0.08, bz, edge.a, edge.b, tone, sx, sy, sz);
    customIdx++;
  }

  function finishCustomLots() {
    for (const [key, sec] of customLotSectors) {
      sec.activate(kit, material, true, root);
      if (sec.mesh) sec.mesh.name = 'Nhà phố 3D Strada · Hà Nội ' + key;
    }
  }

  return { root, update, placeOnLot, finishCustomLots };
}
