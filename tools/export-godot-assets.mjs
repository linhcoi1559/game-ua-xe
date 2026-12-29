import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const WEB_ROOT = path.join(ROOT, 'web-edition');
const GODOT_ASSETS = path.join(ROOT, 'pc-native', 'assets');

fs.mkdirSync(path.join(GODOT_ASSETS, 'cars'), { recursive: true });
fs.mkdirSync(path.join(GODOT_ASSETS, 'pbr'), { recursive: true });
fs.mkdirSync(path.join(GODOT_ASSETS, 'facades'), { recursive: true });
fs.mkdirSync(path.join(GODOT_ASSETS, 'data'), { recursive: true });
fs.mkdirSync(path.join(GODOT_ASSETS, 'models'), { recursive: true });

const CAR_META = [
  { id: 0, name: 'Corsa 6S', defaultPaint: '#9e1508', powerHp: 518, weightKg: 1510, grip: 1.08, redline: 8200, cylinders: 6 },
  { id: 1, name: 'Falco R', defaultPaint: '#e5980e', powerHp: 702, weightKg: 1430, grip: 1.16, redline: 9000, cylinders: 10 },
  { id: 2, name: 'Strale 82', defaultPaint: '#164a8a', powerHp: 362, weightKg: 1150, grip: 1.02, redline: 7600, cylinders: 6 },
];

