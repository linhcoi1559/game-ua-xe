import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { frame, nearestSection, pointInside, streetOffset } from './route.js';
import { villageBatch, villageTile as tile } from './strada/village-facade.js';
import { sidewalkSpans } from './hanoi-scenery.js';

// Open-source Hanoi & Hồ Gươm architectural structures & street assets adapted from:
// 1. 0xk2/hoankiem-092026 (MIT) — UBND Thành phố Hà Nội & Nhà Thờ Lớn Hà Nội
// 2. code-vagabond/hoguom-crossing — Đài Nghiên, parked Hanoi motorbikes, Trà Đá stalls, Đòn gánh
// 3. vinish.dev/free-3d-models/hanoi-old-quarter (CC BY 4.0) — cyclo.glb, pole-and-cables.glb

function makeSignTexture(lines, bg, fg, border = '#e5d4a6') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = border;
  ctx.lineWidth = 5;
  ctx.strokeRect(5, 5, 502, 118);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (lines.length === 1) {
    ctx.font = '800 46px "Be Vietnam Pro", Arial, sans-serif';
    ctx.fillText(lines[0], 256, 66, 476);
  } else {
    ctx.font = '800 42px "Be Vietnam Pro", Arial, sans-serif';
    ctx.fillText(lines[0], 256, 45, 476);
    ctx.font = '600 24px "Be Vietnam Pro", Arial, sans-serif';
    ctx.globalAlpha = 0.92;
    ctx.fillText(lines[1], 256, 92, 476);
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeFlagTexture() {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 108;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c4221a';
  ctx.fillRect(0, 0, 160, 108);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const r = i % 2 ? 12 : 30;
    ctx[i ? 'lineTo' : 'moveTo'](80 + r * Math.cos(a), 54 + r * Math.sin(a));
  }
  ctx.closePath();
  ctx.fillStyle = '#f9d648';
  ctx.fill();
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function makeEmblemTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#b9221a';
  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f2cc54';
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const r = i % 2 ? 12 : 30;
    ctx[i ? 'lineTo' : 'moveTo'](64 + r * Math.cos(a), 64 + r * Math.sin(a));
  }
  ctx.closePath();
  ctx.fillStyle = '#f6d458';
  ctx.fill();
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

