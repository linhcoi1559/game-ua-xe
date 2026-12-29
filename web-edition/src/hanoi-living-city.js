import * as T from 'three';
import { frame, length, onSpeedway, streetOffset } from './route.js';
import { sidewalkSpans } from './hanoi-scenery.js';
import { random } from './strada/route.js';

// Ruhrside-style living city layer for Hồ Gươm, Hà Nội:
// 1. Articulated pedestrians strolling along lakeside promenades & Old Quarter sidewalks
//    (including iconic Vietnamese nón lá & pastel áo dài / modern Hanoi street attire).
// 2. Smooth cruising Vietnamese scooters with helmeted riders gliding along the outer
//    lane around Hồ Hoàn Kiếm, yielding gracefully when the player overtakes.

export function makeHanoiLivingCity(scene, junctions) {
  const root = new T.Group();
  root.name = 'Nhịp sống Bờ Hồ · Người đi bộ & Xe máy Hà Nội';
  const rng = random(0x4a10e9);

  // Shared lightweight geometries & PBR materials (bound via renderer.bind -> full shadows + SSR)
  const matCache = new Map();
  const mat = (hex, rough = 0.78, metal = 0.05) => {
    const k = `${hex}_${rough}_${metal}`;
    if (!matCache.has(k)) {
      matCache.set(k, new T.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal }));
    }
    return matCache.get(k);
  };

  const box = new T.BoxGeometry(1, 1, 1);
  const cyl = new T.CylinderGeometry(0.5, 0.5, 1, 10);
  const sphere = new T.SphereGeometry(0.5, 10, 8);
  const cone = new T.ConeGeometry(0.5, 1, 14);
  const wheelGeo = new T.CylinderGeometry(0.24, 0.24, 0.11, 12).rotateZ(Math.PI / 2);

  const skinMat = mat(0xe3b896, 0.72, 0.0);
  const hairMat = mat(0x1f1d1b, 0.82, 0.04);
  const bambooMat = mat(0xd8bf80, 0.84, 0.0);
  const shoeMat = mat(0x28292b, 0.85, 0.04);
  const rubberMat = mat(0x1c1e20, 0.90, 0.04);
  const chromeMat = mat(0xc6cbce, 0.24, 0.82);
  const darkMetal = mat(0x2d3235, 0.48, 0.50);
  const headGlow = new T.MeshStandardMaterial({ color: 0xfff3d4, emissive: 0xffe4a8, emissiveIntensity: 0.75, roughness: 0.2 });
  const tailGlow = new T.MeshStandardMaterial({ color: 0xc42018, emissive: 0xe6291e, emissiveIntensity: 0.85, roughness: 0.25 });

  const shirtPalette = [0xf2efe6, 0x2c4b6e, 0xc94238, 0x3b6b52, 0xe8b954, 0x734b6d, 0x4b748a, 0xd97d68, 0x2f343a];
  const pantsPalette = [0x263142, 0x2c2d30, 0x4a4238, 0x3a4a5e, 0x5c5448];
  const scooterPalette = [0x9e251f, 0x203b66, 0xe4decb, 0x245440, 0x2d3136, 0xb87a2e, 0xdde2e6];
  const helmetPalette = [0x1f2326, 0xd4352c, 0xf2eee4, 0x24568a, 0x3a6b48, 0xd8a836];

  const meshPart = (parent, geo, m, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => {
    const obj = new T.Mesh(geo, m);
    obj.position.set(x, y, z);
    obj.scale.set(sx, sy, sz);
    if (rx || ry || rz) obj.rotation.set(rx, ry, rz);
    obj.userData.sunCaster = true;
    parent.add(obj);
    return obj;
  };

  // ── 1. Articulated Strolling Hanoi Pedestrians ─────────────────────────────
  function createPedestrian(withNonLa, isAoDai) {
    const g = new T.Group();
    const topMat = mat(shirtPalette[Math.floor(rng() * shirtPalette.length)], 0.82, 0.02);
    const botMat = mat(isAoDai ? 0xf3f0e6 : pantsPalette[Math.floor(rng() * pantsPalette.length)], 0.84, 0.02);

    // Torso & head
    const torso = meshPart(g, box, topMat, 0, 1.12, 0, 0.36, 0.54, 0.20);
    if (isAoDai) {
      // Flowing front/back áo dài panels
      meshPart(g, box, topMat, 0, 0.72, 0.07, 0.34, 0.36, 0.05);
      meshPart(g, box, topMat, 0, 0.72, -0.07, 0.34, 0.36, 0.05);
    }
    meshPart(g, sphere, skinMat, 0, 1.54, 0, 0.21, 0.23, 0.21);
    meshPart(g, sphere, hairMat, 0, 1.58, -0.02, 0.22, 0.20, 0.22);
    if (withNonLa) {
      meshPart(g, cone, bambooMat, 0, 1.72, 0, 0.46, 0.19, 0.46);
    }

    // Articulated leg & arm pivots
    const makeLimb = (m, px, py, w, h, d, foot = false) => {
      const piv = new T.Group();
      piv.position.set(px, py, 0);
      meshPart(piv, box, m, 0, -h * 0.5, 0, w, h, d);
      if (foot) meshPart(piv, box, shoeMat, 0, -h - 0.03, 0.04, w * 1.05, 0.07, 0.20);
      g.add(piv);
      return piv;
    };
    const leftLeg = makeLimb(botMat, -0.09, 0.82, 0.12, 0.75, 0.13, true);
    const rightLeg = makeLimb(botMat, 0.09, 0.82, 0.12, 0.75, 0.13, true);
    const leftArm = makeLimb(topMat, -0.24, 1.34, 0.10, 0.52, 0.10, false);
    const rightArm = makeLimb(topMat, 0.24, 1.34, 0.10, 0.52, 0.10, false);

    return { group: g, torso, leftLeg, rightLeg, leftArm, rightArm };
  }

  const walkers = [];
  const lakeSpans = sidewalkSpans(junctions, 1).filter(([a, b]) => b - a > 18);
  const shopSpans = sidewalkSpans(junctions, -1).filter(([a, b]) => b - a > 20);

  const spawnWalker = (span, side) => {
    const [a, b] = span;
    const minD = a + 3.5, maxD = b - 3.5;
    if (maxD <= minD + 6) return;
    const withNonLa = rng() < 0.28;
    const isAoDai = rng() < 0.18;
    const rig = createPedestrian(withNonLa, isAoDai);
    const dir = rng() < 0.5 ? 1 : -1;
    const offset = side * (9.75 + rng() * 0.85);
    const speed = 1.05 + rng() * 0.55;
    const d = minD + rng() * (maxD - minD);
    root.add(rig.group);
    walkers.push({ ...rig, minD, maxD, d, dir, offset, speed, phase: rng() * Math.PI * 2 });
  };

  // Populate 22 lakeside strollers + 14 Old Quarter sidewalk pedestrians (36 total, super lightweight)
  for (let i = 0; i < 22 && lakeSpans.length; i++) {
    spawnWalker(lakeSpans[i % lakeSpans.length], 1);
  }
  for (let i = 0; i < 14 && shopSpans.length; i++) {
    spawnWalker(shopSpans[i % shopSpans.length], -1);
  }

  // ── 2. Cruising Hanoi Motorbikes / Scooters with Helmeted Riders ───────────
  function createMovingScooter() {
    const g = new T.Group();
    const bodyPaint = mat(scooterPalette[Math.floor(rng() * scooterPalette.length)], 0.32, 0.22);
    const jacketMat = mat(shirtPalette[Math.floor(rng() * shirtPalette.length)], 0.80, 0.04);
    const helmMat = mat(helmetPalette[Math.floor(rng() * helmetPalette.length)], 0.28, 0.18);
    const pantsMat = mat(pantsPalette[Math.floor(rng() * pantsPalette.length)], 0.84, 0.02);

    const frontWheel = meshPart(g, wheelGeo, rubberMat, 0, 0.24, 0.58);
    const rearWheel = meshPart(g, wheelGeo, rubberMat, 0, 0.24, -0.56);
    meshPart(g, box, bodyPaint, 0, 0.44, -0.02, 0.36, 0.22, 0.98);
    meshPart(g, box, darkMetal, 0, 0.28, 0.04, 0.38, 0.07, 0.52);
    meshPart(g, box, bodyPaint, 0, 0.64, 0.44, 0.38, 0.56, 0.16, -0.24, 0, 0);
    meshPart(g, box, bodyPaint, 0, 0.56, -0.34, 0.40, 0.24, 0.64);
    meshPart(g, box, mat(0x211b18, 0.75, 0.04), 0, 0.72, -0.20, 0.32, 0.12, 0.68);
    meshPart(g, cyl, chromeMat, 0, 0.65, 0.50, 0.06, 0.66, 0.06, -0.22, 0, 0);
    meshPart(g, cyl, darkMetal, 0, 0.92, 0.42, 0.045, 0.62, 0.045, 0, 0, Math.PI / 2);
    meshPart(g, box, bodyPaint, 0, 0.90, 0.48, 0.28, 0.16, 0.18);
    meshPart(g, box, headGlow, 0, 0.90, 0.58, 0.18, 0.10, 0.04);
    meshPart(g, box, tailGlow, 0, 0.60, -0.68, 0.20, 0.10, 0.04);

    // Seated rider leaning slightly forward gripping handlebars + Hanoi helmet
    meshPart(g, box, pantsMat, 0, 0.74, -0.06, 0.32, 0.18, 0.38);
    meshPart(g, box, pantsMat, -0.15, 0.50, 0.14, 0.11, 0.42, 0.14, 0.20, 0, 0);
    meshPart(g, box, pantsMat, 0.15, 0.50, 0.14, 0.11, 0.42, 0.14, 0.20, 0, 0);
    meshPart(g, box, jacketMat, 0, 1.10, -0.14, 0.38, 0.52, 0.22, 0.16, 0, 0);
    meshPart(g, box, jacketMat, -0.23, 1.05, 0.16, 0.10, 0.10, 0.52, 0.22, -0.12, 0);
    meshPart(g, box, jacketMat, 0.23, 1.05, 0.16, 0.10, 0.10, 0.52, 0.22, 0.12, 0);
    meshPart(g, sphere, skinMat, 0, 1.46, -0.04, 0.21, 0.22, 0.21);
    meshPart(g, sphere, helmMat, 0, 1.50, -0.06, 0.26, 0.24, 0.28);

    return { group: g, frontWheel, rearWheel };
  }

  const scooters = [];
  const SCOOTER_COUNT = 12;
  for (let i = 0; i < SCOOTER_COUNT; i++) {
    const rig = createMovingScooter();
    // Spread evenly around the 1.34 km Hồ Gươm loop in the calm outer slow lane (+5.2..5.8m)
    const d = (i / SCOOTER_COUNT) * length + 35 + rng() * 35;
    const baseLane = 5.15 + (i % 2) * 0.65;
    const speed = 6.6 + rng() * 2.6; // 24–33 km/h authentic Hanoi cruise pace
    root.add(rig.group);
    scooters.push({ ...rig, d: d % length, baseLane, lane: baseLane, speed });
  }

  scene.add(root);

  let lastTime = null;
  function update(time, player, paused = false, hideTraffic = false) {
    const inSpeedway = player && onSpeedway(player.d);
    root.visible = !inSpeedway;
    if (inSpeedway) {
      lastTime = time;
      return;
    }
    const dt = lastTime == null ? 0.016 : Math.min(0.05, Math.max(0, time - lastTime));
    lastTime = time;

    // Update strolling pedestrians along lakeside & Old Quarter sidewalks
    for (const w of walkers) {
      if (!paused) {
        w.d += w.dir * w.speed * dt;
        if (w.d > w.maxD) { w.d = w.maxD; w.dir = -1; }
        else if (w.d < w.minD) { w.d = w.minD; w.dir = 1; }
        w.phase += w.speed * 4.4 * dt;
      }
      const { position: p, angle } = frame(w.d, streetOffset(w.d, w.offset));
      const stride = Math.sin(w.phase);
      w.group.position.set(p.x, 0.14 + Math.abs(stride) * 0.025, p.z);
      w.group.rotation.y = angle + (w.dir < 0 ? Math.PI : 0);
      w.leftLeg.rotation.x = stride * 0.44;
      w.rightLeg.rotation.x = -stride * 0.44;
      w.leftArm.rotation.x = -stride * 0.34;
      w.rightArm.rotation.x = stride * 0.34;
    }

    // Update cruising Hanoi motorbikes in outer slow lane (yielding gently when player passes)
    const playerD = player ? ((player.d % length) + length) % length : -999;
    const playerL = player?.l ?? 0;
    for (const sc of scooters) {
      sc.group.visible = !hideTraffic;
      if (hideTraffic) continue;
      if (!paused) {
        sc.d = (sc.d + sc.speed * dt) % length;
      }
      // Compute shortest signed distance along loop from player to scooter
      let ahead = sc.d - playerD;
      if (ahead > length * 0.5) ahead -= length;
      if (ahead < -length * 0.5) ahead += length;
      const closeToPlayer = Math.abs(ahead) < 16 && Math.abs(playerL - sc.lane) < 3.6;
      const targetLane = closeToPlayer ? 6.55 : sc.baseLane;
      sc.lane += (targetLane - sc.lane) * Math.min(1, dt * 4.5);

      const { position: p, angle } = frame(sc.d, sc.lane);
      sc.group.position.set(p.x, 0.02, p.z);
      sc.group.rotation.y = angle;
      if (!paused) {
        const spin = (sc.speed * dt) / 0.24;
        sc.frontWheel.rotation.x += spin;
        sc.rearWheel.rotation.x += spin;
      }
    }
  }

  return { root, update };
}
