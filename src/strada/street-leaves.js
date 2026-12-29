// Adapted directly from Leonxlnx/Strada (src/leaf-blade.js, src/leaf-drift.js, src/leaves.js)
// for Hồ Gươm & Hoàn Kiếm streets: 3D curved fallen leaves along the kerbs and drifting
// down from overhanging trees, dynamically lifted & swirled by the car's slipstream wake
// in a single instanced draw call at 60 FPS.
import * as T from 'three';
import { common } from './light.js';
import { clamp, heading, random, smooth } from './route.js';
import { frame, length, onSpeedway, streetOffset } from '../route.js';

const { abs, min, max, floor, sin, cos, sqrt } = Math;
const TAU = Math.PI * 2;

// Exact Strada leaf blade silhouettes (maple/sấu, oak/bàng, birch/lộc vừng, narrow willow/liễu Hồ Gươm)
const outlines = [
  [65,4,66,23,84,17,82,24,94,22,92,28,111,27,105,38,116,43,104,48,107,55,88,52,84,56,108,68,106,73,121,86,109,85,110,94,97,88,95,96,81,75,77,74,85,104,76,101,74,114,70,111,64,124],
  [65,4,66,22,73,20,81,20,88,23,91,28,88,33,83,37,85,40,103,41,110,45,111,51,106,55,91,57,90,61,110,65,117,70,118,76,112,81,95,81,92,84,103,90,106,96,104,101,98,104,84,102,81,105,84,112,80,118,71,122,64,122],
  [65,4,66,22,84,24,81,26,99,29,95,32,113,37,108,39,120,47,114,48,119,55,114,55,115,63,109,63,111,72,105,71,105,79,100,77,98,87,94,86,92,94,88,93,85,102,82,101,79,107,76,106,71,115,69,114,64,124],
  [66,4,68,15,85,20,99,25,109,31,116,41,119,54,117,62,107,79,92,96,77,108,68,118,57,124],
];
const veins = [
  [[66,26,111,28],[64,27,120,86],[78,42,107,55],[86,53,107,68],[95,63,103,83],[71,66,78,74],[64,63,85,103],[64,84,74,114]],
  [[64,27,87,25],[65,35,108,48],[65,51,115,73],[64,70,102,97],[64,89,82,114]],
  [[64,24,99,29],[64,30,119,47],[64,38,114,63],[64,49,105,79],[64,62,92,94],[64,76,80,105],[64,92,72,114]],
  [[64,18,99,25],[64,23,113,37],[64,30,118,53],[64,40,112,68],[64,51,100,85],[64,64,89,98],[64,79,76,108]],
];
const bladeWidths = [.857, .578, .679, .231];