// Material definitions matching src/strada/coachwork.js finishColor(m)
function materialSpec(m, paintHex) {
  const hexToLinear = (hex) => {
    const n = parseInt(hex.replace('#', ''), 16);
    const srgb = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
    return srgb.map((c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  };
  const paint = hexToLinear(paintHex);
  const specs = {
    0:  { name: 'car_paint',       color: [...paint, 1],          metal: 0.45, rough: 0.14, clearcoat: 1.0 },
    1:  { name: 'tinted_glass',    color: [0.03, 0.045, 0.06, 0.72], metal: 0.1, rough: 0.05, alpha: 'BLEND' },
    2:  { name: 'gloss_trim',      color: [0.035, 0.038, 0.045, 1], metal: 0.15, rough: 0.22 },
    3:  { name: 'matte_trim',      color: [0.025, 0.026, 0.03, 1],  metal: 0.05, rough: 0.72 },
    4:  { name: 'brushed_alloy',   color: [0.46, 0.48, 0.52, 1],    metal: 0.88, rough: 0.24 },
    5:  { name: 'chrome',          color: [0.76, 0.78, 0.80, 1],    metal: 0.96, rough: 0.10 },
    6:  { name: 'tire_rubber',     color: [0.055, 0.055, 0.06, 1],  metal: 0.0,  rough: 0.84 },
    7:  { name: 'taillight_lens',  color: [0.55, 0.02, 0.03, 1],    metal: 0.1,  rough: 0.12, emissive: [0.8, 0.04, 0.04] },
    8:  { name: 'brake_light',     color: [0.75, 0.02, 0.03, 1],    metal: 0.1,  rough: 0.10, emissive: [1.5, 0.08, 0.05] },
    9:  { name: 'tail_bar',        color: [0.85, 0.04, 0.05, 1],    metal: 0.1,  rough: 0.10, emissive: [2.0, 0.14, 0.08] },
    10: { name: 'headlight_drl',   color: [0.85, 0.92, 1.0, 1],     metal: 0.1,  rough: 0.08, emissive: [2.2, 2.35, 2.6] },
    11: { name: 'badge_light',     color: [0.91, 0.89, 0.81, 1],    metal: 0.4,  rough: 0.30 },
    12: { name: 'accent_blue',     color: [0.02, 0.20, 0.54, 1],    metal: 0.3,  rough: 0.40 },
    13: { name: 'accent_gold',     color: [0.92, 0.62, 0.06, 1],    metal: 0.7,  rough: 0.26 },
    14: { name: 'carbon_fiber',    color: [0.05, 0.055, 0.062, 1],  metal: 0.25, rough: 0.28 },
    15: { name: 'forged_rim',      color: [0.52, 0.54, 0.58, 1],    metal: 0.90, rough: 0.22 },
    16: { name: 'brake_caliper',   color: [0.82, 0.06, 0.02, 1],    metal: 0.55, rough: 0.26 },
    17: { name: 'brake_disc',      color: [0.35, 0.34, 0.33, 1],    metal: 0.85, rough: 0.38 },
    18: { name: 'interior_dark',   color: [0.09, 0.09, 0.088, 1],   metal: 0.05, rough: 0.78 },
    19: { name: 'exhaust_inner',   color: [0.02, 0.02, 0.022, 1],   metal: 0.4,  rough: 0.65 },
    20: { name: 'interior_tan',    color: [0.39, 0.35, 0.29, 1],    metal: 0.05, rough: 0.68 },
  };
  return specs[m] || { name: `mat_${m}`, color: [0.14, 0.14, 0.15, 1], metal: 0.1, rough: 0.6 };
}

function parseCarBinary(filePath) {
  const raw = fs.readFileSync(filePath);
  const buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
  const magic = new Uint32Array(buf, 0, 1)[0];
  if (magic !== 0x31525453) throw new Error(`Invalid .car magic in ${filePath}`);
  const [offset, radius, frontRadius, rear, front, tail] = new Float32Array(buf, 4, 6);
  let p = 28;
  const readGroup = () => {
    const [n, i] = new Uint32Array(buf, p, 2);
    p += 8;
    const v = new Int16Array(buf, p, n * 8);
    p += n * 16;
    const idx = new Uint32Array(buf, p, i);
    p += i * 4;
    const positions = new Float32Array(n * 3);
    const normals = new Float32Array(n * 3);
    const matIds = new Uint8Array(n);
    const occs = new Float32Array(n);
    for (let k = 0; k < n; k++) {
      positions[k * 3] = v[k * 8] / 12000;
      positions[k * 3 + 1] = v[k * 8 + 1] / 12000;
      positions[k * 3 + 2] = v[k * 8 + 2] / 12000;
      let nx = v[k * 8 + 3] / 32767;
      let ny = v[k * 8 + 4] / 32767;
      let nz = v[k * 8 + 5] / 32767;
      const len = Math.hypot(nx, ny, nz) || 1;
      normals[k * 3] = nx / len;
      normals[k * 3 + 1] = ny / len;
      normals[k * 3 + 2] = nz / len;
      matIds[k] = Math.max(0, Math.min(25, v[k * 8 + 6]));
      occs[k] = Math.max(0.18, Math.min(1.0, (v[k * 8 + 7] & 255) / 255));
    }
    return { n, positions, normals, matIds, occs, idx };
  };
  const body = readGroup();
  const wheel = readGroup();
  return { offset, radius, frontRadius, rear, front, tail, body, wheel };
}

function writeGLB(outPath, meshName, group, paintHex) {
  // Split triangles by dominant vertex matId so each surface gets its own PBR material!
  const buckets = new Map();
  for (let t = 0; t < group.idx.length; t += 3) {
    const a = group.idx[t], b = group.idx[t + 1], c = group.idx[t + 2];
    const m = group.matIds[a];
    if (!buckets.has(m)) buckets.set(m, []);
    buckets.get(m).push(a, b, c);
  }

  const binChunks = [];
  let byteOffset = 0;
  const bufferViews = [];
  const accessors = [];
  const materials = [];
  const primitives = [];

  const pushChunk = (typedArray, target) => {
    const raw = Buffer.from(typedArray.buffer, typedArray.byteOffset, typedArray.byteLength);
    const pad = (4 - (raw.length % 4)) % 4;
    const padded = pad ? Buffer.concat([raw, Buffer.alloc(pad)]) : raw;
    const viewIdx = bufferViews.length;
    bufferViews.push({
      buffer: 0,
      byteOffset,
      byteLength: raw.length,
      ...(target ? { target } : {}),
    });
    binChunks.push(padded);
    byteOffset += padded.length;
    return viewIdx;
  };

  for (const [matId, triIndices] of buckets.entries()) {
    const remap = new Map();
    const posList = [];
    const normList = [];
    const colList = [];
    const newIdx = new Uint32Array(triIndices.length);
    const minP = [Infinity, Infinity, Infinity];
    const maxP = [-Infinity, -Infinity, -Infinity];

    for (let k = 0; k < triIndices.length; k++) {
      const orig = triIndices[k];
      let ni = remap.get(orig);
      if (ni === undefined) {
        ni = remap.size;
        remap.set(orig, ni);
        const px = group.positions[orig * 3];
        const py = group.positions[orig * 3 + 1];
        const pz = group.positions[orig * 3 + 2];
        posList.push(px, py, pz);
        if (px < minP[0]) minP[0] = px;
        if (py < minP[1]) minP[1] = py;
        if (pz < minP[2]) minP[2] = pz;
        if (px > maxP[0]) maxP[0] = px;
        if (py > maxP[1]) maxP[1] = py;
        if (pz > maxP[2]) maxP[2] = pz;
        normList.push(group.normals[orig * 3], group.normals[orig * 3 + 1], group.normals[orig * 3 + 2]);
        // Bake subtle Strada vertex AO into COLOR_0!
        const ao = 0.45 + 0.55 * group.occs[orig];
        colList.push(ao, ao, ao, 1.0);
      }
      newIdx[k] = ni;
    }

    const vCount = remap.size;
    const posArr = new Float32Array(posList);
    const normArr = new Float32Array(normList);
    const colArr = new Float32Array(colList);

    const posView = pushChunk(posArr, 34962);
    const normView = pushChunk(normArr, 34962);
    const colView = pushChunk(colArr, 34962);
    const idxView = pushChunk(newIdx, 34963);

    const posAcc = accessors.length;
    accessors.push({ bufferView: posView, componentType: 5126, count: vCount, type: 'VEC3', min: minP, max: maxP });
    const normAcc = accessors.length;
    accessors.push({ bufferView: normView, componentType: 5126, count: vCount, type: 'VEC3' });
    const colAcc = accessors.length;
    accessors.push({ bufferView: colView, componentType: 5126, count: vCount, type: 'VEC4' });
    const idxAcc = accessors.length;
    accessors.push({ bufferView: idxView, componentType: 5125, count: newIdx.length, type: 'SCALAR' });

    const spec = materialSpec(matId, paintHex);
    const matIdx = materials.length;
    const gltfMat = {
      name: spec.name,
      pbrMetallicRoughness: {
        baseColorFactor: spec.color,
        metallicFactor: spec.metal,
        roughnessFactor: spec.rough,
      },
      doubleSided: true,
    };
    if (spec.alpha) gltfMat.alphaMode = spec.alpha;
    if (spec.emissive) {
      gltfMat.emissiveFactor = spec.emissive.map((v) => Math.min(1, v));
      gltfMat.extensions = { KHR_materials_emissive_strength: { emissiveStrength: Math.max(1, ...spec.emissive) } };
    }
    if (spec.clearcoat) {
      gltfMat.extensions = {
        ...(gltfMat.extensions || {}),
        KHR_materials_clearcoat: { clearcoatFactor: spec.clearcoat, clearcoatRoughnessFactor: 0.06 },
      };
    }
    materials.push(gltfMat);

    primitives.push({
      attributes: { POSITION: posAcc, NORMAL: normAcc, COLOR_0: colAcc },
      indices: idxAcc,
      material: matIdx,
    });
  }

  const binBuf = Buffer.concat(binChunks);
  const gltf = {
    asset: { version: '2.0', generator: 'vongpho-strada-to-glb' },
    extensionsUsed: ['KHR_materials_clearcoat', 'KHR_materials_emissive_strength'],
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: meshName, mesh: 0 }],
    meshes: [{ name: meshName, primitives }],
    materials,
    accessors,
    bufferViews,
    buffers: [{ byteLength: binBuf.length }],
  };

  let jsonBuf = Buffer.from(JSON.stringify(gltf), 'utf8');
  const jsonPad = (4 - (jsonBuf.length % 4)) % 4;
  if (jsonPad) jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(jsonPad, 0x20)]);

  const totalLen = 12 + 8 + jsonBuf.length + 8 + binBuf.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); // 'glTF'
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLen, 8);

  const jsonHdr = Buffer.alloc(8);
  jsonHdr.writeUInt32LE(jsonBuf.length, 0);
  jsonHdr.writeUInt32LE(0x4e4f534a, 4); // 'JSON'

  const binHdr = Buffer.alloc(8);
  binHdr.writeUInt32LE(binBuf.length, 0);
  binHdr.writeUInt32LE(0x004e4942, 4); // 'BIN\0'

  fs.writeFileSync(outPath, Buffer.concat([header, jsonHdr, jsonBuf, binHdr, binBuf]));
}

