import * as T from 'three';

// Ruhrside-inspired per-venue Hanoi storefront & signboard painter:
// Renders authentic Vietnamese street signboards with venue-appropriate
// typography, ornaments, street numbers, and illuminated shopfront window
// displays across 7 real Hoàn Kiếm venue archetypes.

const signMaterialCache = new Map();
const bladeMaterialCache = new Map();
const windowMaterialCache = new Map();

const STYLE_PRESETS = {
  cafe: {
    bg: '#1c3a2e',
    bg2: '#132820',
    fg: '#f7e5b4',
    accent: '#d9a44a',
    border: '#cfa052',
    font: 'italic 700 42px Georgia, "Times New Roman", serif',
    subFont: '600 18px "Be Vietnam Pro", Arial, sans-serif',
    defaultSub: 'CÀ PHÊ · TRÀ · BỜ HỒ',
    badge: '☕',
  },
  food: {
    bg: '#8f1e18',
    bg2: '#6b1410',
    fg: '#ffe68c',
    accent: '#f6c445',
    border: '#f2c85b',
    font: '900 44px "Roboto Condensed Variable", "Be Vietnam Pro", Arial, sans-serif',
    subFont: '700 18px "Be Vietnam Pro", Arial, sans-serif',
    defaultSub: 'ẨM THỰC HÀ NỘI · GIA TRUYỀN',
    badge: '★',
  },
  books: {
    bg: '#1c3554',
    bg2: '#14263d',
    fg: '#f8eed3',
    accent: '#dfb562',
    border: '#d6b26a',
    font: '700 40px Georgia, "Be Vietnam Pro", serif',
    subFont: '600 18px "Be Vietnam Pro", Arial, sans-serif',
    defaultSub: 'NHÀ SÁCH · VĂN HÓA HÀ NỘI',
    badge: '◈',
  },
  hotel: {
    bg: '#23262b',
    bg2: '#17191d',
    fg: '#f0d797',
    accent: '#c9a455',
    border: '#c7a252',
    font: '600 38px Georgia, "Times New Roman", serif',
    subFont: '600 17px "Be Vietnam Pro", Arial, sans-serif',
    defaultSub: '★★★  HOÀN KIẾM · HÀ NỘI  ★★★',
    badge: '✦',
  },
  boutique: {
    bg: '#34262c',
    bg2: '#24191e',
    fg: '#f8ece0',
    accent: '#dfb27c',
    border: '#d3a878',
    font: '700 40px "Be Vietnam Pro", Arial, sans-serif',
    subFont: '500 17px "Be Vietnam Pro", Arial, sans-serif',
    defaultSub: 'THỜI TRANG · LỤA & MỸ NGHỆ',
    badge: '◆',
  },
  civic: {
    bg: '#164675',
    bg2: '#0f3358',
    fg: '#ffffff',
    accent: '#f5d259',
    border: '#d4e2f2',
    font: '800 40px "Be Vietnam Pro", Arial, sans-serif',
    subFont: '600 17px "Be Vietnam Pro", Arial, sans-serif',
    defaultSub: 'HOÀN KIẾM · HÀ NỘI',
    badge: '●',
  },
  heritage: {
    bg: '#5c261b',
    bg2: '#3f1911',
    fg: '#f9df92',
    accent: '#e2b64e',
    border: '#d9a944',
    font: '700 40px Georgia, "Times New Roman", serif',
    subFont: '600 17px "Be Vietnam Pro", Arial, sans-serif',
    defaultSub: 'DI TÍCH LỊCH SỬ · HOÀN KIẾM',
    badge: '❖',
  },
  shop: {
    bg: '#1e4a44',
    bg2: '#153632',
    fg: '#f7f0da',
    accent: '#e4be63',
    border: '#d8c28c',
    font: '800 41px "Be Vietnam Pro", Arial, sans-serif',
    subFont: '600 17px "Be Vietnam Pro", Arial, sans-serif',
    defaultSub: 'CỬA HÀNG PHỐ CỔ HÀ NỘI',
    badge: '▪',
  },
};

