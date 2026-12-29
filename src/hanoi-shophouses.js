import * as T from 'three';
import survey from './hanoi-survey.json' with { type: 'json' };
import frontageLots from './hanoi-frontages.json' with { type: 'json' };
import hanoiKnown from './hanoi-known.json' with { type: 'json' };
import { lake, nearestSection, pointInside, streetOffset } from './route.js';
import { fitStreetOutline, frontSegments } from './hanoi-frontages.js';
import { facadeWindow } from './photo-frontages.js';
import { villageBatch, villageTile as tile } from './strada/village-facade.js';
import { random } from './strada/route.js';
import { inLyThaiToPlaza } from './ly-thai-to-monument.js';
import { getHanoiBladeSignMaterial, getHanoiSignMaterial, getShopWindowMaterial } from './hanoi-facade-painter.js';

// Authentic Hanoi Hoàn Kiếm & Old Quarter architectural palette:
// rich golden French-colonial butter-yellow, warm ochre, vintage lime cream,
// terracotta-rose & celadon tube-house facades with emerald shutters & red/blue roofs.
const colonialWalls = [
  0xe4b24d, // Vàng bơ Pháp cổ Hà Nội
  0xdfab45, // Vàng nghệ Hồ Gươm
  0xe7c677, // Vàng kem cổ điển
  0xebd8ae, // Kem vôi Tràng Tiền
  0xdba03f, // Vàng đất ấm phố cổ
  0xf0e4c8, // Trắng kem Pháp thuộc
];
const shophouseWalls = [
  0xe3b864, // Vàng nhà ống phố cổ
  0xead9b5, // Kem vôi ấm Hà Nội
  0xdca27c, // Hồng đất phai Cầu Gỗ
  0xc9d7bf, // Xanh cốm nhạt phố cổ
  0xdfba73, // Vàng cát cũ Hàng Gai
  0xefe5ce, // Trắng sữa nhà phố
];
const modernistWalls = [
  0xe4d5b4, // Kem đá rửa 1960s Hà Nội
  0xdccda9, // Vàng nhạt đá rửa
  0xe2c788, // Vàng nhẹ Bưu điện Hà Nội
  0xe8dfc7, // Trắng ngà đá rửa
];
const trimPalettes = [0xf7f1e0, 0xf2e9d2, 0xede2c6, 0xfaf5e8];
const shutterPalettes = [0x15442e, 0x133b29, 0x1a4f36, 0x184330, 0x224832];
const awningPalettes = [0x194d38, 0x94261e, 0x1c456e, 0x24563d, 0x86231c, 0x204d66];
const boutiqueBasePalettes = [0x1f3932, 0x273038, 0x453226, 0x1a384c, 0x57241f];
const roofPalettes = [0xa13820, 0x8f301b, 0xab4026, 0x245376, 0x474e54];

const shopSignSpecs = [
  ['PHỞ BÒ · GIA TRUYỀN', '#7b221b', '#f8e2a0', 'food'],
  ['CÀ PHÊ BỜ HỒ', '#1c4032', '#f6e8c6', 'cafe'],
  ['BÚN CHẢ PHỐ CỔ', '#852e21', '#fce9ba', 'food'],
  ['NHÀ SÁCH HÀ NỘI', '#1d3b54', '#f4ecd8', 'books'],
  ['LỤA HÀ ĐÔNG · HÀNG GAI', '#632626', '#f5dda4', 'boutique'],
  ['CÀ PHÊ TRỨNG', '#523220', '#fae3a0', 'cafe'],
  ['BÁNH MÌ PATE NÓNG', '#753d20', '#faeccd', 'food'],
  ['CHÈ BỐN MÙA', '#22473d', '#f7e5b0', 'food'],
  ['MỸ NGHỆ HỒ GƯƠM', '#463426', '#f5e0aa', 'boutique'],
  ['BÁNH CỐM HÀNG THAN', '#214c37', '#f7ecc4', 'food'],
  ['GỐM BÁT TRÀNG', '#223e4d', '#f2e8d0', 'boutique'],
  ['ĐỒNG HỒ THỤY SỸ', '#262b33', '#ebd298', 'boutique'],
  ['HIỆU ẢNH QUỐC TẾ', '#233b56', '#f4ebd4', 'shop'],
  ['TRÀ SEN TÂY HỒ', '#254a39', '#f6e7bc', 'cafe'],
  ['BIA HƠI HÀ NỘI', '#1b4a6e', '#f8e59b', 'food'],
  ['TRÀ CHANH NHÀ THỜ', '#245238', '#f5edb8', 'cafe'],
  ['XÔI XÉO HÀ NỘI', '#7d441b', '#fae8b6', 'food'],
  ['BÁNH CUỐN NÓNG', '#6b2824', '#f7e4b0', 'food'],
  ['TẠP HÓA BỜ HỒ', '#1e4260', '#f4ebd0', 'shop'],
  ['LƯU NIỆM PHỐ CỔ', '#4e3524', '#f5dca4', 'boutique'],
];

