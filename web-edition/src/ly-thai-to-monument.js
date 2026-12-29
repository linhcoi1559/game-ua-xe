// Museum-grade Hanoi landmark complex at exact OpenStreetMap coordinates:
// - Tượng đài Vua Lý Thái Tổ [74.9, 53.9]: carved granite terrace with weathered
//   patina & crevice AO, 5 broad steps flanked by sculpted rồng đá (stone dragons),
//   carved lotus balustrade, polished black granite pedestal reflecting live 256px
//   HDR cubemap with gilded bronze friezes & "LÝ THÁI TỔ · 974 – 1028", bronze tripod
//   cauldron (đỉnh đồng), high-detail sculpted Emperor bronze statue with vertex-baked
//   drapery crevice AO, and real botany.webp alpha-cutout trimmed Hanoi bonsai trees.
// - Nhà Bát Giác [93.6, 56.8]: granite octagonal podium, dark ironwood (gỗ lim) columns
//   & carved railing, louvered wooden clerestory, two-tiered bright terracotta clay-tile
//   roof with 8 cream-gold upturned corner ridge finials (đao mái vàng) & lotus apex.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { common } from './strada/light.js';
import { createRoofMaterial } from './strada/village-facade.js';

export const LY_THAI_TO_POS = [58.5, 53.9];
export const OCTAGONAL_HOUSE_POS = [82.5, 56.2];

// Ceremonial granite plaza footprint East of Đinh Tiên Hoàng sidewalk (no buildings/grass inside)
export function inLyThaiToPlaza(x, z) {
  const westEdge = 40.5 - 0.16 * (z - 54.8);
  return x >= westEdge && x <= 102 && z >= 39 && z <= 70;
}

// Wide unobstructed approach sightline along Đinh Tiên Hoàng (d = 474..552) so ZERO curb
// trees or lamp poles block Tượng đài Lý Thái Tổ from approaching drivers, matching real Vườn hoa!
export function inLyThaiToSightline(x, z) {
  if (inLyThaiToPlaza(x, z)) return true;
  const westEdge = 31.5 - 0.16 * (z - 54.8);
  return x >= westEdge && x <= 74 && z >= 26 && z <= 74;
}

// Dual-lobe Strada-calibrated metallic bronze shader sampling the live HDR `probe`
// cubemap + vertex-baked sculptural crevice AO (`vAO`) + subtle verdigris patina.
// Calibrated directly in Strada's display light space (no double-gamma blowout!).
function makeBronzeMaterial(u, baseHex = 0x3e2d1e, goldHex = 0xb08446) {
  const b = new T.Color().setHex(baseHex, T.LinearSRGBColorSpace);
  const g = new T.Color().setHex(goldHex, T.LinearSRGBColorSpace);
  return new T.ShaderMaterial({
    name: 'Sculpted Antique Bronze · Lý Thái Tổ',
    uniforms: {
      ...u,
      uBronzeBase: { value: new T.Vector3(b.r, b.g, b.b) },
      uBronzeGold: { value: new T.Vector3(g.r, g.g, g.b) },
    },
    vertexShader: /*glsl*/`
      attribute float vAO;
      varying vec3 P, N;
      varying float occ;
      void main() {
        P = (modelMatrix * vec4(position, 1.0)).xyz;
        N = normalize(mat3(modelMatrix) * normal);
        occ = vAO > 0.001 ? vAO : 1.0;
        gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.0);
      }
    `,
    fragmentShader: common + /*glsl*/`
      uniform samplerCube probe;
      uniform sampler2D chip;
      uniform vec3 uBronzeBase, uBronzeGold;
      uniform float cityNight;
      varying vec3 P, N;
      varying float occ;
      void main() {
        vec3 n = safeNorm(N);
        vec3 V = safeNorm(cameraPosition - P);
        vec3 grain = texture2D(fields, P.xz * 0.65 + P.y * vec2(0.38, 0.44)).rgb;
        vec3 micro = texture2D(chip, P.xz * 2.2 + P.y * vec2(1.4, 1.7)).rgb;

        // Subtle cast-bronze micro-bump normal perturbation
        vec3 upRef = abs(n.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
        vec3 T = normalize(cross(upRef, n));
        vec3 B = cross(n, T);
        n = safeNorm(n + (T * (micro.r - 0.5) + B * (micro.g - 0.5)) * 0.14);

        // Burnished antique golden-brown bronze on raised ridges, deep espresso + subtle verdigris in recesses
        float ridge = smoothstep(0.32, 0.92, occ * 0.68 + n.y * 0.22 + grain.r * 0.20);
        vec3 verdigris = vec3(0.08, 0.14, 0.10);
        vec3 albedo = mix(uBronzeBase * 0.62, uBronzeGold, ridge * 0.62);
        albedo = mix(albedo, verdigris, (1.0 - occ) * 0.30 * smoothstep(0.40, 0.84, grain.g));

        float shade = mix(0.32, 1.0, surfaceLight(P + n * 0.05, n));
        float ao = mix(0.26, 1.0, occ * occ);
        vec3 fill = ambientLight(n, P) * (0.95 * ao);
        vec3 beam = keyLight * (0.10 + 0.90 * sat(dot(n, sun))) * shade * ao;
        vec3 col = albedo * 0.72 * (fill + beam);

        // Dual-lobe metallic specular + real live 256px HDR cubemap reflection
        vec3 H = normalize(V + sun);
        vec3 R = reflect(-V, n);
        float ndv = sat(dot(V, n));
        float ndh = sat(dot(n, H));
        float fres = 0.12 + 0.85 * pow(1.0 - ndv, 3.4);
        float rough = mix(0.22, 0.44, grain.b * 0.7 + (1.0 - occ) * 0.3);

        // Broad brushed patina lobe + razor-sharp sunlit cast-bronze ridge glint
        float specBroad = pow(ndh, mix(42.0, 16.0, rough)) * 0.58;
        float specSharp = pow(ndh, mix(180.0, 62.0, rough)) * 1.25;
        col += keyLight * mix(uBronzeGold, vec3(1.0, 0.88, 0.66), 0.42) * (specBroad + specSharp) * shade * ao * (1.0 - rainCloud * 0.7);

        vec3 env = textureCube(probe, R, rough * 3.0).rgb;
        col += env * mix(uBronzeBase, uBronzeGold, 0.72) * fres * ao * 0.52;
        col += albedo * streetLight(P, n) * 0.52 * ao;

        // Warm monument heritage uplighting at dusk & night
        float uplight = max(dusk * 0.68, cityNight * 1.45) * (1.0 - smoothstep(1.6, 11.8, P.y));
        col += uBronzeGold * vec3(1.22, 0.84, 0.38) * uplight * (0.30 + 0.70 * sat(0.45 - n.y)) * ao;

        vec3 display = aerial(col, P);
        gl_FragColor = vec4(passId > 1.5 ? pow(max(display, 0.0), vec3(2.2)) : display, 1.0);
      }
    `,
  });
}