// ---------------------------------------------------------------------------
// 1. Iconic Hoàn Kiếm Landmarks from 0xk2/hoankiem-092026 & hoguom-crossing
// ---------------------------------------------------------------------------
export function makeHoanKiemRepoLandmarks(scene, village, g) {
  const root = new T.Group();
  root.name = 'Công trình Hoàn Kiếm (0xk2/hoankiem-092026 & hoguom-crossing)';

  // ── A. Trụ sở UBND Thành phố Hà Nội (79 Đinh Tiên Hoàng) ──────────────────
  // Authentic historic 3-story French-Indochina butter-yellow & ivory colonial palace
  // behind black wrought-iron perimeter fence & masonry gate piers facing Hồ Gươm
  // (replaces generic modern box), PLUS adjacent 69 Đinh Tiên Hoàng colonial mansion
  // so the east bank of Đinh Tiên Hoàng is rich, cohesive real Hanoi architecture.
  {
    const cx = 70.0, cz = -2.0;
    const width = 34.0, depth = 15.2, height = 11.4;
    const yellow = 0xe3b14d, deepYellow = 0xd39c3b, ivory = 0xf6f0de, shutter = 0x184730;
    const plinth = 0x867d6e, iron = 0x1e2220, slate = 0x454a50, tileRed = 0x993a23;
    const batch = villageBatch(root, village, 'UBND Thành phố Hà Nội · 79 Đinh Tiên Hoàng (Kiến trúc Pháp cổ)');
    const outline = [
      [cx - depth * 0.5, cz - width * 0.5],
      [cx + depth * 0.5, cz - width * 0.5],
      [cx + depth * 0.5, cz + width * 0.5],
      [cx - depth * 0.5, cz + width * 0.5],
    ];
    batch.shell(outline, height, yellow);

    const westEdge = { x: cx - depth * 0.5, z: cz, a: -1, b: 0, heading: -Math.PI / 2, w: width };
    const northEdge = { x: cx, z: cz - width * 0.5, a: 0, b: -1, heading: Math.PI, w: depth };
    const southEdge = { x: cx, z: cz + width * 0.5, a: 0, b: 1, heading: 0, w: depth };

    // West ceremonial colonial facade facing Hồ Gươm & Đinh Tiên Hoàng
    const addW = batch.face(westEdge);
    addW(plinth, 0, 0.45, 0.20, width + 0.6, 0.90, 0.48, tile.stone, 0.9);
    // Classical ivory horizontal entablature cornices & roof balustrade
    for (const [cy, ch, cd] of [[3.95, 0.28, 0.64], [7.65, 0.24, 0.58], [11.25, 0.42, 0.88]]) {
      addW(ivory, 0, cy, cd * 0.42, width + 0.9, ch, cd, tile.trim, 0.98);
    }
    addW(ivory, 0, 11.78, 0.34, width + 0.4, 0.55, 0.24, tile.trim, 0.95);

    // 9 symmetrical French colonial arched bays with deep emerald wooden louvered shutters
    const bays = 9, pitch = (width - 2.2) / bays;
    for (let i = 0; i < bays; i++) {
      const bx = (i + 0.5 - bays * 0.5) * pitch;
      // Ground arched colonnade veranda & classical Ionic pilasters (ivory trim backing, Fenestra glass in front!)
      addW(ivory, bx, 2.15, 0.08, pitch * 0.74, 3.12, 0.18, tile.trim, 0.95, g.arch);
      addW(0x283635, bx, 2.15, 0.20, pitch * 0.62, 2.90, 0.10, tile.glass, 0.62, g.arch);
      addW(ivory, bx - pitch * 0.48, 5.75, 0.30, 0.32, 10.6, 0.44, tile.trim, 0.96);
      // 2nd & 3rd floor French arched windows + emerald louvered wooden shutters + iron railings
      for (const fy of [5.80, 9.40]) {
        addW(ivory, bx, fy, 0.08, pitch * 0.55, 2.54, 0.16, tile.trim, 0.96, g.arch);
        addW(0x30454a, bx, fy, 0.19, pitch * 0.45, 2.34, 0.09, tile.glass, 0.68, g.arch);
        for (const sx of [-1, 1]) {
          addW(shutter, bx + sx * pitch * 0.33, fy, 0.24, pitch * 0.18, 2.15, 0.10, tile.timber, 0.9);
        }
        // Classical stone sill + decorative black wrought-iron balcony railing
        addW(ivory, bx, fy - 1.28, 0.38, pitch * 0.72, 0.14, 0.62, tile.stone, 0.94);
        addW(iron, bx, fy - 0.78, 0.66, pitch * 0.68, 0.05, 0.05, tile.metal, 0.85);
        for (let r = -2; r <= 2; r++) {
          addW(iron, bx + r * pitch * 0.14, fy - 1.02, 0.66, 0.032, 0.48, 0.04, tile.metal, 0.82);
        }
      }
    }

    // Monumental central classical portico + triangular French pediment (sảnh chính UBND)
    addW(deepYellow, 0, 5.7, 0.65, 11.4, 11.2, 1.35, tile.lime, 0.94);
    addW(ivory, 0, 4.10, 2.25, 11.8, 0.42, 3.6, tile.trim, 0.98);
    for (const px of [-4.8, -1.7, 1.7, 4.8]) {
      addW(ivory, px, 2.10, 3.65, 0.52, 3.9, 0.52, tile.trim, 0.96, batch.column);
      addW(plinth, px, 0.34, 3.65, 0.76, 0.48, 0.76, tile.stone, 0.9);
      addW(ivory, px, 7.60, 1.45, 0.46, 6.8, 0.46, tile.trim, 0.96, batch.column);
    }
    const pedShape = new T.Shape();
    pedShape.moveTo(-6.2, 0);
    pedShape.lineTo(6.2, 0);
    pedShape.lineTo(0, 2.65);
    pedShape.closePath();
    const pedGeo = new T.ExtrudeGeometry(pedShape, { depth: 1.5, bevelEnabled: false }).translate(0, 0, -0.75);
    addW(ivory, 0, 11.45, 0.85, 1, 1, 1, tile.trim, 0.98, pedGeo);
    pedGeo.dispose();

    // North & south colonial return facades with emerald shutters
    for (const sideEdge of [northEdge, southEdge]) {
      const addS = batch.face(sideEdge);
      addS(plinth, 0, 0.45, 0.16, depth + 0.4, 0.90, 0.36, tile.stone, 0.9);
      for (const cy of [3.95, 7.65, 11.25]) addS(ivory, 0, cy, 0.28, depth + 0.7, 0.28, 0.58, tile.trim, 0.96);
      for (let i = -2; i <= 2; i++) {
        const sx = i * 2.75;
        for (const fy of [2.15, 5.80, 9.40]) {
          addS(0x3a4f52, sx, fy, 0.10, 1.25, 2.25, 0.12, tile.glass, 0.62, g.arch);
          for (const sd of [-1, 1]) addS(shutter, sx + sd * 0.82, fy, 0.22, 0.42, 2.08, 0.09, tile.timber, 0.9);
        }
      }
    }

    // Iconic Hanoi perimeter fence along Đinh Tiên Hoàng (trụ gạch vàng mũ trắng + hàng rào sắt đen)
    const fenceZ = 8.4; // distance west from palace front => x ≈ 54.0 (clear of Đinh Tiên Hoàng road at x ≈ 40!)
    addW(plinth, 0, 0.34, fenceZ, width + 1.0, 0.68, 0.38, tile.stone, 0.9);
    for (let p = -5; p <= 5; p++) {
      if (Math.abs(p) <= 1) continue; // open wide central ceremonial gate
      const fx = p * 3.2;
      addW(yellow, fx, 1.35, fenceZ, 0.52, 2.15, 0.52, tile.lime, 0.94);
      addW(ivory, fx, 2.50, fenceZ, 0.66, 0.18, 0.66, tile.trim, 0.98);
      if (p < 5 && p !== -2) {
        // Black iron fence span between piers
        addW(iron, fx + 1.6, 2.10, fenceZ, 2.7, 0.06, 0.06, tile.metal, 0.85);
        addW(iron, fx + 1.6, 0.88, fenceZ, 2.7, 0.06, 0.06, tile.metal, 0.85);
        for (let b = 0; b < 9; b++) {
          addW(iron, fx + 0.38 + b * 0.30, 1.50, fenceZ, 0.036, 1.35, 0.036, tile.metal, 0.82);
        }
      }
    }
    // Monumental twin main entrance gate piers framing the open courtyard
    for (const gx of [-4.4, 4.4]) {
      addW(yellow, gx, 1.85, fenceZ, 0.92, 3.15, 0.92, tile.lime, 0.95);
      addW(ivory, gx, 3.55, fenceZ, 1.15, 0.26, 1.15, tile.trim, 0.98);
      addW(0xf8e3a2, gx, 3.92, fenceZ, 0.42, 0.42, 0.42, tile.trim, 1.0, batch.dome);
    }
    // Twin Vietnamese national flagpoles inside courtyard
    for (const fz of [-7.8, 7.8]) {
      addW(0xc6ccd0, fz, 4.8, 5.4, 0.10, 9.6, 0.10, tile.metal, 0.92, batch.column);
      addW(plinth, fz, 0.28, 5.4, 0.54, 0.56, 0.54, tile.stone, 0.88);
    }

    // ── Adjacent Historic 69 Đinh Tiên Hoàng Colonial Mansion (EVN / Sở VH-TT) ──
    // Eliminates the barren grey gap north of UBND (z = -46..-24, x = 62..78)!
    const mCx = 70.0, mCz = -34.5, mW = 22.0, mD = 13.6, mH = 9.2;
    const mOutline = [
      [mCx - mD * 0.5, mCz - mW * 0.5],
      [mCx + mD * 0.5, mCz - mW * 0.5],
      [mCx + mD * 0.5, mCz + mW * 0.5],
      [mCx - mD * 0.5, mCz + mW * 0.5],
    ];
    batch.shell(mOutline, mH, 0xdfb050);
    const mWest = { x: mCx - mD * 0.5, z: mCz, a: -1, b: 0, heading: -Math.PI / 2, w: mW };
    const addM = batch.face(mWest);
    addM(plinth, 0, 0.42, 0.18, mW + 0.5, 0.84, 0.42, tile.stone, 0.9);
    for (const cy of [3.55, 6.45, 9.05]) addM(ivory, 0, cy, 0.30, mW + 0.7, 0.24, 0.62, tile.trim, 0.96);
    for (let i = 0; i < 6; i++) {
      const mx = (i - 2.5) * 3.35;
      for (const fy of [1.95, 5.05, 7.80]) {
        addM(ivory, mx, fy, 0.08, 1.58, fy < 3 ? 2.62 : 2.12, 0.15, tile.trim, 0.95, fy < 6 ? g.arch : undefined);
        addM(0x30454a, mx, fy, 0.18, 1.36, fy < 3 ? 2.40 : 1.92, 0.09, tile.glass, 0.66, fy < 6 ? g.arch : undefined);
        for (const sd of [-1, 1]) addM(shutter, mx + sd * 0.96, fy, 0.24, 0.44, fy < 3 ? 2.25 : 1.85, 0.09, tile.timber, 0.9);
      }
      addM(ivory, mx - 1.65, 4.6, 0.26, 0.26, 8.6, 0.36, tile.trim, 0.94);
    }
    batch.finish();

    // Authentic steep Parisian slate mansard roof for UBND + red clay hipped roof for 69 Đinh Tiên Hoàng!
    g.roof(root, cx, height - 0.05, cz, depth + 0.8, width + 0.8, 3.6, slate, 0);
    g.roof(root, mCx, mH - 0.05, mCz, mD + 0.9, mW + 0.9, 2.8, tileRed, 0);

    // National emblem (Quốc huy) in triangular pediment + crimson-gold banner on portico!
    const emblemMat = new T.MeshStandardMaterial({ map: makeEmblemTexture(), roughness: 0.52 });
    const emblem = new T.Mesh(new T.CylinderGeometry(0.88, 0.88, 0.14, 24).rotateZ(Math.PI / 2), emblemMat);
    emblem.position.set(cx - depth * 0.5 - 1.62, 12.65, cz);
    root.add(emblem);

    const ubndSignMat = new T.MeshStandardMaterial({
      map: makeSignTexture(['ỦY BAN NHÂN DÂN THÀNH PHỐ HÀ NỘI', '79 ĐINH TIÊN HOÀNG · HOÀN KIẾM'], '#961e19', '#fae294', '#e5be62'),
      roughness: 0.58,
    });
    const ubndSign = new T.Mesh(new T.BoxGeometry(0.12, 0.84, 10.6), ubndSignMat);
    ubndSign.position.set(cx - depth * 0.5 - 4.08, 4.18, cz);
    root.add(ubndSign);

    const flagMat = new T.MeshStandardMaterial({ map: makeFlagTexture(), side: T.DoubleSide, roughness: 0.85 });
    for (const fz of [-7.8, 7.8]) {
      const flg = new T.Mesh(new T.PlaneGeometry(1.9, 1.28), flagMat);
      flg.position.set(cx - depth * 0.5 - 5.4, 8.85, cz + fz + 0.95);
      flg.rotation.y = Math.PI / 2 - 0.18;
      root.add(flg);
    }

    // Lush emerald park lawn + stone curbs covering the entire civic forecourt strip (z = -50..18)
    const lawnMat = new T.MeshStandardMaterial({ color: 0x476b3b, roughness: 0.92 });
    const curbMat = new T.MeshStandardMaterial({ color: 0xb5ac98, roughness: 0.84 });
    const hedgeMat = new T.MeshStandardMaterial({ color: 0x2a5027, roughness: 0.88 });
    const lawn = new T.Mesh(new T.BoxGeometry(28.0, 0.16, 66.0), lawnMat);
    lawn.position.set(66.5, 0.02, -16.5);
    lawn.receiveShadow = true;
    root.add(lawn);
    const curb = new T.Mesh(new T.BoxGeometry(28.6, 0.22, 66.6), curbMat);
    curb.position.set(66.5, -0.02, -16.5);
    curb.receiveShadow = true;
    root.add(curb);
    for (const [hx, hz, hw, hd] of [
      [53.8, -34.5, 1.0, 22.0],
      [66.5, -21.2, 24.0, 1.0],
      [66.5, -48.5, 24.0, 1.0],
    ]) {
      const hedge = new T.Mesh(new T.BoxGeometry(hw, 0.72, hd), hedgeMat);
      hedge.position.set(hx, 0.44, hz);
      hedge.userData.sunCaster = true;
      root.add(hedge);
    }
  }

  // ── B. Nhà Thờ Lớn Hà Nội (St. Joseph's Cathedral · 40 Phố Nhà Chung) ────
  // Neo-Gothic twin-tower skyline landmark rising west of Lê Thái Tổ (exact
  // Phố Nhà Thờ bearing at x = -194, z = 6), adapted from 0xk2/hoankiem-092026.
  {
    const cx = -194.0, cz = 6.0;
    const stone = 0x76746c, darkStone = 0x56554e, trim = 0x999588, slate = 0x3b4046, glass = 0x26323c;
    const batch = villageBatch(root, village, 'Nhà Thờ Lớn Hà Nội · St. Joseph Cathedral');

    // Main vaulted Gothic nave (34m east-west × 16.5m north-south × 18.5m eaves)
    const naveOutline = [
      [cx - 22, cz - 8.2],
      [cx + 12, cz - 8.2],
      [cx + 12, cz + 8.2],
      [cx - 22, cz + 8.2],
    ];
    batch.shell(naveOutline, 18.2, stone);

    // East cathedral facade facing Hồ Gươm / Phố Nhà Thờ (heading = +PI/2)
    const eastEdge = { x: cx + 12.0, z: cz, a: 1, b: 0, heading: Math.PI / 2, w: 20.5 };
    const addE = batch.face(eastEdge);

    // Twin iconic 31.5m neo-Gothic bell towers flanking the east entrance
    for (const side of [-1, 1]) {
      const tx = side * 8.4;
      // Tower shaft + corner Gothic buttresses
      addE(stone, tx, 15.6, 0.2, 5.8, 31.2, 5.8, tile.stone, 0.88);
      for (const bx of [-2.8, 2.8]) {
        for (const bz of [-2.6, 2.9]) {
          addE(darkStone, tx + bx, 13.5, 0.2 + bz, 0.85, 27.0, 0.85, tile.stone, 0.80);
        }
      }
      // Molded Gothic tower cornices & crenellated crown parapet
      for (const cy of [8.5, 16.8, 23.2, 30.8]) {
        addE(trim, tx, cy, 0.2, 6.45, 0.45, 6.45, tile.trim, 0.94);
      }
      // Corner spire pinnacles + summit stone cross on each bell tower
      for (const px of [-2.4, 2.4]) {
        for (const pz of [-2.4, 2.4]) {
          addE(trim, tx + px, 32.1, 0.2 + pz, 0.65, 2.1, 0.65, tile.stone, 0.9);
        }
      }
      addE(trim, tx, 33.4, 0.2, 0.34, 4.4, 0.34, tile.stone, 0.96);
      addE(trim, tx, 34.4, 0.2, 1.95, 0.34, 0.34, tile.stone, 0.96);

      // Tall dark Gothic belfry lancet arches (upper & mid tower)
      for (const ly of [12.8, 20.0, 26.8]) {
        addE(0x1f2224, tx, ly, 3.12, 2.2, ly > 24 ? 4.8 : 3.6, 0.22, tile.glass, 0.42, g.arch);
        addE(trim, tx, ly, 3.18, 0.16, ly > 24 ? 4.4 : 3.2, 0.16, tile.trim, 0.9);
      }
      // Ground flanking Gothic side portals
      addE(0x2a241f, tx, 3.2, 3.12, 2.5, 5.6, 0.22, tile.timber, 0.55, g.arch);
    }

    // Central Gothic facade portal, giant stained-glass Rose Window & triangular gable
    addE(0x231d19, 0, 4.1, 0.65, 4.8, 7.6, 0.42, tile.timber, 0.52, g.arch);
    addE(trim, 0, 4.1, 0.82, 5.5, 8.2, 0.28, tile.trim, 0.92, g.arch);
    // Giant Neo-Gothic Rose Window (cửa sổ hoa hồng)
    const roseOuter = new T.TorusGeometry(2.75, 0.26, 8, 28);
    const roseInner = new T.TorusGeometry(1.45, 0.14, 6, 20);
    addE(trim, 0, 14.2, 0.72, 1, 1, 1, tile.trim, 0.94, roseOuter);
    addE(trim, 0, 14.2, 0.76, 1, 1, 1, tile.trim, 0.92, roseInner);
    addE(glass, 0, 14.2, 0.56, 5.1, 5.1, 0.18, tile.glass, 0.62, batch.column);
    roseOuter.dispose();
    roseInner.dispose();

    // Central pitched Gothic front gable & central roof cross
    const gableShape = new T.Shape();
    gableShape.moveTo(-5.8, 0);
    gableShape.lineTo(5.8, 0);
    gableShape.lineTo(0, 6.4);
    gableShape.closePath();
    const gableGeo = new T.ExtrudeGeometry(gableShape, { depth: 1.4, bevelEnabled: false }).translate(0, 0, -0.7);
    addE(stone, 0, 18.2, 0.2, 1, 1, 1, tile.stone, 0.9, gableGeo);
    gableGeo.dispose();
    addE(trim, 0, 26.2, 0.2, 0.32, 3.6, 0.32, tile.stone, 0.96);
    addE(trim, 0, 27.0, 0.2, 1.7, 0.30, 0.30, tile.stone, 0.96);

    batch.finish();
    // Steep weathered slate-grey Gothic nave roof
    g.roof(root, cx - 5.2, 18.1, cz, 16.8, 33.0, 6.2, slate, Math.PI / 2);
  }

  // ── C. Đài Nghiên (Historic Stone Ink-Slab Gate · Hồ Gươm East Bank) ──────
  // Adapted directly from code-vagabond/hoguom-crossing (environment.js L1076-1097).
  // Stands authentically between Tháp Bút [19.29, -113.67] and Cầu Thê Húc [0.19, -120.32].
  {
    const gx = 5.4, gz = -119.8;
    const heading = Math.atan2(-22.15, -2.19); // aligned directly along bridge approach
    const stone = 0x8e897b, moss = 0x6f7361, trim = 0xb1a994;
    const batch = villageBatch(root, village, 'Đài Nghiên · Cổng nghiên mực đá (hoguom-crossing)');
    const addG = batch.face({ x: gx, z: gz, a: Math.sin(heading), b: Math.cos(heading), heading });

    // Stepped mossy stone plinth & twin masonry gate piers framing the bridge walk
    addG(stone, 0, 0.16, 0, 5.2, 0.32, 1.85, tile.stone, 0.9);
    for (const sx of [-1.85, 1.85]) {
      addG(stone, sx, 1.65, 0, 1.15, 2.95, 1.32, tile.stone, 0.9);
      addG(moss, sx, 0.65, 0, 1.24, 0.85, 1.40, tile.stone, 0.82);
      addG(trim, sx, 3.16, 0, 1.32, 0.20, 1.48, tile.trim, 0.95);
    }
    // Arched carved stone lintel & crowning cornice
    addG(stone, 0, 3.22, 0, 4.95, 0.82, 1.38, tile.stone, 0.92);
    addG(trim, 0, 3.74, 0, 5.42, 0.22, 1.64, tile.trim, 0.96);
    addG(moss, 0, 3.92, 0, 3.6, 0.24, 1.22, tile.stone, 0.86);

    // Three sculpted stone toads (ba con thiềm thừ) holding aloft the carved peach-shaped Ink-Slab (Nghiên mực đá)!
    const toadGeo = new T.SphereGeometry(0.24, 10, 8);
    for (const [tx, tz] of [[-0.52, 0.26], [0.52, 0.26], [0, -0.44]]) {
      addG(moss, tx, 4.22, tz, 1.05, 0.88, 1.05, tile.stone, 0.85, toadGeo);
    }
    toadGeo.dispose();

    const slabGeo = new T.CylinderGeometry(0.86, 0.64, 0.44, 16);
    addG(0x64625a, 0, 4.62, 0, 1.15, 1.0, 0.82, tile.stone, 0.82, slabGeo);
    slabGeo.dispose();
    const hollowGeo = new T.CylinderGeometry(0.62, 0.44, 0.10, 14);
    addG(0x3a3b36, 0, 4.86, 0, 1.05, 1.0, 0.72, tile.stone, 0.55, hollowGeo);
    hollowGeo.dispose();
    batch.finish();

    const signMat = new T.MeshStandardMaterial({
      map: makeSignTexture(['ĐÀI NGHIÊN'], '#6c3828', '#f5d996', '#d8b464'),
      roughness: 0.7,
    });
    const plaque = new T.Mesh(new T.BoxGeometry(1.55, 0.34, 0.08), signMat);
    plaque.position.set(gx - Math.sin(heading) * 0.73, 3.22, gz - Math.cos(heading) * 0.73);
    plaque.rotation.y = heading;
    root.add(plaque);
  }

  scene.add(root);
  return root;
}

