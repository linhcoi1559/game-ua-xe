// Authentic Hanoi tropical lakeside & park trees generated at startup via
// @dgreenheck/ez-tree (recursive 3D branching trunks + alpha-cutout broadleaf
// canopies) and rendered with GPU-instanced Strada-lit PBR shaders + SSS
// backlit foliage + wind sway + shadow-casting depth pass.
import * as T from 'three';
import { Tree } from '@dgreenheck/ez-tree';
import { common } from '../strada/light.js';

function normalizeToUnitHeight(branchesGeo, leavesGeo) {
  branchesGeo.computeBoundingBox();
  leavesGeo.computeBoundingBox();
  const minY = Math.min(
    branchesGeo.boundingBox?.min.y ?? 0,
    leavesGeo.boundingBox?.min.y ?? 0,
  );
  const maxY = Math.max(
    branchesGeo.boundingBox?.max.y ?? 1,
    leavesGeo.boundingBox?.max.y ?? 1,
  );
  const h = Math.max(1.0, maxY - minY);
  const s = 1.0 / h;
  branchesGeo.translate(0, -minY, 0);
  branchesGeo.scale(s, s, s);
  leavesGeo.translate(0, -minY, 0);
  leavesGeo.scale(s, s, s);
  branchesGeo.computeBoundingSphere();
  leavesGeo.computeBoundingSphere();
}

function makeBarkMaterial(u, map) {
  return new T.ShaderMaterial({
    name: 'Hanoi EZ-Tree Bark',
    uniforms: { ...u, barkTex: { value: map } },
    vertexShader: /*glsl*/`
      varying vec3 P, N, vCol;
      varying vec2 vUV;
      void main() {
        vec4 worldPos = vec4(position, 1.0);
        vec3 wn = normal;
        vCol = vec3(1.0);
        #ifdef USE_INSTANCING
          worldPos = instanceMatrix * worldPos;
          wn = mat3(instanceMatrix) * wn;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vCol = instanceColor;
        #endif
        P = (modelMatrix * worldPos).xyz;
        N = normalize(mat3(modelMatrix) * wn);
        vUV = uv;
        gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.0);
      }
    `,
    fragmentShader: common + /*glsl*/`
      uniform sampler2D barkTex;
      varying vec3 P, N, vCol;
      varying vec2 vUV;
      void main() {
        vec3 n = safeNorm(N);
        vec3 tex = texture2D(barkTex, vUV).rgb;
        // Warm tropical weathered Hanoi bark (xà cừ / sấu) in linear space
        vec3 texLin = pow(max(tex, vec3(0.0)), vec3(2.2));
        vec3 base = texLin * vec3(0.58, 0.48, 0.36) * mix(vec3(0.84), vec3(1.14), vCol);
        float shade = surfaceLight(P + n * 0.08, n);
        float ndl = sat(dot(n, sun));
        vec3 fill = ambientLight(n, P) * 1.15;
        vec3 beam = keyLight * (0.14 + 0.86 * ndl) * shade;
        vec3 col = base * (fill + beam) + base * streetLight(P, n) * 0.50;
        vec3 srgb = pow(max(col, vec3(0.0)), vec3(0.454545));
        vec3 display = aerial(srgb, P);
        gl_FragColor = vec4(passId > 1.5 ? pow(max(display, 0.0), vec3(2.2)) : display, 1.0);
      }
    `,
  });
}