// Photorealistic Hanoi granite shader calibrated directly in Strada's display light space
// (matching villages.js & landscape-surface.js with ZERO double-gamma snow-white blowout!).
function makeGraniteMaterial(u, hex = 0x626870, { polished = false, grid = false } = {}) {
  const c = new T.Color().setHex(hex, T.LinearSRGBColorSpace);
  return new T.ShaderMaterial({
    name: polished ? 'Polished Black Granite · Lý Thái Tổ' : 'Carved Granite · Lý Thái Tổ',
    uniforms: {
      ...u,
      uStoneTint: { value: new T.Vector3(c.r, c.g, c.b) },
      uPolished: { value: polished ? 1.0 : 0.0 },
      uGrid: { value: grid ? 1.0 : 0.0 },
    },
    vertexShader: /*glsl*/`
      attribute float vAO;
      varying vec3 P, N;
      varying float occ;
      void main() {
        P = (modelMatrix * vec4(position, 1.0)).xyz;
        N = normalize(mat3(modelMatrix) * normal);
        occ = vAO > 0.001 ? vAO : 1.0;
        gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.0);
      }
    `,
    fragmentShader: common + /*glsl*/`
      uniform sampler2D pbrPaveDiff, pbrPaveNorm, chip;
      uniform samplerCube probe;
      uniform vec3 uStoneTint;
      uniform float uPolished, uGrid, damp, cityNight;
      varying vec3 P, N;
      varying float occ;
      void main() {
        vec3 geoN = safeNorm(N);
        vec3 V = safeNorm(cameraPosition - P);
        vec3 upRef = abs(geoN.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
        vec3 T = normalize(cross(upRef, geoN));
        vec3 B = cross(geoN, T);
        vec2 wUV = abs(geoN.y) > 0.75 ? P.xz * 0.38 : vec2(dot(P, T), P.y) * 0.46;
        vec3 diff = texture2D(pbrPaveDiff, wUV).rgb;
        vec3 nMap = texture2D(pbrPaveNorm, wUV).rgb * 2.0 - 1.0;
        vec3 crystal = texture2D(chip, wUV * 4.0).rgb;
        vec3 weather = texture2D(fields, P.xz * 0.058 + P.y * vec2(0.04, 0.07)).rgb;
        vec3 n = safeNorm(geoN + (T * nMap.x + B * nMap.y) * mix(0.42, 0.05, uPolished));

        float lum = dot(diff, vec3(0.299, 0.587, 0.114));
        float speckle = mix(0.84, 1.16, crystal.r * 0.55 + crystal.g * 0.45);
        vec3 base = uStoneTint * mix(0.74, 1.16, lum) * speckle * (0.86 + 0.24 * weather.x);

        // Authentic square blue-gray Hanoi granite plaza slabs with weathered grout joints
        if (uGrid > 0.5 && abs(geoN.y) > 0.8) {
          vec2 tilePos = P.xz * 0.55;
          vec2 cell = fract(tilePos);
          vec2 id = floor(tilePos);
          float edgeD = min(min(cell.x, 1.0 - cell.x), min(cell.y, 1.0 - cell.y));
          float seam = smoothstep(0.0, 0.028, edgeD);
          float slabTone = 0.86 + 0.24 * hash21(id);
          vec3 groutCol = vec3(0.11, 0.12, 0.115);
          base = mix(groutCol, base * slabTone, seam);
        }

        // Ground contact weathering, waterline patina & step-riser crease darkening
        float riserAO = abs(geoN.y) < 0.5 ? mix(0.64, 1.0, smoothstep(0.06, 0.95, P.y)) : 1.0;
        float ao = occ * riserAO * (1.0 - damp * 0.22);

        float shade = surfaceLight(P + geoN * 0.06, geoN);
        vec3 col = base * (ambientLight(n, P) * 0.94 * ao + keyLight * (0.08 + 0.88 * sat(dot(n, sun))) * shade * ao);

        vec3 H = normalize(V + sun);
        float specPow = mix(36.0, 175.0, uPolished);
        float specStr = mix(0.12 + damp * 0.22, 0.58, uPolished);
        col += keyLight * pow(sat(dot(n, H)), specPow) * specStr * shade * (1.0 - rainCloud * 0.72);
        if (uPolished > 0.5 || damp > 0.08) {
          vec3 R = reflect(-V, n);
          float fres = 0.05 + 0.55 * pow(1.0 - sat(dot(V, n)), 3.6);
          vec3 env = textureCube(probe, R, mix(1.4, 0.40, uPolished)).rgb;
          col += env * fres * mix(damp * 0.34, 0.48, uPolished);
        }

        col += base * streetLight(P, n) * 0.48 * ao;
        float uplight = max(dusk * 0.42, cityNight * 0.92) * (1.0 - smoothstep(0.0, 5.4, P.y));
        col += base * vec3(1.12, 0.82, 0.44) * uplight * 0.32;

        vec3 display = aerial(col, P);
        gl_FragColor = vec4(passId > 1.5 ? pow(max(display, 0.0), vec3(2.2)) : display, 1.0);
      }
    `,
  });
}

// Real alpha-cutout Strada `botany.webp` foliage shader calibrated to match StreetTrees!
function makeBonsaiLeafMaterial(u) {
  return new T.ShaderMaterial({
    name: 'Hanoi Garden Bonsai Foliage · botany.webp',
    side: T.DoubleSide,
    uniforms: { ...u },
    vertexShader: /*glsl*/`
      uniform float clock;
      varying vec3 P, N;
      varying vec2 vUV;
      varying float vH;
      void main() {
        vec3 p = position;
        P = (modelMatrix * vec4(p, 1.0)).xyz;
        float sway = sin(clock * 1.8 + P.x * 0.9 + P.z * 0.7) * 0.014 * smoothstep(0.4, 3.2, p.y);
        p.x += sway;
        P = (modelMatrix * vec4(p, 1.0)).xyz;
        N = normalize(mat3(modelMatrix) * normal);
        vUV = uv;
        vH = smoothstep(0.35, 3.2, p.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.0);
      }
    `,
    fragmentShader: common + /*glsl*/`
      uniform sampler2D botany;
      varying vec3 P, N;
      varying vec2 vUV;
      varying float vH;
      void main() {
        vec4 tex = texture2D(botany, vUV);
        if (tex.a < 0.38) discard;
        vec3 n = safeNorm(mix(gl_FrontFacing ? N : -N, vec3(0.0, 1.0, 0.0), 0.34));
        vec3 V = safeNorm(cameraPosition - P);
        float lum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
        // Matched directly to Strada tropical StreetTrees emerald-olive palette
        vec3 base = mix(vec3(0.07, 0.145, 0.05), vec3(0.23, 0.36, 0.115), smoothstep(0.18, 0.84, lum) * (0.58 + 0.42 * vH));
        float shade = mix(0.38, 1.0, surfaceLight(P + n * 0.08, n));
        float ndl = sat(dot(n, sun) * 0.72 + 0.28);
        float sss = pow(sat(dot(-V, sun)), 3.2) * 0.36 * shade * (1.0 - rainCloud * 0.8);
        vec3 col = base * (ambientLight(n, P) * 0.96 + keyLight * (0.14 + 0.86 * ndl) * shade) + keyLight * vec3(0.24, 0.38, 0.09) * sss;
        col += base * streetLight(P, n) * 0.42;
        vec3 display = aerial(col, P);
        gl_FragColor = vec4(passId > 1.5 ? pow(max(display, 0.0), vec3(2.2)) : display, 1.0);
      }
    `,
  });
}