// 1. Export all 3 Strada high-poly cars + lightweight AI/traffic variants into Godot-ready .glb files
const exportedSpecs = [];
for (const meta of CAR_META) {
  const carFile = path.join(WEB_ROOT, 'public', 'models', `${meta.id}.car`);
  const parsed = parseCarBinary(carFile);
  const bodyPath = path.join(GODOT_ASSETS, 'cars', `car_${meta.id}_body.glb`);
  const wheelPath = path.join(GODOT_ASSETS, 'cars', `car_${meta.id}_wheel.glb`);
  writeGLB(bodyPath, `car_${meta.id}_body`, parsed.body, meta.defaultPaint);
  writeGLB(wheelPath, `car_${meta.id}_wheel`, parsed.wheel, meta.defaultPaint);

  // Also export lite body & wheel for 24+ smooth AI traffic & race rival cars!
  const liteFile = path.join(WEB_ROOT, 'public', 'models', `${meta.id}-lite.car`);
  if (fs.existsSync(liteFile)) {
    const liteParsed = parseCarBinary(liteFile);
    writeGLB(path.join(GODOT_ASSETS, 'cars', `car_${meta.id}_lite_body.glb`), `car_${meta.id}_lite_body`, liteParsed.body, meta.defaultPaint);
    writeGLB(path.join(GODOT_ASSETS, 'cars', `car_${meta.id}_lite_wheel.glb`), `car_${meta.id}_lite_wheel`, liteParsed.wheel, meta.defaultPaint);
  }

  exportedSpecs.push({
    ...meta,
    offset: +parsed.offset.toFixed(4),
    radius: +parsed.radius.toFixed(4),
    frontRadius: +parsed.frontRadius.toFixed(4),
    rearZ: +parsed.rear.toFixed(4),
    frontZ: +parsed.front.toFixed(4),
    tailZ: +parsed.tail.toFixed(4),
  });
  console.log(`Exported ${meta.name}: body=${(fs.statSync(bodyPath).size / 1024).toFixed(0)} KB, wheel=${(fs.statSync(wheelPath).size / 1024).toFixed(0)} KB, wheelOffset=${parsed.offset.toFixed(3)}, frontZ=${parsed.front.toFixed(3)}, rearZ=${parsed.rear.toFixed(3)}, r=${parsed.radius.toFixed(3)}`);
}
fs.writeFileSync(path.join(GODOT_ASSETS, 'data', 'car_specs.json'), JSON.stringify(exportedSpecs, null, 2));