// ---------------------------------------------------------------------------
// 2. Authentic Hanoi Old Quarter Street Life from code-vagabond/hoguom-crossing
//    (Parked Vietnamese motorbikes, Trà Đá sidewalk stools, Đòn Gánh baskets,
//     plus Cụ Rùa surfacing in Hồ Gươm!)
// ---------------------------------------------------------------------------
export function addHanoiStreetLife(scene, junctions, occupiedOutlines = []) {
  const root = new T.Group();
  root.name = 'Đời sống phố cổ Hà Nội (hoguom-crossing)';

  // Shared PBR materials (compact draw-call footprint, all receive Strada shadows/fog via renderer.bind)
  const matCache = new Map();
  const mat = (hex, rough = 0.72, metal = 0.08) => {
    const k = `${hex}_${rough}_${metal}`;
    if (!matCache.has(k)) {
      matCache.set(k, new T.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal }));
    }
    return matCache.get(k);
  };

  const rubberMat = mat(0x1f2122, 0.88, 0.04);
  const chromeMat = mat(0xc4c9cc, 0.24, 0.82);
  const darkMetal = mat(0x2f3437, 0.45, 0.55);
  const seatMat = mat(0x241d19, 0.76, 0.04);
  const headLightMat = mat(0xf6eed4, 0.20, 0.15);
  const tailLightMat = mat(0xb82018, 0.30, 0.10);
  const bikeColors = [0x9e251f, 0x203b66, 0xdfd9c6, 0x2a5743, 0x2c3035, 0xb87a2e, 0xd8dce0];

  // Shared primitive geometries for motorbikes, Trà Đá & Đòn gánh
  const wheelGeo = new T.CylinderGeometry(0.24, 0.24, 0.11, 14).rotateZ(Math.PI / 2);
  const rimGeo = new T.CylinderGeometry(0.13, 0.13, 0.125, 10).rotateZ(Math.PI / 2);
  const boxGeo = new T.BoxGeometry(1, 1, 1);
  const cylGeo = new T.CylinderGeometry(0.5, 0.5, 1, 10);
  const coneGeo = new T.ConeGeometry(0.5, 1, 14);
  const sphereGeo = new T.SphereGeometry(0.5, 10, 8);

  const part = (parent, geo, m, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => {
    const mesh = new T.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    if (rx || ry || rz) mesh.rotation.set(rx, ry, rz);
    mesh.userData.sunCaster = true;
    parent.add(mesh);
    return mesh;
  };

  const isSidewalkClear = (d, side, offset) => {
    const spans = sidewalkSpans(junctions, side);
    if (!spans.some(([a, b]) => d > a + 3.5 && d < b - 3.5)) return false;
    const { position: p } = frame(d, streetOffset(d, offset * side));
    if (occupiedOutlines.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < o.r + 0.9 && pointInside(p.x, p.z, o.outline))) {
      return false;
    }
    return true;
  };

  // Adapted directly from hoguom-crossing/environment.js Trà Đá sidewalk stools + nón lá
  const stoolRed = mat(0xb82b24, 0.58, 0.04);
  const stoolBlue = mat(0x2163a6, 0.58, 0.04);
  const foamWhite = mat(0xeceae2, 0.88, 0.0);
  const teaAmber = mat(0xb87c2b, 0.25, 0.05);
  const glassMat = mat(0xdce8e6, 0.15, 0.1);
  const bambooMat = mat(0xcfb57a, 0.86, 0.0);

  function addPlasticStool(parent, x, z, tall, m) {
    const h = tall ? 0.44 : 0.26;
    const w = tall ? 0.32 : 0.25;
    part(parent, boxGeo, m, x, h, z, w, 0.045, w);
    for (const lx of [-w * 0.38, w * 0.38]) {
      for (const lz of [-w * 0.38, w * 0.38]) {
        part(parent, boxGeo, m, x + lx, h * 0.5, z + lz, 0.036, h, 0.036);
      }
    }
  }

  const traDaSpots = [
    { d: 18, side: -1 },
    { d: 68, side: -1 },
    { d: 164, side: -1 },
    { d: 318, side: -1 },
    { d: 620, side: -1 },
    { d: 724, side: -1 },
    { d: 1188, side: -1 },
    { d: 1272, side: -1 },
    { d: 1344, side: -1 },
  ];
  for (const [idx, spot] of traDaSpots.entries()) {
    if (!isSidewalkClear(spot.d, spot.side, 10.6)) continue;
    const { position: p, angle } = frame(spot.d, streetOffset(spot.d, spot.side * 10.65));
    const g = new T.Group();
    g.position.set(p.x, 0.14, p.z);
    g.rotation.y = angle;
    // Tall blue plastic table-stool with 2 iced tea glasses + red Rạng Đông thermos
    addPlasticStool(g, 0, 0, true, stoolBlue);
    for (const [gx, gz] of [[-0.07, -0.05], [0.08, 0.06]]) {
      part(g, cylGeo, glassMat, gx, 0.51, gz, 0.068, 0.11, 0.068);
      part(g, cylGeo, teaAmber, gx, 0.50, gz, 0.056, 0.075, 0.056);
    }
    part(g, cylGeo, stoolRed, 0.28, 0.18, -0.24, 0.13, 0.34, 0.13);
    part(g, cylGeo, chromeMat, 0.28, 0.37, -0.24, 0.09, 0.05, 0.09);
    // Low red/blue stools clustered around
    addPlasticStool(g, -0.46, 0.26, false, stoolRed);
    addPlasticStool(g, 0.48, 0.22, false, idx % 2 ? stoolBlue : stoolRed);
    addPlasticStool(g, -0.34, -0.38, false, stoolBlue);
    // Classic white styrofoam ice box (thùng đá xốp) & woven Nón Lá resting on stool
    part(g, boxGeo, foamWhite, -0.68, 0.19, -0.18, 0.42, 0.38, 0.32);
    part(g, coneGeo, bambooMat, -0.46, 0.37, 0.26, 0.42, 0.18, 0.42);
    root.add(g);
  }

  // Adapted from hoguom-crossing/environment.js Đòn Gánh fruit baskets
  const basketMat = mat(0x9a7042, 0.88, 0.0);
  const fruitColors = [0xd4631e, 0xd8a825, 0x5c8c2a, 0xc2352c];
  for (const [idx, spot] of [{ d: 108, side: 1 }, { d: 248, side: 1 }, { d: 1246, side: 1 }].entries()) {
    if (!isSidewalkClear(spot.d, spot.side, 10.35)) continue;
    const { position: p, angle } = frame(spot.d, streetOffset(spot.d, spot.side * 10.35));
    const g = new T.Group();
    g.position.set(p.x, 0.14, p.z);
    g.rotation.y = angle + 0.35;
    // Bowed bamboo carrying pole (đòn gánh)
    part(g, boxGeo, bambooMat, 0, 0.56, 0, 0.06, 0.035, 1.38);
    for (const side of [-0.56, 0.56]) {
      part(g, cylGeo, basketMat, 0, 0.16, side, 0.52, 0.30, 0.52);
      // Heaped Hanoi tropical fruit
      for (let f = 0; f < 5; f++) {
        const a = (f / 5) * Math.PI * 2;
        part(g, sphereGeo, mat(fruitColors[(f + idx) % fruitColors.length], 0.65, 0.02),
          Math.cos(a) * 0.11, 0.31 + (f % 2) * 0.04, side + Math.sin(a) * 0.11, 0.13, 0.12, 0.13);
      }
      // Suspension cords
      for (const cx of [-0.18, 0.18]) {
        part(g, cylGeo, basketMat, cx, 0.38, side, 0.014, 0.42, 0.014, 0, 0, cx > 0 ? 0.38 : -0.38);
      }
    }
    part(g, coneGeo, bambooMat, 0, 0.66, 0.05, 0.44, 0.18, 0.44);
    root.add(g);
  }

  // Cụ Rùa (Legendary Hoan Kiem Softshell Turtle — hoguom-crossing/environment.js L1219-1237)
  // Gently visible surfacing in the emerald water near Tháp Rùa!
  {
    const shellMat = mat(0x414f3b, 0.68, 0.06);
    const headMat = mat(0x525d47, 0.72, 0.04);
    const turtle = new T.Group();
    turtle.position.set(-22.5, 0.05, 22.0);
    turtle.rotation.y = -0.65;
    part(turtle, sphereGeo, shellMat, 0, 0.04, 0, 1.45, 0.36, 1.85);
    part(turtle, sphereGeo, headMat, 0, 0.10, 1.05, 0.36, 0.24, 0.44);
    for (const [fx, fz] of [[-0.68, 0.45], [0.68, 0.45], [-0.62, -0.58], [0.62, -0.58]]) {
      part(turtle, sphereGeo, headMat, fx, -0.02, fz, 0.42, 0.10, 0.28);
    }
    root.add(turtle);
  }

  scene.add(root);
  return root;
}