function makePlaqueMaterial() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#15181c';
  ctx.fillRect(0, 0, 512, 256);
  // Subtle polished granite crystal speckle
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.035)' : 'rgba(180,195,210,0.025)';
    ctx.fillRect((i * 73) % 512, (i * 137) % 256, 2, 2);
  }
  // Fine gilded hairline heritage frame
  ctx.strokeStyle = 'rgba(226, 188, 96, 0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, 476, 220);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f2ce74';
  ctx.font = '700 54px "Be Vietnam Pro", Georgia, serif';
  ctx.fillText('LÝ THÁI TỔ', 256, 102);
  ctx.fillStyle = '#d9b45e';
  ctx.font = '600 34px "Be Vietnam Pro", Georgia, serif';
  ctx.fillText('974 – 1028', 256, 168);

  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return new T.MeshStandardMaterial({ map: tex, roughness: 0.22, metalness: 0.34 });
}

function normGeom(g, aoVal = 1.0) {
  const out = g.index ? g.toNonIndexed() : g.clone();
  out.deleteAttribute('uv');
  if (!out.attributes.normal) out.computeVertexNormals();
  const count = out.attributes.position.count;
  if (!out.attributes.vAO) {
    out.setAttribute('vAO', new T.BufferAttribute(new Float32Array(count).fill(aoVal), 1));
  }
  return out;
}

