import * as THREE from 'three';
import {
  WESTLAKE_START, WESTLAKE_LANDMARKS, westlakeLength,
  westlakeFrame, westlakeRoadHalfWidth,
} from './westlake-route.js';

function makeRibbonGeometry(samples, halfWidthFn, y = 0.01) {
  const positions = [];
  const uvs = [];
  const indices = [];
  let acc = 0;
  let prev = null;
  for (let i = 0; i <= samples; i++) {
    const d = WESTLAKE_START + (i / samples) * westlakeLength;
    const f = westlakeFrame(d, 0);
    const hw = halfWidthFn(d);
    if (prev) acc += f.position.distanceTo(prev);
    prev = f.position.clone();
    const lx = f.position.x - f.right.x * hw;
    const lz = f.position.z - f.right.z * hw;
    const rx = f.position.x + f.right.x * hw;
    const rz = f.position.z + f.right.z * hw;
    positions.push(lx, y, lz, rx, y, rz);
    uvs.push(0, acc * 0.1, 1, acc * 0.1);
    if (i < samples) {
      const base = i * 2;
      indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildTranQuocPagoda(group, treeFn) {
  const { x, z } = WESTLAKE_LANDMARKS.tranQuoc;
  const island = new THREE.Group();
  island.position.set(x, 0, z);

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x9e9585, roughness: 0.88 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0x9d2b22, roughness: 0.68 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x5c261d, roughness: 0.72 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xe6b84c, roughness: 0.35, metalness: 0.6 });

  // Peninsula base & red causeway connecting to Đường Thanh Niên
  const base = new THREE.Mesh(new THREE.CylinderGeometry(36, 40, 1.2, 24), stoneMat);
  base.position.y = 0.25;
  island.add(base);

  const bridge = new THREE.Mesh(new THREE.BoxGeometry(88, 0.8, 7.5), redMat);
  bridge.position.set(48, 0.45, 22);
  bridge.rotation.y = -0.26;
  island.add(bridge);

  // 11-tier octagonal Bảo Tháp
  let tierY = 0.85;
  for (let tier = 0; tier < 11; tier++) {
    const radius = 4.2 - tier * 0.26;
    const height = 2.05 - tier * 0.06;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.92, radius, height, 8), redMat);
    body.position.y = tierY + height * 0.5;
    island.add(body);

    const eave = new THREE.Mesh(new THREE.ConeGeometry(radius * 1.32, 0.55, 8), roofMat);
    eave.position.y = tierY + height + 0.22;
    island.add(eave);

    // Warm golden niche accents on alternating faces
    if (tier < 9) {
      const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, 0.42), goldMat);
      lantern.position.set(radius * 0.94, tierY + height * 0.48, 0);
      island.add(lantern);
    }
    tierY += height + 0.16;
  }
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.8, 8), goldMat);
  spire.position.y = tierY + 1.3;
  island.add(spire);

  // Main Sanctuary Hall
  const hall = new THREE.Mesh(new THREE.BoxGeometry(16, 4.6, 10), redMat);
  hall.position.set(-14, 2.8, -6);
  island.add(hall);
  const hallRoof = new THREE.Mesh(new THREE.ConeGeometry(12.2, 3.2, 4), roofMat);
  hallRoof.rotation.y = Math.PI * 0.25;
  hallRoof.position.set(-14, 6.6, -6);
  island.add(hallRoof);

  group.add(island);

  // Bodhi & lakeside trees around the peninsula
  for (const [dx, dz, sz] of [[-18, 12, 1.2], [14, -14, 1.1], [-22, -18, 1.05], [16, 14, 0.95]]) {
    treeFn(x + dx, z + dz, sz, 1);
  }
}

function buildQuanThanhTemple(group) {
  const { x, z } = WESTLAKE_LANDMARKS.quanThanh;
  const temple = new THREE.Group();
  temple.position.set(x, 0, z);
  temple.rotation.y = 0.2;

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xcab998, roughness: 0.85 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x4b352a, roughness: 0.78 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xdba948, roughness: 0.4, metalness: 0.5 });

  const gate = new THREE.Mesh(new THREE.BoxGeometry(18, 6.2, 3.6), wallMat);
  gate.position.y = 3.1;
  temple.add(gate);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(20, 1.4, 5.2), roofMat);
  roof.position.y = 6.7;
  temple.add(roof);

  const crest = new THREE.Mesh(new THREE.BoxGeometry(8, 1.2, 1.2), goldMat);
  crest.position.y = 7.9;
  temple.add(crest);

  group.add(temple);
}