// 2. Copy PBR textures, landmark facade photos, utility pole model, and Hanoi OSM datasets
const copyDir = (src, dst, filterExt = null) => {
  if (!fs.existsSync(src)) return 0;
  let count = 0;
  for (const name of fs.readdirSync(src)) {
    if (filterExt && !filterExt.some((ext) => name.toLowerCase().endsWith(ext))) continue;
    const s = path.join(src, name);
    if (!fs.statSync(s).isFile()) continue;
    fs.copyFileSync(s, path.join(dst, name));
    count++;
  }
  return count;
};

const pbrCount = copyDir(path.join(WEB_ROOT, 'public', 'pbr'), path.join(GODOT_ASSETS, 'pbr'), ['.jpg', '.png', '.webp']);
const facadeCount = copyDir(path.join(WEB_ROOT, 'public', 'facades'), path.join(GODOT_ASSETS, 'facades'), ['.jpg', '.png']);
const poleSrc = path.join(WEB_ROOT, 'public', 'models', 'hanoi', 'pole-and-cables.glb');
if (fs.existsSync(poleSrc)) {
  fs.copyFileSync(poleSrc, path.join(GODOT_ASSETS, 'models', 'pole-and-cables.glb'));
}
for (const jsonName of ['hanoi-map.json', 'hanoi-survey.json', 'hanoi-known.json', 'hanoi-frontages.json']) {
  const s = path.join(WEB_ROOT, 'src', jsonName);
  if (fs.existsSync(s)) fs.copyFileSync(s, path.join(GODOT_ASSETS, 'data', jsonName));
}
// Copy app icon for Godot window & Windows exe
const iconSrc = path.join(WEB_ROOT, 'public', 'icon-512.png');
if (fs.existsSync(iconSrc)) fs.copyFileSync(iconSrc, path.join(GODOT_ASSETS, 'icon.png'));

console.log(`Copied ${pbrCount} PBR maps, ${facadeCount} Hanoi facade photos, and OSM datasets to ${GODOT_ASSETS}`);