// High-detail sculpted Emperor Lý Thái Tổ bronze statue (height = 6.35m from lotus base to crown).
// Bakes geometric drapery crevice AO into `vAO` so every carved fold has museum relief contrast.
export function buildEmperorStatueGeometry(heightScale = 1.0) {
  const parts = [];
  const push = (g, ao = 1.0) => parts.push(normGeom(g, ao));

  // 0. Carved bronze lotus-cloud statue plinth (y = 0 .. 0.32m)
  const lotus = new T.LatheGeometry([
    [0.0, 0.0], [1.14, 0.0], [1.10, 0.12], [1.02, 0.24], [0.96, 0.32], [0.0, 0.32],
  ].map(([r, y]) => new T.Vector2(r, y)), 28);
  push(lotus, 0.72);

  // 1. Multi-harmonic sculpted Long Bào (Imperial Dragon Robe) with deep organic drapery folds + baked crevice AO!
  const robeProfile = [
    [0.0, 0.28], [1.02, 0.28], [0.98, 0.65], [0.91, 1.25], [0.85, 1.95], [0.79, 2.65],
    [0.72, 3.24], // tailored imperial waist
    [0.78, 3.78], [0.87, 4.38], [0.84, 4.72], // broad regal imperial shoulders
    [0.34, 4.88], [0.22, 4.98], [0.0, 4.98],
  ].map(([r, y]) => new T.Vector2(r, y));
  const robe = new T.LatheGeometry(robeProfile, 48).toNonIndexed();
  const rPos = robe.attributes.position;
  const rAO = new Float32Array(rPos.count);
  for (let i = 0; i < rPos.count; i++) {
    const x = rPos.getX(i), y = rPos.getY(i), z = rPos.getZ(i);
    const a = Math.atan2(z, x);
    const skirtWeight = 1.0 - T.MathUtils.smoothstep(y, 2.6, 4.4);
    // Asymmetric sculptural vertical drapery folds sweeping smoothly down the silk robe
    const primaryFold = Math.sin(a * 7.0 + y * 0.42) * 0.052;
    const secondaryFold = Math.cos(a * 13.0 - y * 0.25) * 0.024;
    const fold = (primaryFold + secondaryFold) * skirtWeight;
    const frontFlat = z > 0 ? 0.85 : 1.03;
    rPos.setXYZ(i, x * (1 + fold) * 0.91, y, z * (1 + fold) * frontFlat * 0.76);
    // Deepen crevice AO inside concave drapery grooves & under waist/collar
    const grooveAO = T.MathUtils.clamp(0.76 + (primaryFold + secondaryFold) * 5.2, 0.42, 1.0);
    const underBelt = 1.0 - 0.24 * Math.exp(-Math.pow((y - 3.10) * 4.5, 2));
    rAO[i] = grooveAO * underBelt;
  }
  robe.computeVertexNormals();
  robe.setAttribute('vAO', new T.BufferAttribute(rAO, 1));
  parts.push(normGeom(robe));

  // Sweeping imperial back cloak & sculpted vertical shoulder pleats
  const backMantle = new T.CylinderGeometry(0.78, 1.02, 4.25, 24, 6, false, Math.PI * 0.62, Math.PI * 0.76);
  backMantle.translate(0, 2.52, -0.16);
  push(backMantle, 0.76);

  // Layered ceremonial silk cloud-collar (vân kiên) + embossed Imperial Dragon Chest Medallion (Bổ Tử)
  const collar = new T.TorusGeometry(0.44, 0.13, 12, 28);
  collar.rotateX(Math.PI / 2);
  collar.scale(1.44, 1.0, 0.88);
  collar.translate(0, 4.72, 0.02);
  push(collar, 0.92);
  const collarTrim = new T.TorusGeometry(0.56, 0.055, 8, 28);
  collarTrim.rotateX(Math.PI / 2);
  collarTrim.scale(1.36, 1.0, 0.84);
  collarTrim.translate(0, 4.54, 0.04);
  push(collarTrim, 0.88);

  // Embossed chest medallion & imperial jade belt plaques (Ngọc Đới)
  const medallion = new T.CylinderGeometry(0.26, 0.28, 0.08, 18);
  medallion.rotateX(Math.PI / 2);
  medallion.translate(0, 4.02, 0.56);
  push(medallion, 1.0);
  const belt = new T.TorusGeometry(0.66, 0.09, 10, 32);
  belt.rotateX(Math.PI / 2);
  belt.scale(0.95, 1.0, 0.78);
  belt.translate(0, 3.28, 0.04);
  push(belt, 0.96);
  for (let p = -3; p <= 3; p++) {
    const a = p * 0.28;
    const plaque = new T.BoxGeometry(0.14, 0.18, 0.06);
    plaque.rotateY(a);
    plaque.translate(Math.sin(a) * 0.66, 3.28, Math.cos(a) * 0.54 + 0.04);
    push(plaque, 1.0);
  }
  // Vertical embroidered front ceremonial sash panel with stepped borders
  const apron = new T.BoxGeometry(0.44, 2.86, 0.12);
  apron.translate(0, 1.80, 0.58);
  push(apron, 0.88);
  const apronCenter = new T.BoxGeometry(0.28, 2.74, 0.15);
  apronCenter.translate(0, 1.80, 0.60);
  push(apronCenter, 0.98);

  // 2. Right Arm (-X in local +Z front space): sculpted integrated royal sleeve + hand gripping Chiếu Dời Đô scroll
  const rightArm = new T.CatmullRomCurve3([
    new T.Vector3(-0.74, 4.56, 0.02),
    new T.Vector3(-0.92, 3.96, 0.24),
    new T.Vector3(-0.56, 3.82, 0.62),
    new T.Vector3(-0.18, 4.02, 0.74),
  ]);
  push(new T.TubeGeometry(rightArm, 18, 0.20, 14, false), 0.92);
  // Sculpted continuous silk sleeve drapery curtain tucked seamlessly under the right elbow into the robe
  const rDrapeShape = new T.Shape();
  rDrapeShape.moveTo(-0.88, 4.18);
  rDrapeShape.quadraticCurveTo(-0.98, 3.50, -0.78, 2.75);
  rDrapeShape.quadraticCurveTo(-0.54, 2.52, -0.44, 3.12);
  rDrapeShape.quadraticCurveTo(-0.42, 3.70, -0.26, 3.92);
  rDrapeShape.closePath();
  const rDrape = new T.ExtrudeGeometry(rDrapeShape, { depth: 0.36, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.08, bevelSegments: 3 });
  rDrape.translate(0, 0, 0.16);
  push(rDrape, 0.76);
  // Sculpted right hand clutching the scroll
  const rHand = new T.SphereGeometry(0.12, 12, 10);
  rHand.scale(0.92, 0.85, 1.15);
  rHand.translate(-0.16, 4.02, 0.78);
  push(rHand, 0.96);

  // Ornate Royal Decree Scroll (Chiếu Dời Đô) with gilded end-finials
  const scroll = new T.CylinderGeometry(0.078, 0.078, 0.98, 18);
  scroll.rotateZ(-0.16);
  scroll.rotateX(0.14);
  scroll.translate(-0.16, 4.18, 0.81);
  push(scroll, 1.0);
  for (const endY of [-0.49, 0.49]) {
    const cap = new T.SphereGeometry(0.098, 12, 8);
    cap.translate(-0.16 - endY * 0.16, 4.18 + endY * 0.98, 0.81 + endY * 0.14);
    push(cap, 1.0);
  }

  // 3. Left Arm (+X): graceful sovereign gesture toward Hồ Hoàn Kiếm with integrated tapered silk sleeve
  const leftArm = new T.CatmullRomCurve3([
    new T.Vector3(0.74, 4.56, 0.02),
    new T.Vector3(0.96, 3.98, 0.22),
    new T.Vector3(1.04, 3.52, 0.58),
    new T.Vector3(0.98, 3.34, 0.92),
  ]);
  push(new T.TubeGeometry(leftArm, 18, 0.19, 14, false), 0.92);
  // Smooth continuous sculpted left silk sleeve cascading organically from shoulder/elbow down toward hip
  const lDrapeShape = new T.Shape();
  lDrapeShape.moveTo(0.74, 4.35);
  lDrapeShape.quadraticCurveTo(1.10, 3.82, 1.08, 2.92);
  lDrapeShape.quadraticCurveTo(0.94, 2.38, 0.68, 2.52);
  lDrapeShape.quadraticCurveTo(0.56, 3.18, 0.58, 4.08);
  lDrapeShape.closePath();
  const lDrape = new T.ExtrudeGeometry(lDrapeShape, { depth: 0.36, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.09, bevelSegments: 3 });
  lDrape.translate(0, 0, 0.12);
  push(lDrape, 0.78);
  // Sculpted open sovereign left hand + thumb
  const lHand = new T.SphereGeometry(0.11, 12, 10);
  lHand.scale(0.84, 0.64, 1.44);
  lHand.translate(0.98, 3.30, 1.02);
  push(lHand, 0.98);
  const thumb = new T.CapsuleGeometry(0.030, 0.095, 4, 8);
  thumb.rotateX(Math.PI / 2);
  thumb.rotateY(-0.45);
  thumb.translate(0.89, 3.33, 1.06);
  push(thumb, 0.96);

  // 4. Sculpted Neck, Sovereign Head (brow, cheekbones, nose, ears, mustache, layered beard)
  const neck = new T.CylinderGeometry(0.20, 0.25, 0.36, 18);
  neck.translate(0, 5.04, 0.04);
  push(neck, 0.68);
  const head = new T.SphereGeometry(0.31, 24, 18);
  head.scale(0.88, 1.14, 0.96);
  head.translate(0, 5.36, 0.07);
  push(head, 0.94);
  // Sculpted brow ridge & cheekbone definition
  const brow = new T.BoxGeometry(0.36, 0.065, 0.14);
  brow.translate(0, 5.46, 0.28);
  push(brow, 0.96);
  const nose = new T.ConeGeometry(0.055, 0.17, 10);
  nose.rotateX(Math.PI * 0.45);
  nose.translate(0, 5.36, 0.37);
  push(nose, 1.0);
  for (const side of [-1, 1]) {
    const ear = new T.SphereGeometry(0.075, 10, 8);
    ear.scale(0.45, 1.35, 0.85);
    ear.translate(side * 0.27, 5.35, 0.05);
    push(ear, 0.82);
    // Sweeping imperial mustache
    const stache = new T.CapsuleGeometry(0.036, 0.14, 4, 8);
    stache.rotateZ(side * 1.15);
    stache.translate(side * 0.10, 5.21, 0.34);
    push(stache, 0.92);
  }
  // Layered flowing imperial beard cascading onto chest
  const beardMain = new T.ConeGeometry(0.135, 0.56, 14);
  beardMain.rotateX(Math.PI);
  beardMain.scale(1.02, 1.0, 0.52);
  beardMain.translate(0, 4.92, 0.27);
  push(beardMain, 0.84);

  // 5. Intricate Lý Dynasty Tall Flat-Topped Imperial Crown (Mũ Xung Thiên / Bình Thiên)
  const diadem = new T.TorusGeometry(0.31, 0.055, 10, 24);
  diadem.rotateX(Math.PI / 2);
  diadem.scale(0.92, 1.0, 1.04);
  diadem.translate(0, 5.58, 0.05);
  push(diadem, 0.98);
  const crownBody = new T.CylinderGeometry(0.285, 0.31, 0.48, 24);
  crownBody.scale(0.90, 1.0, 1.06);
  crownBody.translate(0, 5.88, 0.04);
  push(crownBody, 0.92);
  const crownTop = new T.CylinderGeometry(0.325, 0.29, 0.11, 24);
  crownTop.scale(0.94, 1.0, 1.10);
  crownTop.translate(0, 6.14, 0.04);
  push(crownTop, 1.0);
  // Embossed front imperial crest & twin compact royal crown pins
  const frontCrest = new T.CylinderGeometry(0.08, 0.10, 0.34, 12);
  frontCrest.scale(0.85, 1.0, 0.45);
  frontCrest.translate(0, 5.86, 0.34);
  push(frontCrest, 1.0);
  for (const side of [-1, 1]) {
    const pin = new T.CylinderGeometry(0.028, 0.028, 0.22, 8);
    pin.rotateZ(Math.PI / 2);
    pin.translate(side * 0.33, 5.62, 0.02);
    push(pin, 0.95);
  }

  const merged = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  if (heightScale !== 1.0) merged.scale(heightScale, heightScale, heightScale);
  merged.computeBoundingSphere();
  return merged;
}