const operaApron = [[179, 202], [198, 203], [218, 212], [223, 228], [219, 245], [205, 254], [187, 239], [178, 218]];

const center = (outline) => outline.reduce(([x, z], [a, b]) => [x + a / outline.length, z + b / outline.length], [0, 0]);
const radiusOf = (outline, cx, cz) => Math.max(3, ...outline.map(([x, z]) => Math.hypot(x - cx, z - cz)));
const buildingDepth = (outline, edge) => {
  let maxD = 0;
  for (const [px, pz] of outline) {
    const d = (edge.x - px) * edge.a + (edge.z - pz) * edge.b;
    if (d > maxD) maxD = d;
  }
  return Math.max(2.8, Math.min(12.0, maxD));
};

// Mount authentic Hanoi exterior split-AC condenser unit cleanly on upper facade or balcony
function addACUnit(add, x, y, depth = 0.28) {
  add(0xcfd1cb, x, y, depth, 0.66, 0.44, 0.28, tile.metal, 0.86);
  add(0x282d2b, x - 0.11, y, depth + 0.145, 0.34, 0.34, 0.025, tile.metal, 0.6);
  add(0x4a504d, x + 0.20, y + 0.02, depth + 0.142, 0.16, 0.28, 0.02, tile.metal, 0.72);
  // Steel wall mounting brackets
  add(0x464a47, x - 0.24, y - 0.25, depth - 0.02, 0.04, 0.08, 0.28, tile.metal, 0.7);
  add(0x464a47, x + 0.24, y - 0.25, depth - 0.02, 0.04, 0.08, 0.28, tile.metal, 0.7);
}