export function buildWestLakeWorld(scene, treeFn) {
  const root = new THREE.Group();
  root.name = 'westlake-world';

  // Lake water planes: Hồ Tây (west) + Hồ Trúc Bạch (east)
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x0b2232,
    roughness: 0.14,
    metalness: 0.78,
  });
  const westLakeWater = new THREE.Mesh(new THREE.CircleGeometry(680, 48), waterMat);
  westLakeWater.rotation.x = -Math.PI / 2;
  westLakeWater.position.set(WESTLAKE_LANDMARKS.westLakeCenter.x, 0.01, WESTLAKE_LANDMARKS.westLakeCenter.z);
  root.add(westLakeWater);

  const trucBachWater = new THREE.Mesh(new THREE.CircleGeometry(195, 32), waterMat);
  trucBachWater.rotation.x = -Math.PI / 2;
  trucBachWater.position.set(WESTLAKE_LANDMARKS.trucBachCenter.x, 0.01, WESTLAKE_LANDMARKS.trucBachCenter.z);
  root.add(trucBachWater);

  // Outer lakeside ground & promenade apron
  const groundMat = new THREE.MeshStandardMaterial({ color: 0x222924, roughness: 0.94 });
  const ground = new THREE.Mesh(new THREE.RingGeometry(640, 1300, 48), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(WESTLAKE_LANDMARKS.center.x, 0.005, WESTLAKE_LANDMARKS.center.z);
  root.add(ground);

  // Road surface + stone embankment sidewalks
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.76, metalness: 0.08 });
  const roadMesh = new THREE.Mesh(makeRibbonGeometry(360, (d) => westlakeRoadHalfWidth(d), 0.06), roadMat);
  root.add(roadMesh);

  const curbMat = new THREE.MeshStandardMaterial({ color: 0x62666b, roughness: 0.88 });
  const curbMesh = new THREE.Mesh(makeRibbonGeometry(360, (d) => westlakeRoadHalfWidth(d) + 3.2, 0.03), curbMat);
  root.add(curbMesh);

  // Dashed center line & glowing lakeside lamps
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0xe7c46b });
  const lampPostMat = new THREE.MeshStandardMaterial({ color: 0x2c3238, roughness: 0.5, metalness: 0.7 });
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xffd28a });
  const stripeGeo = new THREE.PlaneGeometry(0.24, 3.8);
  const postGeo = new THREE.CylinderGeometry(0.09, 0.13, 6.4, 6);
  const bulbGeo = new THREE.SphereGeometry(0.28, 8, 8);

  const stripeStep = 14;
  for (let s = 0; s < westlakeLength; s += stripeStep) {
    const f = westlakeFrame(WESTLAKE_START + s, 0);
    const stripe = new THREE.Mesh(stripeGeo, stripeMat);
    stripe.rotation.x = -Math.PI / 2;
    stripe.rotation.z = -f.angle;
    stripe.position.set(f.position.x, 0.075, f.position.z);
    root.add(stripe);
  }

  // Streetlamps, lakeside trees & Hanoi buildings along the outer rim
  const buildingPalette = [0x3b414a, 0x4b433c, 0x2f3842, 0x564c44, 0x394440];
  const winGlowMat = new THREE.MeshBasicMaterial({ color: 0xffd48f });
  for (let i = 0; i < 84; i++) {
    const d = WESTLAKE_START + (i / 84) * westlakeLength;
    const hw = westlakeRoadHalfWidth(d);
    const side = i % 2 === 0 ? 1 : -1;
    const fLamp = westlakeFrame(d, side * (hw + 1.4));

    const post = new THREE.Mesh(postGeo, lampPostMat);
    post.position.set(fLamp.position.x, 3.2, fLamp.position.z);
    root.add(post);

    const bulb = new THREE.Mesh(bulbGeo, lampGlowMat);
    bulb.position.set(fLamp.position.x, 6.5, fLamp.position.z);
    root.add(bulb);

    // Trees on roadside (skip the middle of Thanh Niên causeway water views slightly sparser)
    if (i % 2 === 0) {
      const fTree = westlakeFrame(d, -side * (hw + 2.6));
      treeFn(fTree.position.x, fTree.position.z, 0.85 + (i % 3) * 0.18, i % 4);
    }

    // Buildings along Yên Phụ / Nhật Chiêu / Trích Sài / Nguyễn Đình Thi (lap > 0.24)
    const frac = i / 84;
    if (frac > 0.24 && frac < 0.92 && i % 2 === 1) {
      const fBld = westlakeFrame(d, -(hw + 15 + (i % 3) * 4));
      const bw = 12 + (i % 4) * 3;
      const bd = 10 + (i % 3) * 3;
      const bh = 11 + (i % 5) * 5.5;
      const bMat = new THREE.MeshStandardMaterial({
        color: buildingPalette[i % buildingPalette.length],
        roughness: 0.78,
      });
      const bldg = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), bMat);
      bldg.position.set(fBld.position.x, bh * 0.5 - 0.1, fBld.position.z);
      bldg.rotation.y = fBld.angle;
      root.add(bldg);

      // Warm lit window strip
      const win = new THREE.Mesh(new THREE.PlaneGeometry(bw * 0.72, bh * 0.45), winGlowMat);
      win.position.set(0, 0.5, bd * 0.5 + 0.05);
      bldg.add(win);
    }
  }

  buildTranQuocPagoda(root, treeFn);
  buildQuanThanhTemple(root);

  scene.add(root);
  return root;
}