export function bladeMap() {
  const data = new Uint8ClampedArray(256 * 256 * 4);
  const rng = random(0xece502);
  const field = Float32Array.from({ length: 64 * 64 }, () => rng() - .5);
  function fleck(x, y) {
    const u = x | 0, v = y | 0, f = x - u, g = y - v, i = u + v * 64;
    return (field[i] * (1 - f) + field[i + 1] * f) * (1 - g) + (field[i + 64] * (1 - f) + field[i + 65] * f) * g;
  }
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const a = 4 * (x + y * 256), b = 4 * (255 - x + y * 256);
    const c = 4 * (x + (255 - y) * 256), d = 4 * (255 - x + (255 - y) * 256);
    data[a] = data[b] = data[c] = data[d] = 126 + 75 * fleck(x * .047, y * .062) + 36 * fleck(x * .182, y * .19) + 29 * rng();
    data[a + 2] = data[b + 2] = data[c + 2] = data[d + 2] = 36 + 37 * rng();
  }
  for (let k = 0; k < 4; k++) {
    const offset = (k & 1) * 512 + (k >> 1) * 131072;
    const ix = (x, y) => offset + (x + y * 256) * 4;
    const edge = outlines[k], points = [];
    for (let j = 0; j < edge.length; j += 2) points.push([edge[j], edge[j + 1]]);
    for (let j = edge.length - 4; j >= 0; j -= 2) {
      const x = edge[j], y = edge[j + 1];
      points.push([128 - x + .045 * (x - 64), y + sin(y * .19) * (x - 64) * .081]);
    }
    const crossings = [];
    for (let y = 4; y < 124; y++) {
      crossings.length = 0;
      for (let j = 0; j < points.length; j++) {
        const [x0, y0] = points[j], [x1, y1] = points[(j + 1) % points.length];
        if ((y0 <= y) === (y1 <= y)) continue;
        crossings.push(x0 + (x1 - x0) * (y - y0) / (y1 - y0));
      }
      crossings.sort((a, b) => a - b);
      for (let j = 0; j < crossings.length; j += 2) {
        const left = crossings[j] + (rng() - .5) * 1.5, right = crossings[j + 1] + (rng() - .5) * 1.5;
        for (let x = Math.ceil(left); x <= right; x++) {
          const i = ix(x, y);
          data[i + 3] = 255;
          if (min(x - left, right - x) < 1.9) data[i] *= .75;
        }
      }
    }
    function rib(x, y, tx, ty, r, light, curve) {
      const dx = tx - x, dy = ty - y, n = Math.ceil(Math.hypot(dx, dy) * 1.6);
      for (let j = 0; j <= n; j++) {
        const t = j / n, b = curve * t * (1 - t), u = x + t * dx - b * dy, v = y + t * dy + b * dx;
        const w = r * (1 - .66 * t) + .51;
        for (let p = Math.ceil(u - w); p <= u + w; p++) for (let q = Math.ceil(v - w); q <= v + w; q++) {
          const i = ix(p, q) + 1;
          const level = light * min(1, w - sqrt((p - u) ** 2 + (q - v) ** 2));
          if (level > data[i]) data[i] = level;
        }
      }
    }
    const bend = (rng() - .5) * .104, tipX = k === 3 ? 57 : 64;
    rib(64, 5, tipX, 123, 1.56, 246, bend);
    for (const sign of [-1, 1]) for (const [x, y, a, b] of veins[k]) {
      const t = (y - 5) / 118, mid = 64 + (tipX - 64) * t - bend * t * (1 - t) * 118;
      const root = mid + (x - 64) * sign, tip = 64 + (a - 64) * sign, ty = b + sign * .94;
      const curve = (rng() - .5) * .136;
      rib(root, y, tip, ty, .83, 198, curve);
      for (let j = 1; j <= 4; j++) {
        const f = .17 * j, c = curve * f * (1 - f);
        const u = root + (tip - root) * f - c * (ty - y), v = y + (ty - y) * f + c * (tip - root);
        rib(u, v, u + sign * (4 + rng() * 6), v + 6 + rng() * 6, .39, 123, (rng() - .5) * .136);
      }
    }
    for (let j = 0; j < 47; j++) {
      const y = 25 + (rng() * 72 | 0), side = rng() > .5 ? 1 : -1;
      let x = (59 + rng() * 9 | 0) + side * (rng() * 38 | 0);
      const bite = j < 3, droplet = j >= 20;
      if (bite) {
        x = 64;
        while (x > 3 && x < 124 && data[ix(x, y) + 3]) x += side;
      }
      const r = bite ? 2.6 + rng() * 4 : droplet ? .6 + rng() * 1.64 : 1 + rng() * 2.38;
      for (let u = max(0, floor(x - r - 1)); u <= min(127, x + r + 1); u++) {
        for (let v = floor(y - r - 1); v <= y + r + 1; v++) {
          const i = ix(u, v);
          const dist = ((x - u) ** 2 + (y - v) ** 2) / (r * r);
          if (droplet) {
            if (dist < 1.17) data[i + 2] = dist > .84 ? 7 : 168 + 74 * (v - y) / r;
          } else if (dist < 1.04) {
            if (bite || j < 6 && dist < .34) data[i + 3] = 0;
            else data[i] *= .59 + .28 * dist;
          } else if (dist < 1.41) data[i] *= .825;
        }
      }
    }
  }
  const map = new T.DataTexture(new Uint8Array(data.buffer), 256, 256, T.RGBAFormat);
  map.name = 'Strada leaf cuticle & venation';
  map.generateMipmaps = true;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return map;
}