// Recessed Hanoi ground-floor shopfront: dark granite wainscot, category-specific
// illuminated showcase display windows (Ruhrside-style shop-goods), rolled metal
// shutter housing, retractable awning & multi-typography Vietnamese signboard.
function addGroundShopfront(add, g, edge, w, floorH, { trim, awning, boutiqueBase, signSpec, venue, isBoutique, rng, mountSign }) {
  const venueKind = venue?.kind || signSpec[3] || (isBoutique ? 'boutique' : 'shop');
  const venueName = venue?.name || signSpec[0];
  const venueAddr = venue?.addr || '';
  const showMat = g?.box ? getShopWindowMaterial(venueKind) : null;

  // Cut-stone granite kerb plinth
  add(0x6d685e, 0, 0.22, 0.12, w + 0.08, 0.44, 0.28, tile.stone, 0.9);
  if (isBoutique) {
    // Luxury dark-painted wood/metal colonial shopfront surround (Tràng Tiền / Hàng Khay style)
    add(boutiqueBase, 0, floorH * 0.5, 0.09, w + 0.04, floorH - 0.06, 0.20, tile.paint, 0.92);
    add(0xb59556, 0, floorH - 0.12, 0.21, w + 0.08, 0.07, 0.08, tile.metal, 0.95);
    add(0xb59556, 0, 0.46, 0.21, w + 0.06, 0.05, 0.07, tile.metal, 0.9);
  }
  const shopBays = Math.max(1, Math.min(5, Math.round(w / 3.1)));
  const pitch = w / shopBays;
  for (let b = 0; b < shopBays; b++) {
    const x = (b + 0.5 - shopBays * 0.5) * pitch;
    const glassW = Math.min(pitch * 0.78, 2.55);
    const glassH = floorH * 0.72;
    const gy = 0.42 + glassH * 0.5;
    // Deep recessed shopfront frame & warm glowing interior showcase glass
    add(0x282d2b, x, gy, 0.11, glassW + 0.14, glassH + 0.12, 0.18, tile.metal, 0.65);
    if (showMat) {
      const wx = edge.x + edge.b * x + edge.a * 0.18;
      const wz = edge.z - edge.a * x + edge.b * 0.18;
      g.box(0xffffff, wx, gy, wz, glassW, glassH, 0.04, edge.heading, showMat);
    } else {
      add(0x4c6260, x, gy, 0.16, glassW, glassH, 0.06, tile.glass, 0.78);
    }
    // Vertical door mullions & transom bar
    add(0x303634, x, gy, 0.21, 0.045, glassH, 0.05, tile.metal, 0.8);
    add(0x303634, x, 0.42 + glassH * 0.76, 0.21, glassW, 0.045, 0.05, tile.metal, 0.82);
    // Rolled steel shutter box (hộp cửa cuốn) above shop opening + occasional half-down
    // corrugated Hanoi roller shutter (adapted from code-vagabond/hoguom-crossing)
    add(0x7c7f7a, x, 0.42 + glassH + 0.14, 0.24, glassW + 0.16, 0.24, 0.22, tile.metal, 0.82);
    if (!isBoutique && rng() < 0.20) {
      const dropH = glassH * (0.32 + rng() * 0.26);
      const dropY = 0.42 + glassH - dropH * 0.5;
      add(0x888f8d, x, dropY, 0.215, glassW, dropH, 0.05, tile.metal, 0.78);
      add(0x545a58, x, dropY - dropH * 0.48, 0.23, glassW + 0.02, 0.06, 0.07, tile.metal, 0.84);
    }
    // Flanking classical stone pilasters between shop bays
    if (b > 0) {
      add(isBoutique ? boutiqueBase : trim, x - pitch * 0.5, floorH * 0.5, 0.17, 0.28, floorH, 0.34, tile.stone, 0.92);
    }
  }
  // Retractable Hanoi street awning / corrugated canopy + front valance skirt
  if (w > 2.6 && rng() < 0.78) {
    add(awning, 0, floorH - 0.16, 0.74, w * 0.90, 0.14, 1.32, tile.paint, 0.92);
    add(trim, 0, floorH - 0.27, 1.38, w * 0.90, 0.14, 0.05, tile.paint, 0.95);
    // Thin dark steel support arms underneath awning
    for (const sx of [-w * 0.40, w * 0.40]) {
      add(0x2d3230, sx, floorH - 0.42, 0.62, 0.045, 0.045, 1.15, tile.metal, 0.75);
    }
  }
  if ((mountSign || venue?.name) && w >= 3.4 && g?.box) {
    const sw = Math.min(w * 0.80, 4.8);
    // Dark metal lightbox backing + Ruhrside-style multi-font Vietnamese signboard
    add(0x2d312f, 0, floorH + 0.18, 0.24, sw + 0.14, 0.62, 0.14, tile.metal, 0.85);
    g.box(
      0xffffff,
      edge.x + edge.a * 0.34,
      floorH + 0.18,
      edge.z + edge.b * 0.34,
      sw,
      0.54,
      0.04,
      edge.heading,
      getHanoiSignMaterial(venueName, venueKind, venueAddr),
    );
    // Projecting Hanoi Old Quarter blade sign (biển vẫy phố cổ)
    if (!isBoutique && (venue?.name || rng() < 0.44)) {
      const side = rng() < 0.5 ? -1 : 1;
      const along = side * Math.min(w * 0.44, 3.2);
      const bx = edge.x + edge.b * along + edge.a * 0.68;
      const bz = edge.z - edge.a * along + edge.b * 0.68;
      add(0x2d312f, along, floorH + 0.70, 0.38, 0.06, 0.06, 0.72, tile.metal, 0.82);
      g.box(
        0xffffff,
        bx,
        floorH + 0.28,
        bz,
        0.74,
        0.96,
        0.09,
        edge.heading + Math.PI * 0.5,
        getHanoiBladeSignMaterial(venueName, venueKind),
      );
    }
  }
}