function makeLeafMaterial(u, map) {
  return new T.ShaderMaterial({
    name: 'Hanoi EZ-Tree Tropical Foliage',
    side: T.DoubleSide,
    uniforms: { ...u, leafTex: { value: map } },
    vertexShader: /*glsl*/`
      uniform float clock;
      varying vec3 P, N, vCol;
      varying vec2 vUV;
      varying float vCrown;
      void main() {
        vec3 local = position;
        // Gentle tropical lakeside breeze on outer canopy leaves
        float hFactor = smoothstep(0.28, 1.0, local.y);
        vec4 worldPos = vec4(local, 1.0);
        vec3 wn = normal;
        vCol = vec3(1.0);
        #ifdef USE_INSTANCING
          vec3 instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          float phase = instOrigin.x * 0.17 + instOrigin.z * 0.13 + local.x * 3.2 + local.z * 2.9;
          local.x += sin(clock * 1.65 + phase) * 0.022 * hFactor;
          local.z += cos(clock * 1.35 + phase * 1.1) * 0.018 * hFactor;
          worldPos = instanceMatrix * vec4(local, 1.0);
          wn = mat3(instanceMatrix) * wn;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vCol = instanceColor;
        #endif
        P = (modelMatrix * worldPos).xyz;
        N = normalize(mat3(modelMatrix) * wn);
        vUV = uv;
        vCrown = hFactor;
        gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.0);
      }
    `,
    fragmentShader: common + /*glsl*/`
      uniform sampler2D leafTex;
      varying vec3 P, N, vCol;
      varying vec2 vUV;
      varying float vCrown;
      void main() {
        vec4 tex = texture2D(leafTex, vUV);
        if (tex.a < 0.42) discard;

        vec3 n = safeNorm(gl_FrontFacing ? N : -N);
        // Bias foliage normal gently upward like a lush spherical crown for smooth shading
        vec3 crownN = safeNorm(mix(n, vec3(0.0, 1.0, 0.0), 0.34));
        vec3 V = safeNorm(cameraPosition - P);

        // Rich sunlit Hanoi tropical emerald-green foliage (linear space -> sRGB encoded)
        float leafLum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
        vec3 deepLeaf = vec3(0.055, 0.145, 0.042);
        vec3 sunLeaf = vec3(0.22, 0.42, 0.105);
        vec3 base = mix(deepLeaf, sunLeaf, smoothstep(0.14, 0.84, leafLum) * (0.58 + 0.42 * vCrown));
        base *= pow(max(vCol, vec3(0.15)), vec3(1.35));

        // Gentle crown self-shadowing (softly shaded interior, luminous sunlit canopy crown)
        float crownAO = mix(0.58, 1.12, vCrown);
        float shade = mix(0.42, 1.0, surfaceLight(P + crownN * 0.12, crownN));
        float ndl = sat(dot(crownN, sun) * 0.65 + 0.35);

        // Warm subsurface scattering (sunlight shining through tropical leaves)
        float backLight = pow(sat(dot(-V, sun)), 2.8) * (0.45 + 0.55 * vCrown) * shade * (1.0 - rainCloud * 0.8);
        vec3 sss = keyLight * vec3(0.32, 0.48, 0.10) * backLight * 0.65;

        vec3 fill = ambientLight(crownN, P) * crownAO * 1.25;
        vec3 beam = keyLight * (0.18 + 0.82 * ndl) * shade * crownAO;
        vec3 col = base * (fill + beam) + sss + base * streetLight(P, crownN) * 0.48;

        vec3 srgb = pow(max(col, vec3(0.0)), vec3(0.454545));
        vec3 display = aerial(srgb, P);
        gl_FragColor = vec4(passId > 1.5 ? pow(max(display, 0.0), vec3(2.2)) : display, 1.0);
      }
    `,
  });
}

function makeLeafDepthMaterial(map) {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    colorWrite: false,
    uniforms: { leafTex: { value: map } },
    vertexShader: /*glsl*/`
      varying vec2 vUV;
      void main() {
        vec4 worldPos = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          worldPos = instanceMatrix * worldPos;
        #endif
        vUV = uv;
        gl_Position = projectionMatrix * modelViewMatrix * worldPos;
      }
    `,
    fragmentShader: /*glsl*/`
      uniform sampler2D leafTex;
      varying vec2 vUV;
      void main() {
        if (texture2D(leafTex, vUV).a < 0.42) discard;
        gl_FragColor = vec4(0.0);
      }
    `,
  });
}

function buildArchetype(presetName, tweaks = {}) {
  const t = new Tree();
  t.loadPreset(presetName);
  const opt = t.options;
  if (tweaks.seed !== undefined) opt.seed = tweaks.seed;
  if (tweaks.leafCount !== undefined) opt.leaves.count = tweaks.leafCount;
  if (tweaks.leafSize !== undefined) opt.leaves.size = tweaks.leafSize;
  if (tweaks.gnarliness0 !== undefined) opt.branch.gnarliness[0] = tweaks.gnarliness0;
  if (tweaks.segments0 !== undefined) opt.branch.segments[0] = tweaks.segments0;
  if (tweaks.segments1 !== undefined) opt.branch.segments[1] = tweaks.segments1;
  if (tweaks.segments2 !== undefined) opt.branch.segments[2] = tweaks.segments2;
  t.generate();

  const branchesGeo = t.branchesMesh.geometry.clone();
  const leavesGeo = t.leavesMesh.geometry.clone();
  const barkMap = t.branchesMesh.material?.map ?? null;
  const leafMap = t.leavesMesh.material?.map ?? null;
  normalizeToUnitHeight(branchesGeo, leavesGeo);

  // Clean up temporary ez-tree geometries (keep shared loaded maps!)
  t.branchesMesh.geometry.dispose();
  t.leavesMesh.geometry.dispose();
  t.branchesMesh.material?.dispose();
  t.leavesMesh.material?.dispose();

  return { branchesGeo, leavesGeo, barkMap, leafMap };
}