// ---------------------------------------------------------------------------
// 3. Real CC BY 4.0 Hanoi Old Quarter .glb Assets (vinish.dev)
//    - cyclo.glb (Hanoi Xích Lô)
//    - pole-and-cables.glb (Hanoi concrete power poles & overhead cable tangle)
//    Automatically strips the baked Sidewalk & Base_Earth plinths so models sit
//    directly on our Hanoi pavement & bind into Strada shadows/aerial/SSR!
// ---------------------------------------------------------------------------
function cleanVinishAsset(gltfScene) {
  const clean = new T.Group();
  const visibleMeshes = [];
  gltfScene.traverse((node) => {
    if (!node.isMesh) return;
    const matName = node.material?.name ?? '';
    // Hide baked display plinths WITHOUT removing parent container nodes that
    // hold child meshes (Cyclo, Pole_A, Pole_B, Cables)!
    if (matName === 'Sidewalk' || matName === 'Base_Earth') {
      node.visible = false;
      node.castShadow = false;
      node.receiveShadow = false;
      return;
    }
    node.userData.sunCaster = true;
    node.castShadow = true;
    node.receiveShadow = true;
    if (node.material) {
      node.material = node.material.clone();
      if (typeof node.material.roughness === 'number') {
        node.material.roughness = Math.max(0.45, node.material.roughness);
      }
    }
    visibleMeshes.push(node);
  });
  gltfScene.updateMatrixWorld(true);
  let minY = Infinity;
  const tmpBox = new T.Box3();
  for (const m of visibleMeshes) {
    if (!m.geometry) continue;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    tmpBox.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld);
    if (tmpBox.min.y < minY) minY = tmpBox.min.y;
  }
  if (Number.isFinite(minY)) {
    gltfScene.position.y -= minY;
  }
  clean.add(gltfScene);
  return clean;
}