function resolvePreset(name, kind) {
  const n = (name || '').toLowerCase();
  // Real Hanoi brand color authenticity (like Ruhrside's brands.js!)
  if (n.includes('circle k')) return { ...STYLE_PRESETS.shop, bg: '#b82025', bg2: '#8a161a', fg: '#ffffff', border: '#f7b731', defaultSub: 'OPEN 24/7 · HOÀN KIẾM' };
  if (n.includes('starbucks')) return { ...STYLE_PRESETS.cafe, bg: '#0c5238', bg2: '#073b27', fg: '#f6f8f4', border: '#c9e0d3', defaultSub: 'COFFEE · HOÀN KIẾM' };
  if (n.includes('highlands')) return { ...STYLE_PRESETS.cafe, bg: '#8c1d18', bg2: '#641310', fg: '#faecd2', border: '#e5b869', defaultSub: 'CÀ PHÊ VIỆT NAM' };
  if (n.includes('vietcombank')) return { ...STYLE_PRESETS.civic, bg: '#0f6138', bg2: '#0a4427', fg: '#ffffff', border: '#99d17b' };
  if (n.includes('vietinbank') || n.includes('bidv') || n.includes('baoviet')) return { ...STYLE_PRESETS.civic, bg: '#11447a', bg2: '#0b2f57', fg: '#ffffff', border: '#e8b948' };
  if (n.includes('seabank') || n.includes('hsbc')) return { ...STYLE_PRESETS.civic, bg: '#9e1c20', bg2: '#751316', fg: '#ffffff', border: '#f2e8dc' };
  if (n.includes('uniqlo')) return { ...STYLE_PRESETS.boutique, bg: '#b81d24', bg2: '#92151b', fg: '#ffffff', border: '#ffffff', defaultSub: 'HOÀN KIẾM · HÀ NỘI' };
  return STYLE_PRESETS[kind] || STYLE_PRESETS.shop;
}