export function foldedBlade(capacity) {
  const pos = [], uv = [], idx = [];
  for (const [z, w, h] of [[0,.09,.033],[.13,.37,.017],[.28,.5,.005],[.51,.5,0],[.77,.5,.019],[1,.284,.091]]) {
    const base = pos.length / 3;
    for (const j of [-1, 0, 1]) {
      const x = j * w;
      pos.push(x, h + abs(x) * (.157 + j * (.036 - .139 * z)), z - .5);
      uv.push(x + .5, z);
    }
    if (base) for (let j = 0; j < 2; j++) {
      const n = base + j;
      idx.push(n - 3, n, n + 1, n - 3, n + 1, n - 2);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('pigment', new T.InstancedBufferAttribute(new Float32Array(4 * capacity), 4).setUsage(T.DynamicDrawUsage));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

class LeafStream {
  constructor() { this.seed = 0; }
  next() {
    const x = this.seed = this.seed + 0x6d2b79f5 | 0;
    let t = Math.imul(x ^ x >>> 15, 1 | x);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }
}

const stride = 8, airLimit = 6, litterLimit = 46;
const nAir = 12, nLitter = 9, capacity = nAir * airLimit + nLitter * litterLimit;

// Hanoi Hồ Gươm fallen leaf palette: golden sấu leaves, warm bàng amber-ochre & sun-cured lộc vừng olive-gold
const colors = [
  0xb8843b, 0x9b7034, 0xc49546, 0x7d8a3f, 0xa86032, 0x87723e, 0xba944b, 0x6b7c38, 0x9e7d3b,
].map((rgb) => new T.Color(rgb).convertLinearToSRGB());

const sizeBySpecies = [1.14, 1.086, .976, 1.14];
const origin = new T.Vector3();

function hanoiDensity(d) {
  if (onSpeedway(d)) return 0.35;
  const s = ((d % length) + length) % length;
  // Lush tree canopy around Lê Thái Tổ, Đinh Tiên Hoàng (lakeside), Tràng Tiền & Hàng Khay
  if (s >= 484 && s <= 544) return 0.28; // keep Lý Thái Tổ granite entrance neat
  if (s >= 195 && s <= 260) return 0.15; // open Đông Kinh Nghĩa Thục square
  return 0.85;
}

function record() {
  return { d: 0, l: 0, size: 0, kind: 0, tone: 0, shade: 0, p: 0 };
}
function airPool() {
  return { id: Infinity, count: 0, items: Array.from({ length: airLimit }, () => ({
    ...record(), h: 0, rate: 0, start: 0, swirl: 0,
  })) };
}
function litterPool() {
  return { id: Infinity, count: 0, items: Array.from({ length: litterLimit }, () => ({
    ...record(), matrix: new T.Matrix4(), curl: 0, release: 0, energy: 0, skew: 0,
    start: Infinity, duration: 0, height: 0, d0: 0, l0: 0, turn: 0,
  })) };
}

function fillAir(cell, i, rng) {
  cell.id = i;
  cell.count = 0;
  rng.seed = 0x73c1 ^ Math.imul(i, 38873);
  for (let k = 0; k < airLimit; k++) {
    const d = (i + rng.next()) * stride;
    if (rng.next() >= hanoiDensity(d) * .78) continue;
    const q = cell.items[cell.count++];
    q.d = d;
    q.l = (rng.next() - .5) * 11.4;
    q.h = 6.2 + rng.next() * 4.8;
    q.rate = (.68 + rng.next() * .58) / q.h;
    q.start = rng.next();
    q.size = .072 + rng.next() * .078;
    q.p = rng.next() * TAU;
    q.swirl = 4.5 + rng.next() * 3.1;
    q.kind = floor(q.p * 4) & 3;
    q.tone = floor(rng.next() * colors.length);
    q.shade = .92 + .10 * q.start;
  }
}

function restPose(q) {
  const f = frame(q.d, streetOffset(q.d, q.l));
  const width = bladeWidths[q.kind], a0 = cos(q.p) * q.size, b0 = sin(q.p) * q.size;
  const e = q.matrix.elements;
  const rx = f.right.x, rz = f.right.z;
  const fx = f.forward.x, fz = f.forward.z;
  e[0] = (rx * a0 + fx * b0) * width; e[1] = 0; e[2] = (rz * a0 + fz * b0) * width; e[3] = 0;
  e[4] = 0; e[5] = q.size * q.curl; e[6] = 0; e[7] = 0;
  e[8] = rx * b0 - fx * a0; e[9] = 0; e[10] = rz * b0 - fz * a0; e[11] = 0;
  e[12] = f.position.x; e[13] = 0.030 + .0016 * q.energy; e[14] = f.position.z; e[15] = 1;
}

function fillLitter(cell, i, rng) {
  cell.id = i;
  cell.count = 0;
  for (let side = -1; side <= 1; side += 2) {
    rng.seed = Math.imul(i, 29761) ^ Math.imul(side, 13673) ^ 0x456ba;
    const d0 = (i + .18 + .64 * rng.next()) * stride, woods = hanoiDensity(d0);
    if (!woods || rng.next() >= woods ** .72) continue;
    const species = floor(rng.next() * 4);
    const x0 = 5.45 + rng.next() * 1.18; // nestled cleanly along the Hanoi kerbstone gutter (lanes ≈ 7m)
    const radius = .52 + 1.45 * rng.next();
    const reach = .55 + 1.85 * rng.next();
    const direction = rng.next() < .5 ? -1 : 1;
    const count = min(floor(litterLimit / 2), floor((11 + 12 * rng.next()) * (.55 + .45 * woods)));
    const spin = rng.next() * TAU, hue = floor(rng.next() * colors.length);
    for (let n = 0; n < count; n++) {
      if (cell.count >= litterLimit) break;
      const along = rng.next() + rng.next() - 1;
      const across = rng.next() + rng.next() - 1;
      const tail = n > count * .62 ? rng.next() ** 1.5 : 0;
      const d = d0 + along * radius + direction * tail * (1.7 + radius * .4);
      const l = side * clamp(x0 + across * .46 - reach * tail, 3.3, 6.72);
      const q = cell.items[cell.count++];
      q.d = d;
      q.l = l;
      q.p = spin + (rng.next() - .5) * 4.5 + tail * .55;
      q.kind = rng.next() > .70 ? floor(rng.next() * 4) : species;
      q.size = (.075 + .095 * rng.next()) * sizeBySpecies[q.kind];
      q.tone = rng.next() < .45 ? hue : floor(rng.next() * colors.length);
      q.shade = .78 + .30 * rng.next();
      q.curl = .24 + .42 * rng.next();
      q.release = rng.next();
      q.energy = rng.next();
      q.skew = rng.next() - .5;
      q.start = Infinity;
      restPose(q);
    }
  }
}

function lift(q, s, prevD, prevL, prevTime, strength) {
  const denom = s.d - prevD;
  if (abs(denom) < 1e-4) return;
  const t = clamp((q.d - 2.18 - prevD) / denom, 0, 1);
  const x = q.l - (prevL + (s.l - prevL) * t);
  const force = strength * (1 - smooth(.72, 4.4, abs(x)));
  if (force < .09 || q.release >= force * .72) return;
  const speed = sqrt(force);
  const d = q.d + speed * (.62 + 1.85 * q.energy);
  const l = clamp(q.l + speed * ((x < 0 ? -.46 : .46) + q.skew * .78), -6.75, 6.75);
  q.start = prevTime + (s.time - prevTime) * t;
  q.duration = (.38 + .52 * q.energy) * speed;
  q.height = (.14 + .62 * q.energy) * force;
  q.turn = (x < 0 ? -1 : 1) * (2.6 + q.energy * 6.5);
  q.p += q.turn;
  q.d0 = q.d;
  q.l0 = q.l;
  q.d = d;
  q.l = l;
  restPose(q);
}

const vertex = /*glsl*/`
  attribute vec4 pigment;
  uniform float damp;
  varying vec3 P,C,N;
  varying vec3 blade;
  void main(){
    float kind=floor(pigment.w);
    float still=2.*(pigment.w-kind);
    blade=vec3(.5*(uv+vec2(mod(kind,2.),floor(.5*kind))),still);
    C=pigment.rgb;
    vec3 local=position;
    float flatten=1.-.42*still*damp;
    local.y*=flatten;
    P=(instanceMatrix*vec4(local,1.)).xyz;
    vec3 a=instanceMatrix[0].xyz,b=instanceMatrix[1].xyz*flatten,c=instanceMatrix[2].xyz;
    N=normalize(cross(b,c)*normal.x+cross(c,a)*normal.y+cross(a,b)*normal.z);
    gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
  }
`;

const fragment = common + /*glsl*/`
  uniform sampler2D cuticle;
  uniform vec4 lampOutput[7];
  uniform float lampsOn,brakePower;
  uniform vec2 canopySample;
  uniform float damp;
  varying vec3 P,C,N;
  varying vec3 blade;
  void main(){
    vec2 dx=dFdx(blade.xy)*256.,dy=dFdy(blade.xy)*256.;
    float area=abs(dx.x*dy.y-dx.y*dy.x);
    vec4 leaf=textureLod(cuticle,blade.xy,min(3.21,.5*log2(max(1.,.61*area))));
    if(leaf.a<.424+canopySample.y*.72)discard;

    vec3 n=normalize(N)*(gl_FrontFacing?1.:-1.);
    vec3 eye=safeNorm(cameraPosition-P);
    float key=surfaceLight(P,vec3(0.,1.,0.));
    float settled=blade.z;
    float wet=damp*mix(.36,1.,settled);
    float back=max(0.,dot(-n,sun))*(1.-settled);
    float leafLight=.29+.55*max(0.,dot(n,sun));
    float ambient=mix(.89,1.017,settled)*(.91+.14*n.y);
    vec3 transmitted=vec3(.468,.58,.673)*back*(1.-.874*leaf.g);
    vec3 direct=keyLight*(vec3(leafLight)+transmitted)*key;
    direct.r*=1.-.106*dusk*back;
    float fold=2.*fract(blade.x*2.)-1.;
    vec3 vein=vec3(.189,.172,.095)*leaf.g*(1.-1.14*back);
    vec3 lamina=C*(.49+.93*leaf.r)*(.997-.069*abs(fold)+.038*fold)+vein;
    lamina*=vec3(1.,.818+.33*leaf.r,.872+.226*leaf.r);
    lamina*=1.-.106*wet;
    vec3 c=lamina*(bounce*ambient+direct)+lamina*streetLight(P,n)*.48;
    float bead=smoothstep(.33,.9,leaf.b);
    float fres=sq(1.-sat(dot(n,eye)));
    float gleam=pow(sat(dot(n,safeNorm(eye+sun))),51.);
    c+=wet*(bounce*(.022+.077*fres+.118*bead)+keyLight*key*(.091*gleam+.14*bead));
    vec2 delta=P.xz-playerPos.xz;
    if(settled>.01&&dot(delta,delta)<256.){
      vec2 side=vec2(-playerDir.z,playerDir.x);
      vec2 q=vec2(dot(delta,side),dot(delta,playerDir.xz));
      vec2 edge=max(abs(q)-vec2(.17,1.21),vec2(0.));
      float contact=1.-smoothstep(.54,1.31,length(edge));
      vec2 projected=abs(q+1.66*vec2(dot(sun.xz,side),dot(sun.xz,playerDir.xz)));
      float body=(1.-smoothstep(.73,1.28,projected.x))*(1.-smoothstep(1.37,2.38,projected.y));
      c*=mix(1.,(1.-.927*contact)*(1.-.488*body*(1.-rainCloud)),settled);
    }
    gl_FragColor=vec4(aerial(c,P),settled>.998?1.:.62);
  }
`;

export class StreetLeaves {
  constructor(scene, u) {
    const mat = new T.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      uniforms: { ...u, cuticle: { value: bladeMap() } },
      side: T.DoubleSide,
    });
    const mesh = this.mesh = new T.InstancedMesh(foldedBlade(capacity), mat, capacity);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.pigment = mesh.geometry.attributes.pigment;
    this.matrixRange = { start: 0, count: 0 };
    this.colorRange = { start: 0, count: 0 };
    mesh.name = 'Lá rụng Hồ Gươm · Strada drift';
    mesh.frustumCulled = false;
    mesh.layers.set(7);
    mesh.renderOrder = 12;
    mesh.count = 0;
    mesh.visible = false;
    scene.add(mesh);
    this.m = new T.Matrix4();
    this.slope = new T.Matrix4();
    this.p = new T.Vector3();
    this.spin = new T.Euler();
    this.scale = new T.Vector3();
    this.stream = new LeafStream();
    this.air = Array.from({ length: nAir }, airPool);
    this.litter = Array.from({ length: nLitter }, litterPool);
    this.reset();
  }
  reset() {
    this.last = NaN;
    this.time = NaN;
    this.lateral = 0;
    for (let i = 0; i < nLitter; i++) this.litter[i].id = Infinity;
  }
  place(q, m, rest) {
    if (this.mesh.count >= capacity) return;
    const i = this.mesh.count++, c = colors[q.tone], shade = q.shade;
    this.mesh.setMatrixAt(i, m);
    this.pigment.setXYZW(i, c.r * shade, c.g * shade, c.b * shade, q.kind + .5 * rest);
  }
  fall(q, t, strength, cam) {
    const cycle = t * q.rate + q.start;
    const life = cycle - floor(cycle), a = q.p + t * q.swirl;
    const flutter = sin(a) * .394 + .28 * cos(a * .535);
    const b = q.p + t * 1.72;
    const h = q.h * (1 - life) + .17 * flutter;
    const l = q.l + 1.14 * cos(b) + flutter * .527;
    const d = q.d + .737 * sin(b) + .633 * cos(a * .571);
    const f = frame(d, streetOffset(d, l));
    origin.set(f.position.x, h, f.position.z);
    const size = strength * q.size * smooth(0, .15, life) * smooth(.08, .526, h) * smooth(1.69, 5.64, cam.distanceToSquared(origin));
    if (size < .007) return;
    const m = this.m.makeRotationFromEuler(this.spin.set(flutter, 2.4 * b, 1.43 * sin(a * .69), 'XYZ'));
    m.scale(this.scale.set(size * bladeWidths[q.kind], size, size)).setPosition(origin);
    this.place(q, m, 0);
  }
  flutter(q, phase, scale) {
    const f = phase * (2 - phase), lifted = 4 * phase * (1 - phase);
    const d = q.d0 + (q.d - q.d0) * f, l = q.l0 + (q.l - q.l0) * f;
    const h = q.height * lifted * (.908 + .092 * sin(phase * 13.8 + q.turn));
    const fr = frame(d, streetOffset(d, l));
    origin.set(fr.position.x, h + 0.032, fr.position.z);
    const yaw = q.p - (1 - f) * q.turn;
    const spread = smooth(.001, .069, h);
    const m = this.slope.makeRotationFromEuler(this.spin.set(0, -heading(d), 0, 'YXZ'));
    m.multiply(this.m.makeRotationFromEuler(this.spin.set(1.15 * sin(phase * 13.8) * spread, yaw, spread * cos(phase * 9.67), 'YXZ')));
    const size = scale * q.size;
    m.scale(this.scale.set(size * bladeWidths[q.kind], size * (q.curl + (1 - q.curl) * spread), size)).setPosition(origin);
    this.place(q, m, 1 - spread);
  }
  update(state, cam, time, rain, wetness) {
    const mesh = this.mesh, d = state.d;
    if (time < this.time || abs(this.last - d) > 16) this.reset();
    mesh.count = 0;

    const dry = 1 - smooth(.16, .88, rain);
    if (dry > .01) {
      const cell = floor(d / stride);
      for (let j = cell - 2; j <= cell + 9; j++) {
        const list = this.air[((j % nAir) + nAir) % nAir];
        if (list.id !== j) fillAir(list, j, this.stream);
        for (let i = 0; i < list.count; i++) {
          const q = list.items[i], z = q.d - d;
          const att = dry * smooth(-16, -6, z) * (1 - smooth(52, 82, z));
          if (att > .05) this.fall(q, time, att, cam);
        }
      }
    }

    const strength = d > this.last && time > this.time
      ? smooth(6, 28, Math.abs(state.vel)) * (1 - .55 * wetness) * (1 - smooth(.08, .45, rain)) : 0;
    const sObj = { d: state.d, l: state.l, time };
    const cell = floor(d / stride);
    for (let j = cell - 4; j <= cell + 4; j++) {
      const list = this.litter[((j % nLitter) + nLitter) % nLitter];
      if (list.id !== j) fillLitter(list, j, this.stream);
      for (let i = 0; i < list.count; i++) {
        const q = list.items[i];
        if (strength && q.start === Infinity && q.d > this.last + 2.18 && q.d <= d + 2.18) {
          lift(q, sObj, this.last, this.lateral, this.time, strength);
        }
        const e = q.matrix.elements;
        const range = (e[12] - cam.x) ** 2 + (e[13] - cam.y) ** 2 + (e[14] - cam.z) ** 2;
        if (range >= 680) continue;
        const scale = 1 - smooth(240, 680, range);
        if (scale < .077) continue;
        if (time - q.start >= 0 && time - q.start < q.duration) {
          this.flutter(q, (time - q.start) / q.duration, scale);
        } else if (scale === 1) {
          this.place(q, q.matrix, 1);
        } else {
          this.place(q, this.m.copy(q.matrix).scale(this.scale.setScalar(scale)), 1);
        }
      }
    }
    this.last = d;
    this.lateral = state.l;
    this.time = time;
    mesh.visible = mesh.count > 0;
    if (!mesh.visible) return;
    this.matrixRange.count = mesh.count * 16;
    this.colorRange.count = mesh.count * 4;
    mesh.instanceMatrix.updateRanges[0] = this.matrixRange;
    this.pigment.updateRanges[0] = this.colorRange;
    mesh.instanceMatrix.needsUpdate = this.pigment.needsUpdate = true;
  }
}