export async function loadHanoiRepoModels(scene, bindFn, junctions) {
  const loader = new GLTFLoader();
  const root = new T.Group();
  root.name = 'Mô hình GLB Phố cổ Hà Nội (vinish.dev · CC BY 4.0)';

  const tryLoad = async (url) => {
    try {
      return await loader.loadAsync(url);
    } catch {
      return null;
    }
  };

  const poleGltf = await tryLoad('./models/hanoi/pole-and-cables.glb');

  // Place iconic Hanoi Concrete Utility Poles & Overhead Cable Spans along Old Quarter edges
  // (Kept cleanly on Old Quarter outer curbs — away from Lý Thái Tổ & Opera plazas!)
  if (poleGltf?.scene) {
    const template = cleanVinishAsset(poleGltf.scene);
    const poleSpans = [
      { d: 16, side: -1 },
      { d: 76, side: -1 },
      { d: 1170, side: -1 },
      { d: 1306, side: -1 },
    ];
    for (const s of poleSpans) {
      const spans = sidewalkSpans(junctions, s.side);
      if (!spans.some(([a, b]) => s.d > a + 2 && s.d + 18 < b - 2)) continue;
      const { position: p, angle } = frame(s.d, streetOffset(s.d, s.side * 9.35));
      const inst = template.clone(true);
      inst.position.set(p.x, 0.14, p.z);
      // Pole_A is at local x=0, Pole_B at local x=+18 => rotate so local +X aligns along road forward
      inst.rotation.y = angle - Math.PI / 2;
      root.add(inst);
    }
  }

  scene.add(root);
  if (bindFn && root.children.length) bindFn(root);
  return root;
}