export function buildHanoiBuilding(batch, scene, g, outline, levels, rng, signIndex, forcedArchetype = null, venue = null) {
  const { edges } = frontSegments(outline);
  const faces = edges.filter((e) => e.w > 1.85);
  const targetFaces = faces.length ? faces : [frontSegments(outline).best];
  const mainEdge = targetFaces[0];
  const roofD = buildingDepth(outline, mainEdge);

  // Pick authentic Hanoi architectural archetype organically from real OSM venue kind & lot width
  const pickRoll = rng();
  const kindArchetype = venue?.kind === 'hotel' ? 'boutique'
    : venue?.kind === 'civic' ? (pickRoll < 0.5 ? 'modernist' : 'colonial')
      : venue?.kind === 'boutique' ? 'boutique'
        : venue?.kind === 'food' || venue?.kind === 'cafe' ? (mainEdge.w >= 9 ? 'colonial' : 'shophouse')
          : null;
  const archetype = forcedArchetype ?? kindArchetype ?? (mainEdge.w >= 8.5 && pickRoll < 0.56 ? 'colonial'
    : pickRoll < 0.34 ? 'colonial'
      : pickRoll < 0.56 ? 'boutique'
        : pickRoll < 0.76 ? 'shophouse'
          : 'modernist');

  const floorH = archetype === 'colonial' ? 3.25 : archetype === 'modernist' ? 2.95 : 3.05;
  const height = levels * floorH;
  const wallPool = archetype === 'colonial' || archetype === 'boutique' ? colonialWalls
    : archetype === 'modernist' ? modernistWalls : shophouseWalls;
  const wall = wallPool[Math.floor(rng() * wallPool.length)];
  const trim = trimPalettes[Math.floor(rng() * trimPalettes.length)];
  const shutter = shutterPalettes[Math.floor(rng() * shutterPalettes.length)];
  const awning = awningPalettes[Math.floor(rng() * awningPalettes.length)];
  const boutiqueBase = boutiqueBasePalettes[Math.floor(rng() * boutiqueBasePalettes.length)];
  const roofHue = archetype === 'colonial' && rng() < 0.45 ? 0x4b5156 : roofPalettes[Math.floor(rng() * 3)];
  const signSpec = shopSignSpecs[signIndex % shopSignSpecs.length];

  batch.shell(outline, height, wall);

  for (const [faceIdx, edge] of targetFaces.entries()) {
    const add = batch.face(edge);
    const w = edge.w;
    const bays = Math.max(1, Math.min(7, Math.round((w - 0.22) / (archetype === 'colonial' ? 2.55 : 2.28))));
    const pitch = w / bays;

    // 1. Ground floor: authentic illuminated Hanoi shopfront / colonial arcade
    if (faceIdx === 0 || w > 5.0) {
      addGroundShopfront(add, g, edge, w, floorH, {
        trim,
        awning,
        boutiqueBase,
        signSpec,
        venue: faceIdx === 0 ? venue : null,
        isBoutique: archetype === 'boutique',
        rng,
        mountSign: faceIdx === 0 && rng() < 0.76,
      });
    } else {
      add(0x7c766b, 0, 0.24, 0.12, w + 0.08, 0.48, 0.26, tile.stone, 0.9);
    }

    // 2. Floor stringcourses, projecting cornice moldings & roof eaves
    for (let lv = 1; lv < levels; lv++) {
      add(trim, 0, lv * floorH, 0.17, w + 0.12, 0.18, 0.36, tile.trim, 0.94);
      add(trim, 0, lv * floorH + 0.12, 0.22, w + 0.20, 0.09, 0.44, tile.trim, 0.98);
    }
    // Deep upper roof cornice casting real shadow
    add(trim, 0, height - 0.14, 0.24, w + 0.26, 0.28, 0.52, tile.trim, 0.98);
    add(0x7f796c, 0, height - 0.32, 0.18, w + 0.16, 0.10, 0.36, tile.stone, 0.82);

    // 3. Rooftop architecture on primary elevation (no flat naked boxes!)
    if (faceIdx === 0) {
      if (archetype === 'colonial' && roofD < 11.2) {
        // French Colonial hipped clay-tile or slate mansard roof
        g.roof(
          scene,
          edge.x - edge.a * (roofD * 0.5),
          height,
          edge.z - edge.b * (roofD * 0.5),
          w + 0.48,
          roofD + 0.48,
          1.55 + rng() * 0.85,
          roofHue,
          edge.heading,
        );
        // Classical parapet balustrade rim along eaves
        add(trim, 0, height + 0.24, 0.14, w + 0.10, 0.44, 0.26, tile.trim, 0.94);
      } else if (archetype === 'modernist') {
        // 1960s Hanoi modernist flat overhanging sun-slab + rooftop terrace railing
        add(trim, 0, height + 0.18, 0.36, w + 0.44, 0.22, 0.92, tile.trim, 0.98);
        add(0x7a766c, 0, height + 0.62, 0.08, w * 0.96, 0.68, 0.22, tile.stone, 0.88);
        add(trim, 0, height + 0.98, 0.12, w * 0.99, 0.12, 0.30, tile.trim, 0.95);
      } else {
        // Traditional Hanoi Old Quarter stepped tube-house parapet + corrugated mái tôn
        // canopy + horizontal stainless steel water tank (bồn nước Inox Sơn Hà)
        add(wall, 0, height + 0.42, 0.10, w * 0.96, 0.82, 0.26, tile.lime, 0.94);
        add(trim, 0, height + 0.86, 0.14, w * 1.0, 0.14, 0.34, tile.trim, 0.98);
        if (w > 3.2) {
          add(wall, 0, height + 1.16, 0.11, w * 0.54, 0.52, 0.24, tile.lime, 0.92);
          add(trim, 0, height + 1.44, 0.15, w * 0.60, 0.12, 0.32, tile.trim, 0.98);
        }
        // Iconic Hanoi rooftop corrugated steel canopy (mái tôn đỏ/xanh chống nóng trên sân thượng)
        if (roofD < 11.5 && rng() < 0.72) {
          const tonColor = rng() < 0.65 ? 0x9c2e22 : 0x235275;
          add(tonColor, 0, height + 1.95, -roofD * 0.38, w * 0.92, 0.10, Math.min(roofD * 0.75, 5.4), tile.metal, 0.88);
          for (const sx of [-w * 0.40, w * 0.40]) {
            add(0x464d4e, sx, height + 1.05, -0.45, 0.08, 1.85, 0.08, tile.metal, 0.78);
            add(0x464d4e, sx, height + 1.05, -Math.min(roofD * 0.68, 4.6), 0.08, 1.85, 0.08, tile.metal, 0.78);
          }
        }
        // Iconic Hanoi horizontal stainless water tank (bồn Inox ngang) on steel A-frame stand
        if (levels >= 2 && rng() < 0.65) {
          const tankX = (rng() < 0.5 ? -1 : 1) * w * 0.22;
          const tankZ = -Math.min(roofD * 0.45, 2.8);
          add(0xb8c0c5, tankX, height + 1.35, tankZ, 1.45, 0.82, 0.82, tile.metal, 0.95);
          add(0x4f5557, tankX - 0.46, height + 0.50, tankZ, 0.08, 0.95, 0.76, tile.metal, 0.76);
          add(0x4f5557, tankX + 0.46, height + 0.50, tankZ, 0.08, 0.95, 0.76, tile.metal, 0.76);
        }
      }
    }

    // 4. Upper-story architectural facade bays
    for (let b = 0; b < bays; b++) {
      const x = (b + 0.5 - bays * 0.5) * pitch;
      const winW = Math.min(pitch * (archetype === 'modernist' ? 0.66 : 0.50), 1.44);

      for (let lv = 1; lv < levels; lv++) {
        const y = (lv + 0.50) * floorH;
        const arched = (archetype === 'colonial' || archetype === 'boutique') && lv <= 2;

        if (archetype === 'modernist') {
          // Deep Hanoi modernist concrete sun-breaker box frame (brise-soleil)
          add(trim, x, y + floorH * 0.34, 0.34, pitch * 0.94, 0.14, 0.68, tile.trim, 0.96);
          add(trim, x, y - floorH * 0.34, 0.30, pitch * 0.94, 0.12, 0.58, tile.trim, 0.92);
          add(trim, x - pitch * 0.46, y, 0.28, 0.16, floorH * 0.78, 0.56, tile.trim, 0.90);
          facadeWindow(add, x, y, winW, floorH * 0.62, {
            trim,
            paint: 0x3b4744,
            window: 0x456062,
            offset: 0.10,
          });
        } else {
          // French Colonial & Old Quarter deeply recessed arched/rectangular windows
          facadeWindow(add, x, y, winW, floorH * 0.62, {
            trim,
            paint: shutter,
            window: 0x465e5e,
            arch: arched ? g.arch : undefined,
            offset: 0.16,
          });
          // Iconic Hanoi emerald-green wooden louvered shutters (6-trang-tien.jpg & hoguom-crossing)
          if (pitch > 1.62) {
            const shW = Math.min(pitch * 0.19, 0.36);
            const shH = floorH * 0.59;
            for (const side of [-1, 1]) {
              const sx = x + side * (winW * 0.5 + shW * 0.52);
              add(shutter, sx, y, 0.24, shW, shH, 0.08, tile.timber, 0.90);
              // Louvered horizontal wooden shutter rails catching sunlight & shadow
              for (const ry of [-0.30, 0, 0.30]) {
                add(0x133024, sx, y + ry * shH, 0.285, shW * 0.86, 0.05, 0.032, tile.timber, 0.80);
              }
            }
          }
          // Projecting limestone sill + keystone pediment
          add(trim, x, y - floorH * 0.33, 0.26, winW + 0.38, 0.11, 0.30, tile.stone, 0.94);
          if (archetype === 'colonial') {
            add(trim, x, y + floorH * 0.36, 0.25, winW + 0.42, 0.12, 0.28, tile.trim, 0.96);
          }
        }

        // Authentic wrought-iron French balconies, potted bougainvillea & exterior AC units
        const hasBalcony = (lv === 1 && (archetype !== 'modernist' || rng() < 0.55))
          || (lv === 2 && archetype === 'colonial' && rng() < 0.55)
          || (lv >= 2 && archetype === 'shophouse' && b === 0 && rng() < 0.65);

        if (hasBalcony) {
          const balW = Math.min(pitch * 0.92, winW + 0.82);
          const balY = y - floorH * 0.40;
          add(trim, x, balY, 0.44, balW, 0.15, 0.78, tile.stone, 0.92);
          // Carved stone support corbels underneath balcony slab
          for (const cs of [-0.36, 0.36]) {
            add(trim, x + cs * balW, balY - 0.16, 0.30, 0.12, 0.24, 0.48, tile.trim, 0.82);
          }
          // Dark wrought-iron balustrade
          add(0x212724, x, balY + 0.62, 0.79, balW, 0.055, 0.055, tile.metal, 0.85);
          add(0x212724, x, balY + 0.14, 0.79, balW, 0.04, 0.04, tile.metal, 0.80);
          for (let j = -3; j <= 3; j++) {
            add(0x212724, x + j * balW * 0.148, balY + 0.38, 0.79, 0.032, 0.50, 0.04, tile.metal, 0.82);
          }
          // Iconic Hanoi balcony steel security cage (chuồng cọp Hà Nội) on select Old Quarter upper floors
          if (archetype === 'shophouse' && lv >= 2 && (b + signIndex) % 3 === 0) {
            const cageH = floorH * 0.74;
            add(0x3a403e, x, balY + cageH, 0.79, balW, 0.045, 0.045, tile.metal, 0.84);
            add(0x3a403e, x, balY + cageH * 0.5, 0.79, balW, 0.03, 0.03, tile.metal, 0.8);
            for (const cx of [-0.46, -0.23, 0, 0.23, 0.46]) {
              add(0x3a403e, x + cx * balW, balY + cageH * 0.5, 0.79, 0.028, cageH, 0.032, tile.metal, 0.82);
            }
            for (const side of [-0.48, 0.48]) {
              add(0x3a403e, x + side * balW, balY + cageH, 0.44, 0.035, 0.035, 0.72, tile.metal, 0.8);
            }
          }
          // Terracotta planter with green tropical foliage & occasional crimson/pink bougainvillea
          if ((b + lv + signIndex) % 2 === 0) {
            add(0x8c4732, x - balW * 0.24, balY + 0.18, 0.58, 0.34, 0.24, 0.24, tile.stone, 0.9);
            add(0x2b5932, x - balW * 0.24, balY + 0.42, 0.58, 0.48, 0.40, 0.40, tile.paint, 0.95, batch.dome);
            if ((b + signIndex) % 3 === 0) {
              add(0xb8385c, x - balW * 0.18, balY + 0.54, 0.64, 0.26, 0.20, 0.24, tile.paint, 1, batch.dome);
            }
          }
        }

        // Authentic Hanoi exterior AC condenser box mounted neatly beside upper window/balcony
        if (faceIdx === 0 && lv >= 1 && b === bays - 1 && pitch > 1.8 && rng() < 0.48) {
          addACUnit(add, x + pitch * 0.32, y - floorH * 0.18, 0.26);
        }
      }

      // Classical fluted vertical pilasters dividing facade bays on colonial/boutique buildings
      if (b > 0 && bays > 1 && archetype !== 'shophouse') {
        add(trim, x - pitch * 0.5, floorH + (height - floorH) * 0.5, 0.15, 0.22, (height - floorH) * 0.96, 0.28, tile.trim, 0.94);
      }
    }
  }
}