// Sculpted Vietnamese stone dragon balustrade flanking the 5 monument front steps (rồng đá chầu)
function buildStoneDragonGeometry() {
  const parts = [];
  const push = (g, ao = 1.0) => parts.push(normGeom(g, ao));

  // Stepped carved stone cheek plinth beneath the dragon
  const base = new T.BoxGeometry(0.62, 0.72, 3.7);
  base.translate(0, 0.36, 0);
  push(base, 0.78);
  const rearBlock = new T.BoxGeometry(0.66, 1.22, 1.3);
  rearBlock.translate(0, 0.61, -1.25);
  push(rearBlock, 0.84);

  // Sinuous S-curved Lý-style dragon spine sloping down the ceremonial steps
  const spine = new T.CatmullRomCurve3([
    new T.Vector3(0, 1.34, -1.68),
    new T.Vector3(0, 1.22, -0.88),
    new T.Vector3(0, 0.94, 0.05),
    new T.Vector3(0, 0.72, 0.96),
    new T.Vector3(0, 0.92, 1.58),
  ]);
  push(new T.TubeGeometry(spine, 22, 0.22, 12, false), 0.92);

  // Carved dorsal flame-fins & cloud scroll ribs along the dragon back
  for (let i = 0; i < 8; i++) {
    const t = 0.10 + i * 0.11;
    const pt = spine.getPoint(t);
    const fin = new T.ConeGeometry(0.085, 0.26, 6);
    fin.rotateX(-0.38);
    fin.translate(pt.x, pt.y + 0.23, pt.z);
    push(fin, 1.0);
  }

  // Proud dragon head, open jaw holding sacred pearl (rồng ngậm ngọc) & swept mane horns
  const head = new T.SphereGeometry(0.27, 14, 10);
  head.scale(0.95, 0.92, 1.30);
  head.translate(0, 0.98, 1.74);
  push(head, 0.96);
  const upperJaw = new T.BoxGeometry(0.30, 0.14, 0.34);
  upperJaw.translate(0, 1.02, 2.00);
  push(upperJaw, 0.98);
  const lowerJaw = new T.BoxGeometry(0.26, 0.10, 0.28);
  lowerJaw.translate(0, 0.82, 1.96);
  push(lowerJaw, 0.84);
  const pearl = new T.SphereGeometry(0.085, 10, 8);
  pearl.translate(0, 0.92, 2.06);
  push(pearl, 1.0);
  for (const side of [-1, 1]) {
    const horn = new T.ConeGeometry(0.055, 0.30, 6);
    horn.rotateX(-0.68);
    horn.rotateZ(side * 0.26);
    horn.translate(side * 0.15, 1.22, 1.56);
    push(horn, 1.0);
  }

  const merged = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

// Builds real multi-branch bonsai woody trunk + alpha-cutout botany.webp leaf clusters!
function buildBotanicalBonsai(root, trunkMat, leafMat, positions) {
  const trunkParts = [];
  const leafPos = [], leafNorm = [], leafUV = [], leafIdx = [];
  let vBase = 0;

  // Pick lush green broadleaf sub-tile inside Strada's botany.webp atlas
  const addQuad = (cx, cy, cz, rx, ry, rz, size, u0, v0, u1, v1) => {
    const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz));
    const hw = size * 0.52, hh = size * 0.42;
    const corners = [
      new T.Vector3(-hw, -hh, 0), new T.Vector3(hw, -hh, 0),
      new T.Vector3(hw, hh, 0), new T.Vector3(-hw, hh, 0),
    ];
    const n = new T.Vector3(0, 0, 1).applyMatrix4(m).normalize();
    for (const c of corners) {
      c.applyMatrix4(m);
      leafPos.push(cx + c.x, cy + c.y, cz + c.z);
      leafNorm.push(n.x, n.y, n.z);
    }
    leafUV.push(u0, v0, u1, v0, u1, v1, u0, v1);
    leafIdx.push(vBase, vBase + 1, vBase + 2, vBase, vBase + 2, vBase + 3);
    vBase += 4;
  };

  for (const [tx, tz, sc] of positions) {
    // Gnarly forked bonsai trunk
    const mainTrunk = new T.CatmullRomCurve3([
      new T.Vector3(tx, 0.36, tz),
      new T.Vector3(tx + 0.08 * sc, 1.15 * sc, tz - 0.06 * sc),
      new T.Vector3(tx - 0.06 * sc, 2.05 * sc, tz + 0.05 * sc),
      new T.Vector3(tx, 3.05 * sc, tz),
    ]);
    trunkParts.push(normGeom(new T.TubeGeometry(mainTrunk, 10, 0.14 * sc, 7, false)));

    // 4 sculpted horizontal bonsai cloud pads filled with real crossed leaf-card clusters
    const pads = [
      [0.0, 1.18, 0.0, 1.12, 16],
      [0.44, 1.82, 0.24, 0.84, 12],
      [-0.42, 1.98, -0.22, 0.80, 12],
      [0.04, 2.58, 0.02, 0.78, 12],
      [0.0, 3.20, 0.0, 0.56, 10],
    ];
    for (let pi = 0; pi < pads.length; pi++) {
      const [px, py, pz, r, count] = pads[pi];
      if (pi === 1 || pi === 2) {
        const limb = new T.CatmullRomCurve3([
          new T.Vector3(tx, (py - 0.35) * sc, tz),
          new T.Vector3(tx + px * sc, py * sc, tz + pz * sc),
        ]);
        trunkParts.push(normGeom(new T.TubeGeometry(limb, 5, 0.065 * sc, 6, false)));
      }
      for (let k = 0; k < count; k++) {
        const ang = (k / count) * Math.PI * 2 + pi * 1.17;
        const dist = (0.18 + ((k * 37) % 100) / 100 * 0.72) * r * sc;
        const cx = tx + px * sc + Math.cos(ang) * dist;
        const cy = (py + (((k * 53) % 100) / 100 - 0.5) * 0.36) * sc;
        const cz = tz + pz * sc + Math.sin(ang) * dist;
        const cardSize = (0.68 + ((k * 29) % 100) / 100 * 0.38) * sc;
        // Crossed leaf cards tilted organically so foliage looks full from every angle
        addQuad(cx, cy, cz, 0.38, ang, 0.15, cardSize, 0.02, 0.52, 0.48, 0.98);
        addQuad(cx, cy, cz, -0.32, ang + 1.57, -0.12, cardSize, 0.52, 0.52, 0.98, 0.98);
      }
    }
  }

  const trunkMesh = new T.Mesh(mergeGeometries(trunkParts), trunkMat);
  for (const tp of trunkParts) tp.dispose();
  trunkMesh.userData.sunCaster = true;
  trunkMesh.layers.enable(3);
  root.add(trunkMesh);

  const leafGeo = new T.BufferGeometry();
  leafGeo.setAttribute('position', new T.Float32BufferAttribute(leafPos, 3));
  leafGeo.setAttribute('normal', new T.Float32BufferAttribute(leafNorm, 3));
  leafGeo.setAttribute('uv', new T.Float32BufferAttribute(leafUV, 2));
  leafGeo.setIndex(leafIdx);
  const leafMesh = new T.Mesh(leafGeo, leafMat);
  leafMesh.name = 'Cây bonsai vườn hoa Lý Thái Tổ';
  root.add(leafMesh);
}