export function buildHanoiEzTrees(scene, u, placements, { compact = false } = {}) {
  const root = new T.Group();
  root.name = 'Cây xanh nhiệt đới Hà Nội · ez-tree';

  // Generate 4 authentic Hanoi tropical broadleaf archetypes once on startup:
  // 0: Xà cừ cổ thụ (spreading grand boulevard & park shade tree)
  // 1: Sấu Hà Nội (full rounded street canopy)
  // 2: Lộc vừng ven hồ (graceful lakeside broadleaf tree)
  // 3: Tán cây bụi vườn hoa (lush low park shrub/canopy)
  const leafScale = compact ? 0.65 : 1.0;
  const archetypes = [
    buildArchetype('Oak Large', {
      seed: 21028,
      leafCount: Math.round(14 * leafScale),
      leafSize: compact ? 6.2 : 5.4,
      segments0: 7,
      segments1: 5,
      segments2: 4,
    }),
    buildArchetype('Oak Medium', {
      seed: 10585,
      leafCount: Math.round(13 * leafScale),
      leafSize: compact ? 5.6 : 4.9,
      segments0: 7,
      segments1: 5,
      segments2: 4,
    }),
    buildArchetype('Ash Medium', {
      seed: 1901,
      leafCount: Math.round(12 * leafScale),
      leafSize: compact ? 5.2 : 4.6,
      segments0: 6,
      segments1: 5,
      segments2: 4,
    }),
    buildArchetype('Bush 2', {
      seed: 1010,
      leafCount: Math.round(11 * leafScale),
      leafSize: compact ? 4.4 : 3.9,
      segments0: 6,
      segments1: 4,
      segments2: 3,
    }),
  ];

  // Bucket placements by archetype index
  const buckets = archetypes.map(() => []);
  for (const p of placements) {
    const idx = Math.max(0, Math.min(archetypes.length - 1, p.archetype ?? 0));
    buckets[idx].push(p);
  }

  const mat = new T.Matrix4();
  const quat = new T.Quaternion();
  const up = new T.Vector3(0, 1, 0);
  const pos = new T.Vector3();
  const scl = new T.Vector3();
  const col = new T.Color();

  // Authentic tropical Hanoi foliage color variations (rich emerald -> warm olive -> deep jade)
  const leafPalette = [0x82b374, 0x6ea662, 0x92be7c, 0x5c9455, 0x79ae68, 0xa2c47c];
  const shadowLeaves = [];

  for (let i = 0; i < archetypes.length; i++) {
    const list = buckets[i];
    if (!list.length) continue;
    const { branchesGeo, leavesGeo, barkMap, leafMap } = archetypes[i];

    const barkMat = makeBarkMaterial(u, barkMap);
    const leafMat = makeLeafMaterial(u, leafMap);
    const leafDepthMat = makeLeafDepthMaterial(leafMap);

    const trunks = new T.InstancedMesh(branchesGeo, barkMat, list.length);
    const leaves = new T.InstancedMesh(leavesGeo, leafMat, list.length);
    trunks.name = `EZ-Tree Trunks #${i}`;
    leaves.name = `EZ-Tree Leaves #${i}`;

    for (let j = 0; j < list.length; j++) {
      const t = list[j];
      const h = t.height ?? 10.0;
      const spread = h * (t.spread ?? 1.0);
      quat.setFromAxisAngle(up, t.angle ?? 0);
      mat.compose(pos.set(t.x, t.y ?? 0.04, t.z), quat, scl.set(spread, h, spread));
      trunks.setMatrixAt(j, mat);
      leaves.setMatrixAt(j, mat);

      const hex = t.tintHex ?? leafPalette[(j * 7 + i * 3) % leafPalette.length];
      col.setHex(hex, T.SRGBColorSpace);
      const v = t.tint ?? 1.0;
      col.multiplyScalar(v);
      leaves.setColorAt(j, col);

      col.setRGB(0.92 + (j % 5) * 0.04, 0.90 + (j % 4) * 0.04, 0.88 + (j % 3) * 0.04);
      trunks.setColorAt(j, col);
    }
    trunks.instanceMatrix.needsUpdate = true;
    leaves.instanceMatrix.needsUpdate = true;
    if (trunks.instanceColor) trunks.instanceColor.needsUpdate = true;
    if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;

    trunks.userData.sunCaster = true;
    trunks.layers.enable(3);
    // Keep leaves off solid layer 3 so shadow pass renders true alpha-tested dappled foliage shadows!
    leaves.userData.sunCaster = false;
    leaves.layers.enable(6);
    shadowLeaves.push({ mesh: leaves, depthMat: leafDepthMat });

    root.add(trunks, leaves);
  }

  scene.add(root);
  return {
    root,
    renderShadows(r, cam) {
      for (const { mesh, depthMat } of shadowLeaves) {
        const prev = mesh.material;
        mesh.material = depthMat;
        r.render(mesh, cam);
        mesh.material = prev;
      }
    },
  };
}