export function makeHanoiShophouses(scene, g, village, districtSites, renderedOutlines, _stradaVillages = null) {
  const rng = random(0x51f89a);
  const occupied = [];
  for (const poly of Object.values(districtSites)) {
    if (!poly) continue;
    const [x, z] = center(poly);
    occupied.push({ outline: poly, x, z, r: radiusOf(poly, x, z) });
  }
  for (const entry of renderedOutlines) {
    occupied.push({ outline: entry.outline, x: entry.x, z: entry.z, r: entry.radius });
  }

  const overlapsExisting = (outline, cx, cz, r) => {
    if (pointInside(cx, cz, lake) || pointInside(cx, cz, operaApron) || inLyThaiToPlaza(cx, cz)) return true;
    if (Math.abs(cx - 39.5) < 12 && Math.abs(cz - 112) < 20) return true;
    if (cx > 54 && cx < 82 && cz > -48 && cz < 17) return true; // UBND Thành phố Hà Nội & 69 Đinh Tiên Hoàng
    if (cx > -222 && cx < -176 && cz > -12 && cz < 22) return true; // Nhà Thờ Lớn Hà Nội
    if (Math.hypot(cx - 240.8, cz - 237.2) < 26) return true;
    for (const o of occupied) {
      if (Math.hypot(o.x - cx, o.z - cz) > o.r + r + 1.2) continue;
      if (pointInside(cx, cz, o.outline) || outline.some(([px, pz]) => pointInside(px, pz, o.outline))) return true;
    }
    return false;
  };

  const batch = villageBatch(scene, village, 'Nhà phố cổ & Biệt thự Pháp · Hoàn Kiếm');
  const knownMap = hanoiKnown.buildings || {};
  let signIndex = 0;

  const placeLot = (id, outline, fallbackLevels) => {
    const [cx, cz] = center(outline);
    const known = knownMap[String(id)] || null;
    // Keep historic low-rise colonial villas immediately north of Bưu điện Hà Nội (z = 56..98)
    // so the iconic VNPT HÀ NỘI rooftop billboard & black square clock tower stay clearly visible!
    const inPostOfficeVista = cx > 24 && cz > 54 && cz < 98;
    const realLevels = known?.lvl ? Math.max(2, Math.min(7, known.lvl))
      : known?.h ? Math.max(2, Math.min(7, Math.round(known.h / 3.15)))
        : fallbackLevels;
    const finalLevels = inPostOfficeVista ? 2 : realLevels;
    buildHanoiBuilding(batch, scene, g, outline, finalLevels, rng, signIndex++, inPostOfficeVista ? 'colonial' : null, known);
  };

  // 1. Untyped surveyed frontages from hanoi-frontages.json
  for (const [id, record] of Object.entries(frontageLots)) {
    const namedSkip = new Set(['701882953', '701882967', '701882971', '1190941789', '1580455261', '700853410',
      '1219991538', '704153620', '1582903270', '1582903212', '1117241105', '1582903214', '1582903215', '37933050']);
    if (namedSkip.has(id)) continue;
    const best = frontSegments(record.outline).best;
    const fitted = fitStreetOutline(record.outline, best) ?? record.outline;
    const [cx, cz] = center(fitted);
    const r = radiusOf(fitted, cx, cz);
    if (overlapsExisting(fitted, cx, cz, r)) continue;
    const levels = Math.max(2, Math.min(5, Math.round(record.levels ?? (2.4 + rng() * 1.8))));
    placeLot(id, fitted, levels);
    occupied.push({ outline: fitted, x: cx, z: cz, r });
  }

  // 2. Roadside surveyed buildings from hanoi-survey.json within 44m of the loop
  for (const [id, rawOutline, h, lvl] of survey.buildings) {
    if (id === 704153598 || id === 619885875) continue;
    const [cx0, cz0] = center(rawOutline);
    const sec = nearestSection(cx0, cz0);
    if (sec.separation > 44 || sec.separation < 7.5) continue;
    if (pointInside(cx0, cz0, lake) || inLyThaiToPlaza(cx0, cz0)) continue;
    const r0 = radiusOf(rawOutline, cx0, cz0);
    if (r0 > 24) continue;
    const needsFit = rawOutline.some(([px, pz]) => {
      const s = nearestSection(px, pz);
      return s.separation < streetOffset(s.distance, 10.35);
    });
    const outline = needsFit ? fitStreetOutline(rawOutline, frontSegments(rawOutline).best) : rawOutline;
    if (!outline) continue;
    const [cx, cz] = center(outline);
    if (overlapsExisting(outline, cx, cz, radiusOf(outline, cx, cz))) continue;
    const levels = lvl ? Math.max(2, Math.min(6, Math.round(lvl)))
      : h ? Math.max(2, Math.min(6, Math.round(h / 3.1)))
        : 2 + Math.floor(rng() * 2.6);
    placeLot(id, outline, levels);
    occupied.push({ outline, x: cx, z: cz, r: radiusOf(outline, cx, cz) });
  }

  batch.finish();
  return occupied;
}