// Curved upturned 8-sided Vietnamese clay-tile pagoda roof (for Nhà Bát Giác)
function buildOctagonalRoofGeometry(bottomR, topR, height, upturn = 0.34) {
  const sides = 8, rings = 10;
  const pos = [], uvs = [], idx = [];
  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    const radius = T.MathUtils.lerp(bottomR, topR, Math.pow(t, 0.90));
    const curveY = height * Math.pow(t, 1.28) + upturn * Math.pow(1 - t, 3.1);
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * Math.PI * 2 + Math.PI / 8;
      pos.push(Math.cos(a) * radius, curveY, Math.sin(a) * radius);
      uvs.push((s / sides) * bottomR * 1.45, t * Math.hypot(bottomR - topR, height) * 0.50);
    }
  }
  const stride = sides + 1;
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < sides; s++) {
      const a = r * stride + s, b = a + 1, c = a + stride, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Cream-gold hip ridge rib + upturned dragon/flame finial (đao mái vàng) for Nhà Bát Giác
function buildOctagonalRidgesGeometry(bottomR, topR, height, upturn = 0.34) {
  const parts = [];
  const push = (g) => parts.push(normGeom(g));
  for (let s = 0; s < 8; s++) {
    const a = (s / 8) * Math.PI * 2 + Math.PI / 8;
    const ca = Math.cos(a), sa = Math.sin(a);
    const pts = [];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      const r = T.MathUtils.lerp(bottomR + 0.14, topR + 0.04, Math.pow(t, 0.90));
      const y = height * Math.pow(t, 1.28) + upturn * Math.pow(1 - t, 3.1) + 0.09;
      pts.push(new T.Vector3(ca * r, y, sa * r));
    }
    const curve = new T.CatmullRomCurve3(pts);
    push(new T.TubeGeometry(curve, 12, 0.075, 6, false));

    const tipCurve = new T.CatmullRomCurve3([
      new T.Vector3(ca * (bottomR + 0.05), upturn + 0.08, sa * (bottomR + 0.05)),
      new T.Vector3(ca * (bottomR + 0.42), upturn + 0.24, sa * (bottomR + 0.42)),
      new T.Vector3(ca * (bottomR + 0.56), upturn + 0.62, sa * (bottomR + 0.56)),
    ]);
    push(new T.TubeGeometry(tipCurve, 8, 0.068, 6, false));
  }
  const merged = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

export function makeLyThaiToComplex(scene, u) {
  const root = new T.Group();
  root.name = 'Quần thể Tượng đài Lý Thái Tổ & Nhà Bát Giác';

  const bronzeMat = makeBronzeMaterial(u, 0x3b2a1c, 0xa87c3e);
  const darkBronzeMat = makeBronzeMaterial(u, 0x261b12, 0x73532c);
  const goldTrimMat = makeBronzeMaterial(u, 0x997028, 0xf2cb6c);
  const plazaGranite = makeGraniteMaterial(u, 0x676d75, { grid: true });
  const lightGranite = makeGraniteMaterial(u, 0x7c828a);
  const midGranite = makeGraniteMaterial(u, 0x585e66);
  const blackGranite = makeGraniteMaterial(u, 0x1a1e24, { polished: true });
  const ironwoodMat = new T.MeshStandardMaterial({ color: 0x362319, roughness: 0.70, metalness: 0.06 });
  const goldRidgeMat = new T.MeshStandardMaterial({ color: 0xebd7a0, roughness: 0.48, metalness: 0.18 });
  const trunkMat = new T.MeshStandardMaterial({ color: 0x453526, roughness: 0.90 });
  const bonsaiLeafMat = makeBonsaiLeafMaterial(u);
  const roofMat = createRoofMaterial(u, 0xb84626);

  const addMesh = (parent, geom, mat, x = 0, y = 0, z = 0, ry = 0) => {
    const m = new T.Mesh(geom, mat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.userData.sunCaster = true;
    m.layers.enable(3);
    parent.add(m);
    return m;
  };

  // 1. Wide Expansive Blue-Gray Granite Square-Slab Plaza flush East of Đinh Tiên Hoàng sidewalk
  const plaza = addMesh(root, new T.BoxGeometry(60.0, 0.12, 31), plazaGranite, 71.5, 0.04, 54.6, -0.16);
  plaza.userData.sunCaster = false;
  plaza.layers.set(0);

  const runner = addMesh(root, new T.BoxGeometry(11.5, 0.018, 8.2), midGranite, 47.4, 0.105, 52.8, -0.16);
  runner.userData.sunCaster = false;
  runner.layers.set(0);

  // Authentic Hanoi Vườn hoa Lý Thái Tổ low carved granite bollards + trimmed boxwood hedge borders
  // flanking the ceremonial granite apron along Đinh Tiên Hoàng (matching real park layout!)
  const hedgeMat = new T.MeshStandardMaterial({ color: 0x264a22, roughness: 0.88 });
  for (let bi = -5; bi <= 5; bi++) {
    if (Math.abs(bi) <= 1) continue; // wide open central pedestrian entrance
    const bz = 53.6 + bi * 2.55;
    const bx = 42.1 - 0.16 * (bz - 54.8);
    addMesh(root, new T.CylinderGeometry(0.14, 0.18, 0.68, 10), midGranite, bx, 0.44, bz);
    addMesh(root, new T.SphereGeometry(0.15, 10, 8), lightGranite, bx, 0.82, bz);
  }
  for (const side of [-1, 1]) {
    const hz = 53.6 + side * 12.2;
    const hx = 48.2 - 0.16 * (hz - 54.8);
    addMesh(root, new T.BoxGeometry(10.5, 0.34, 1.85), midGranite, hx, 0.25, hz, -0.16);
    addMesh(root, new T.BoxGeometry(9.9, 0.54, 1.35), hedgeMat, hx, 0.62, hz, -0.16);
  }

  // 2. Tượng đài Vua Lý Thái Tổ at exact OSM coordinates [74.9, 53.9], facing West
  const [mx, mz] = LY_THAI_TO_POS;
  const monumentHeading = -Math.PI / 2 - 0.14;
  const monument = new T.Group();
  monument.name = 'Tượng đài Lý Thái Tổ';
  monument.position.set(mx, 0, mz);
  monument.rotation.y = monumentHeading;

  const monumentAnchor = new T.Group();
  monumentAnchor.name = 'anchor:ly-thai-to';
  monument.add(monumentAnchor);

  // 2a. Rectangular carved granite terrace with overhanging chamfered coping
  addMesh(monumentAnchor, new T.BoxGeometry(15.6, 1.02, 10.0), lightGranite, 0, 0.56, -0.2);
  addMesh(monumentAnchor, new T.BoxGeometry(16.0, 0.14, 10.4), midGranite, 0, 1.08, -0.2);

  // 2b. Five broad gray granite steps descending West (+Z)
  for (let step = 0; step < 5; step++) {
    const sy = 0.14 + step * 0.20;
    const sz = 7.45 - step * 0.62;
    addMesh(monumentAnchor, new T.BoxGeometry(6.4, 0.22, 0.68), lightGranite, 0, sy, sz);
  }

  // 2c. Two sculpted curved Vietnamese stone dragons (rồng đá ngậm ngọc) flanking the steps
  const dragonGeo = buildStoneDragonGeometry();
  for (const side of [-1, 1]) {
    addMesh(monumentAnchor, dragonGeo, midGranite, side * 3.48, 0.10, 6.22);
  }

  // 2d. Carved granite balustrade along terrace perimeter
  const addBalustradeRun = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const ry = Math.atan2(x1 - x0, z1 - z0);
    const cx = (x0 + x1) * 0.5, cz = (z0 + z1) * 0.5;
    addMesh(monumentAnchor, new T.BoxGeometry(0.24, 0.12, len), lightGranite, cx, 1.98, cz, ry);
    addMesh(monumentAnchor, new T.BoxGeometry(0.22, 0.14, len), midGranite, cx, 1.24, cz, ry);
    const posts = Math.max(2, Math.round(len / 0.72));
    for (let i = 0; i <= posts; i++) {
      const t = i / posts;
      const px = T.MathUtils.lerp(x0, x1, t), pz = T.MathUtils.lerp(z0, z1, t);
      const isCorner = i === 0 || i === posts;
      addMesh(
        monumentAnchor,
        new T.BoxGeometry(isCorner ? 0.36 : 0.12, isCorner ? 1.08 : 0.68, isCorner ? 0.36 : 0.12),
        isCorner ? midGranite : lightGranite,
        px,
        isCorner ? 1.66 : 1.61,
        pz,
      );
      if (isCorner) {
        addMesh(monumentAnchor, new T.SphereGeometry(0.16, 12, 8), lightGranite, px, 2.26, pz);
      }
    }
  };
  addBalustradeRun(-7.6, 4.68, -3.55, 4.68);
  addBalustradeRun(3.55, 4.68, 7.6, 4.68);
  addBalustradeRun(-7.6, 4.68, -7.6, -5.05);
  addBalustradeRun(7.6, 4.68, 7.6, -5.05);
  addBalustradeRun(-7.6, -5.05, 7.6, -5.05);

  // 2e. Ornate bronze tripod incense cauldron (đỉnh đồng tam sự) centered in front of the stairs
  addMesh(monumentAnchor, new T.CylinderGeometry(1.08, 1.22, 0.44, 8), midGranite, 0, 0.32, 9.65, Math.PI / 8);
  for (let l = 0; l < 3; l++) {
    const la = (l / 3) * Math.PI * 2 + Math.PI / 6;
    addMesh(monumentAnchor, new T.CylinderGeometry(0.08, 0.11, 0.42, 8), darkBronzeMat, Math.cos(la) * 0.42, 0.72, 9.65 + Math.sin(la) * 0.42);
  }
  const urnBody = new T.LatheGeometry([
    [0.0, 0.0], [0.44, 0.0], [0.36, 0.18], [0.60, 0.44], [0.64, 0.78], [0.50, 1.04], [0.60, 1.14], [0.46, 1.14], [0.42, 0.92], [0.0, 0.92],
  ].map(([r, y]) => new T.Vector2(r, y)), 24);
  addMesh(monumentAnchor, urnBody, bronzeMat, 0, 0.68, 9.65);
  for (const side of [-1, 1]) {
    addMesh(monumentAnchor, new T.TorusGeometry(0.20, 0.046, 8, 16), goldTrimMat, side * 0.62, 1.56, 9.65);
  }
  const incenseMat = new T.MeshBasicMaterial({ color: 0xe63c24 });
  addMesh(monumentAnchor, new T.CylinderGeometry(0.03, 0.09, 0.38, 8), incenseMat, 0, 1.84, 9.65);

  // 2f. Sharp Rectangular Polished Black Granite Pedestal with bronze architectural moldings
  addMesh(monumentAnchor, new T.BoxGeometry(4.25, 0.46, 3.75), blackGranite, 0, 1.38, -0.35);
  addMesh(monumentAnchor, new T.BoxGeometry(3.55, 0.36, 3.15), blackGranite, 0, 1.78, -0.35);
  addMesh(monumentAnchor, new T.BoxGeometry(2.90, 2.28, 2.56), blackGranite, 0, 3.10, -0.35);
  // Subtle gilded bronze architectural frieze moldings framing top & bottom of black monolith
  addMesh(monumentAnchor, new T.BoxGeometry(3.04, 0.10, 2.70), goldTrimMat, 0, 2.00, -0.35);
  addMesh(monumentAnchor, new T.BoxGeometry(3.08, 0.12, 2.74), goldTrimMat, 0, 4.24, -0.35);
  addMesh(monumentAnchor, new T.BoxGeometry(3.22, 0.22, 2.88), blackGranite, 0, 4.40, -0.35);
  addMesh(monumentAnchor, new T.BoxGeometry(2.60, 0.22, 2.30), darkBronzeMat, 0, 4.60, -0.35);

  // Crisp gold-on-black front inscription "LÝ THÁI TỔ / 974 – 1028"
  const plaque = new T.Mesh(new T.PlaneGeometry(2.54, 1.28), makePlaqueMaterial());
  plaque.position.set(0, 3.16, 0.94);
  monumentAnchor.add(plaque);

  // 2g. The Majestic ~7.1m High-Detail Sculpted Bronze Statue of Emperor Lý Thái Tổ (apex ≈ 11.8m!)
  const emperorGeo = buildEmperorStatueGeometry(1.12);
  addMesh(monumentAnchor, emperorGeo, bronzeMat, 0, 4.68, -0.35);

  // 2h. Real botanical trimmed Hanoi garden bonsai trees (botany.webp foliage + woody trunks!)
  const bonsaiPositions = [
    [-9.8, 3.4, 1.05], [9.8, 3.4, 1.05],
    [-10.6, -2.4, 1.15], [10.6, -2.4, 1.15],
    [-6.2, -7.2, 0.95], [6.2, -7.2, 0.95],
  ];
  for (const [tx, tz] of bonsaiPositions) {
    addMesh(monumentAnchor, new T.BoxGeometry(2.4, 0.36, 2.4), midGranite, tx, 0.24, tz);
  }
  buildBotanicalBonsai(monumentAnchor, trunkMat, bonsaiLeafMat, bonsaiPositions);

  // Four classic Hanoi park lamp standards framing the front plaza corners
  const lampGlobeMat = new T.MeshBasicMaterial({ color: 0xffebb8 });
  for (const sx of [-1, 1]) {
    for (const sz of [10.4, -6.2]) {
      addMesh(monumentAnchor, new T.CylinderGeometry(0.09, 0.16, 4.3, 10), darkBronzeMat, sx * 9.6, 2.15, sz);
      addMesh(monumentAnchor, new T.SphereGeometry(0.26, 12, 10), lampGlobeMat, sx * 9.6, 4.46, sz);
    }
  }
  root.add(monument);

  // 3. Nhà Bát Giác (Octagonal House, 1901) at exact OSM coordinates [93.6, 56.8]
  const [ox, oz] = OCTAGONAL_HOUSE_POS;
  const octHouse = new T.Group();
  octHouse.name = 'Nhà Bát Giác · Vườn hoa Lý Thái Tổ';
  octHouse.position.set(ox, 0, oz);

  const octAnchor = new T.Group();
  octAnchor.name = 'anchor:nha-bat-giac';
  octHouse.add(octAnchor);

  addMesh(octAnchor, new T.CylinderGeometry(5.65, 5.95, 0.86, 8), lightGranite, 0, 0.43, 0, Math.PI / 8);
  addMesh(octAnchor, new T.CylinderGeometry(5.80, 5.80, 0.14, 8), midGranite, 0, 0.90, 0, Math.PI / 8);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI * 0.5;
    for (let st = 0; st < 3; st++) {
      const r = 6.55 - st * 0.36;
      addMesh(octAnchor, new T.BoxGeometry(2.3, 0.26, 0.42), lightGranite, Math.cos(a) * r, 0.16 + st * 0.25, Math.sin(a) * r, -a + Math.PI / 2);
    }
  }

  const colR = 4.78;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const cx = Math.cos(a) * colR, cz = Math.sin(a) * colR;
    addMesh(octAnchor, new T.BoxGeometry(0.56, 0.92, 0.56), midGranite, cx, 1.38, cz, -a);
    addMesh(octAnchor, new T.BoxGeometry(0.64, 0.12, 0.64), lightGranite, cx, 1.88, cz, -a);
    addMesh(octAnchor, new T.CylinderGeometry(0.16, 0.19, 3.62, 12), ironwoodMat, cx, 3.72, cz);
    addMesh(octAnchor, new T.BoxGeometry(0.38, 0.26, 0.52), ironwoodMat, cx, 5.38, cz, -a);

    if (i % 2 === 1) {
      const aNext = ((i + 1) / 8) * Math.PI * 2 + Math.PI / 8;
      const nx = Math.cos(aNext) * colR, nz = Math.sin(aNext) * colR;
      const mx0 = (cx + nx) * 0.5, mz0 = (cz + nz) * 0.5;
      const span = Math.hypot(nx - cx, nz - cz) - 0.55;
      const ry = Math.atan2(nx - cx, nz - cz);
      addMesh(octAnchor, new T.BoxGeometry(0.12, 0.10, span), ironwoodMat, mx0, 1.82, mz0, ry);
      addMesh(octAnchor, new T.BoxGeometry(0.10, 0.08, span), ironwoodMat, mx0, 1.18, mz0, ry);
      for (let b = -3; b <= 3; b++) {
        const bx = mx0 + Math.sin(ry) * (b * span * 0.13);
        const bz = mz0 + Math.cos(ry) * (b * span * 0.13);
        addMesh(octAnchor, new T.BoxGeometry(0.06, 0.62, 0.06), ironwoodMat, bx, 1.50, bz, ry);
      }
    }
  }

  addMesh(octAnchor, new T.CylinderGeometry(4.92, 4.92, 0.36, 8), ironwoodMat, 0, 5.54, 0, Math.PI / 8);

  const lowerRoof = buildOctagonalRoofGeometry(6.55, 3.05, 2.08, 0.36);
  addMesh(octAnchor, lowerRoof, roofMat, 0, 5.56, 0);
  addMesh(octAnchor, buildOctagonalRidgesGeometry(6.55, 3.05, 2.08, 0.36), goldRidgeMat, 0, 5.56, 0);

  addMesh(octAnchor, new T.CylinderGeometry(2.92, 3.02, 1.24, 8), ironwoodMat, 0, 7.98, 0, Math.PI / 8);
  for (const ly of [7.62, 7.98, 8.34]) {
    addMesh(octAnchor, new T.CylinderGeometry(3.04, 3.04, 0.07, 8), goldRidgeMat, 0, ly, 0, Math.PI / 8);
  }

  const upperRoof = buildOctagonalRoofGeometry(4.25, 0.24, 2.42, 0.34);
  addMesh(octAnchor, upperRoof, roofMat, 0, 8.42, 0);
  addMesh(octAnchor, buildOctagonalRidgesGeometry(4.25, 0.24, 2.42, 0.34), goldRidgeMat, 0, 8.42, 0);

  const apexProfile = [
    [0.0, 0.0], [0.42, 0.0], [0.34, 0.22], [0.22, 0.42], [0.32, 0.68], [0.26, 0.94], [0.12, 1.15], [0.04, 1.48], [0.0, 1.54],
  ].map(([r, y]) => new T.Vector2(r, y));
  addMesh(octAnchor, new T.LatheGeometry(apexProfile, 16), goldRidgeMat, 0, 10.80, 0);

  root.add(octHouse);
  scene.add(root);

  return {
    root,
    anchors: {
      'ly-thai-to': { group: monumentAnchor, targetHeight: 10.6 },
      'nha-bat-giac': { group: octAnchor, targetHeight: 12.2 },
    },
  };
}