export function getHanoiSignMaterial(name, kind = 'shop', addr = '') {
  const cleanTitle = (name || 'PHỐ CỔ HÀ NỘI').toUpperCase().trim();
  const cleanSub = (addr || '').toUpperCase().trim();
  const key = `${cleanTitle}|${kind}|${cleanSub}`;
  if (signMaterialCache.has(key)) return signMaterialCache.get(key);

  const p = resolvePreset(cleanTitle, kind);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  // Rich subtle gradient backdrop (avoids flat digital look under AgX)
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, p.bg);
  grad.addColorStop(1, p.bg2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 128);

  // Subtle brushed texture bands
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  ctx.fillRect(0, 0, 512, 46);

  // Classic double-line Hanoi signboard framing
  ctx.strokeStyle = p.border;
  ctx.lineWidth = 4;
  ctx.strokeRect(5, 5, 502, 118);
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(11, 11, 490, 106);
  ctx.globalAlpha = 1;

  // Decorative corner pips for food/heritage/hotel signs
  if (kind === 'food' || kind === 'heritage' || kind === 'hotel') {
    ctx.fillStyle = p.accent;
    for (const [cx, cy] of [[18, 18], [494, 18], [18, 110], [494, 110]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Primary venue title with subtle crisp drop shadow
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = p.font;
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.fillText(cleanTitle, 258, 52, 466);
  ctx.fillStyle = p.fg;
  ctx.fillText(cleanTitle, 256, 50, 466);

  // Authentic address / Vietnamese category subtitle
  const subtitle = cleanSub || p.defaultSub;
  ctx.font = p.subFont;
  ctx.fillStyle = p.accent;
  ctx.fillText(subtitle, 256, 95, 456);

  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new T.MeshStandardMaterial({ map: tex, roughness: 0.56, metalness: 0.06 });
  signMaterialCache.set(key, mat);
  return mat;
}

// Compact projecting vertical blade sign (biển vẫy phố cổ Hà Nội)
export function getHanoiBladeSignMaterial(name, kind = 'shop') {
  const shortTitle = (name || 'HÀ NỘI').split(/[·\-–,]/)[0].trim().slice(0, 14).toUpperCase();
  const key = `${shortTitle}|${kind}`;
  if (bladeMaterialCache.has(key)) return bladeMaterialCache.get(key);

  const p = resolvePreset(shortTitle, kind);
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 192, 256);
  grad.addColorStop(0, p.bg);
  grad.addColorStop(1, p.bg2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 192, 256);
  ctx.strokeStyle = p.border;
  ctx.lineWidth = 6;
  ctx.strokeRect(7, 7, 178, 242);

  // Top emblem circle
  ctx.fillStyle = p.accent;
  ctx.beginPath();
  ctx.arc(96, 54, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.bg2;
  ctx.font = '700 26px "Be Vietnam Pro", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(p.badge, 96, 55);

  // Stacked crisp words
  const words = shortTitle.split(/\s+/).slice(0, 3);
  ctx.fillStyle = p.fg;
  ctx.font = '800 30px "Roboto Condensed Variable", "Be Vietnam Pro", Arial, sans-serif';
  const startY = words.length === 1 ? 156 : words.length === 2 ? 136 : 120;
  words.forEach((w, i) => {
    ctx.fillText(w, 96, startY + i * 38, 160);
  });

  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new T.MeshStandardMaterial({ map: tex, roughness: 0.52, metalness: 0.08 });
  bladeMaterialCache.set(key, mat);
  return mat;
}

// Illuminated Hanoi ground-floor shopfront showcase displays (like Ruhrside shop-goods.js!)
// Shared per category (6 lightweight 256x256 textures total — zero memory bloat!)
export function getShopWindowMaterial(kind = 'shop') {
  const cat = STYLE_PRESETS[kind] ? kind : 'shop';
  if (windowMaterialCache.has(cat)) return windowMaterialCache.get(cat);

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // Warm shadowed shop interior depth gradient
  const warmBg = ctx.createLinearGradient(0, 0, 0, 256);
  if (cat === 'cafe' || cat === 'food') {
    warmBg.addColorStop(0, '#3d2817');
    warmBg.addColorStop(0.55, '#6a4424');
    warmBg.addColorStop(1, '#2d1c10');
  } else if (cat === 'books') {
    warmBg.addColorStop(0, '#2a3038');
    warmBg.addColorStop(0.55, '#594b36');
    warmBg.addColorStop(1, '#23201b');
  } else if (cat === 'boutique' || cat === 'hotel') {
    warmBg.addColorStop(0, '#36322b');
    warmBg.addColorStop(0.55, '#73654d');
    warmBg.addColorStop(1, '#26231e');
  } else {
    warmBg.addColorStop(0, '#29383c');
    warmBg.addColorStop(0.55, '#4b5f63');
    warmBg.addColorStop(1, '#1e282b');
  }
  ctx.fillStyle = warmBg;
  ctx.fillRect(0, 0, 256, 256);

  // Warm interior pendant lamps glowing along top ceiling
  for (const lx of [56, 128, 200]) {
    const glow = ctx.createRadialGradient(lx, 42, 4, lx, 42, 54);
    glow.addColorStop(0, 'rgba(255, 224, 148, 0.72)');
    glow.addColorStop(1, 'rgba(255, 190, 95, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(lx - 54, 0, 108, 100);
    ctx.fillStyle = '#fff0be';
    ctx.beginPath();
    ctx.arc(lx, 42, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Category-specific interior shelf/counter silhouettes
  if (cat === 'books') {
    const spines = ['#b83d2e', '#2c5c8a', '#d9a442', '#356b48', '#8a4a6e', '#d6c6a2'];
    for (let row = 0; row < 3; row++) {
      const y = 96 + row * 48;
      ctx.fillStyle = '#332418';
      ctx.fillRect(16, y + 32, 224, 7);
      for (let x = 22; x < 230; x += 12) {
        ctx.fillStyle = spines[(x + row * 3) % spines.length];
        const bh = 22 + ((x * 7 + row * 11) % 10);
        ctx.fillRect(x, y + 32 - bh, 9, bh);
      }
    }
  } else if (cat === 'cafe' || cat === 'food') {
    // Serving counter + glowing glassware / warm pastry/phở counter
    ctx.fillStyle = '#291a10';
    ctx.fillRect(0, 168, 256, 88);
    ctx.fillStyle = '#9a7144';
    ctx.fillRect(0, 162, 256, 9);
    // Warm menu board on back wall
    ctx.fillStyle = '#1b1d1c';
    ctx.fillRect(68, 66, 120, 56);
    ctx.fillStyle = 'rgba(245, 228, 178, 0.55)';
    for (let i = 0; i < 4; i++) ctx.fillRect(80, 76 + i * 10, 96 - (i % 2) * 24, 3);
  } else if (cat === 'boutique' || cat === 'hotel') {
    // Lit showcase arches & draped silk/garment display silhouettes
    for (const bx of [64, 192]) {
      ctx.fillStyle = 'rgba(248, 232, 196, 0.25)';
      ctx.fillRect(bx - 36, 84, 72, 140);
      ctx.fillStyle = '#262124';
      ctx.beginPath();
      ctx.arc(bx, 134, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(bx - 20, 152, 40, 64);
    }
  } else {
    // Crisp interior glass shelves & retail counter
    for (let row = 0; row < 3; row++) {
      ctx.fillStyle = 'rgba(230, 240, 242, 0.22)';
      ctx.fillRect(18, 92 + row * 46, 220, 6);
    }
  }

  // Diagonal cool sky glass reflection sheen over the storefront glass
  const refl = ctx.createLinearGradient(0, 0, 256, 256);
  refl.addColorStop(0, 'rgba(185, 212, 225, 0.24)');
  refl.addColorStop(0.35, 'rgba(185, 212, 225, 0.04)');
  refl.addColorStop(0.55, 'rgba(220, 236, 245, 0.16)');
  refl.addColorStop(1, 'rgba(20, 30, 35, 0.18)');
  ctx.fillStyle = refl;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new T.MeshStandardMaterial({
    map: tex,
    roughness: 0.24,
    metalness: 0.18,
    emissive: new T.Color(0x3a2a16),
    emissiveMap: tex,
    emissiveIntensity: 0.35,
  });
  windowMaterialCache.set(cat, mat);
  return mat;
}
