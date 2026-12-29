// Career progression, Garage upgrades, custom license plate & Missions store.
// Persists automatically to disk (%APPDATA%\VongPho-HaNoi\save.json) in the
// Electron PC app, with seamless localStorage fallback on the Web.

const SAVE_KEY = 'vongpho.career.v1';

export const UPGRADE_DEFS = [
  { key: 'engine', label: 'Động cơ & Hút khí', desc: '+7% công suất / cấp', max: 5, baseCost: 22 },
  { key: 'turbo', label: 'Tăng áp Turbo & Nitro', desc: '+8% lực đẩy & nạp Nitro / cấp', max: 5, baseCost: 26 },
  { key: 'brakes', label: 'Phanh gốm Carbon', desc: '+8% lực phanh ABS / cấp', max: 5, baseCost: 18 },
  { key: 'tires', label: 'Lốp bán trơn thể thao', desc: '+4% độ bám đường / cấp', max: 5, baseCost: 24 },
];

export const CAR_SHOP = [
  { id: 0, name: 'Corsa 6S', price: 0, tag: 'Xe khởi đầu · Cân bằng' },
  { id: 2, name: 'Strale 82', price: 95, tag: 'Nhẹ · Cổ điển phố cổ' },
  { id: 1, name: 'Falco R', price: 240, tag: 'Siêu xe V10 · Tốc độ đỉnh' },
];

export const MISSIONS = [
  { id: 'hoguom_cruise', title: 'Dạo quanh Hồ Gươm', desc: 'Lái tích lũy 1,50 km quanh phố', target: 1.5, unit: 'km', reward: 30 },
  { id: 'hoguom_record', title: 'Kỷ lục Hoàn Kiếm', desc: 'Hoàn thành vòng Tính giờ Hồ Gươm dưới 75 giây', target: 1, unit: 'lần', reward: 60 },
  { id: 'ai_winner', title: 'Vua đường phố', desc: 'Về nhất hạng 1/4 ở chế độ Đua AI', target: 1, unit: 'lần', reward: 80 },
  { id: 'speed_trap', title: 'Thần tốc Đường thử', desc: 'Đạt tốc độ 450+ km/h tại Đường thử 10 km', target: 450, unit: 'km/h', reward: 70 },
  { id: 'tuner', title: 'Thợ độ Phố Cổ', desc: 'Nâng cấp ít nhất 3 cấp trong Garage', target: 3, unit: 'cấp', reward: 40 },
  { id: 'westlake_lap', title: 'Chinh phục Hồ Tây', desc: 'Hoàn thành 1 vòng Tuyến Thanh Niên – Hồ Tây', target: 1, unit: 'vòng', reward: 90 },
];

function defaultTuning() {
  return { engine: 0, turbo: 0, brakes: 0, tires: 0 };
}

export function createDefaultSave() {
  return {
    credits: 150, // millions VNĐ
    ownedCars: [0],
    selectedCar: 0,
    plate: '30A-888.88',
    tuning: {
      0: defaultTuning(),
      1: defaultTuning(),
      2: defaultTuning(),
    },
    stats: {
      totalKm: 0,
      bestSpeed: 0,
      bestHoGuomLap: 0,
      bestWestLakeLap: 0,
      aiWins: 0,
      westLakeLaps: 0,
    },
    claimedMissions: [],
  };
}

export function upgradeCost(def, currentLevel) {
  if (currentLevel >= def.max) return Infinity;
  return Math.round(def.baseCost * (1 + currentLevel * 0.65));
}

export function tuningMultipliers(save, carId) {
  const t = save?.tuning?.[carId] || defaultTuning();
  return {
    powerScale: 1 + (t.engine || 0) * 0.07,
    boostScale: 1 + (t.turbo || 0) * 0.08,
    brakeScale: 1 + (t.brakes || 0) * 0.08,
    gripScale: 1 + (t.tires || 0) * 0.04,
  };
}

export function totalUpgradesCount(save) {
  let sum = 0;
  for (const id of [0, 1, 2]) {
    const t = save?.tuning?.[id];
    if (!t) continue;
    sum += (t.engine || 0) + (t.turbo || 0) + (t.brakes || 0) + (t.tires || 0);
  }
  return sum;
}

export function missionProgress(save, mission) {
  const st = save.stats || {};
  switch (mission.id) {
    case 'hoguom_cruise': return Math.min(mission.target, +(st.totalKm || 0).toFixed(2));
    case 'hoguom_record': return st.bestHoGuomLap > 0 && st.bestHoGuomLap < 75 ? 1 : 0;
    case 'ai_winner': return st.aiWins > 0 ? 1 : 0;
    case 'speed_trap': return Math.min(mission.target, Math.round(st.bestSpeed || 0));
    case 'tuner': return Math.min(mission.target, totalUpgradesCount(save));
    case 'westlake_lap': return st.westLakeLaps > 0 ? 1 : 0;
    default: return 0;
  }
}

export function evaluateMissions(save) {
  const newlyCompleted = [];
  save.claimedMissions ??= [];
  for (const m of MISSIONS) {
    if (save.claimedMissions.includes(m.id)) continue;
    if (missionProgress(save, m) >= m.target) {
      save.claimedMissions.push(m.id);
      save.credits = (save.credits || 0) + m.reward;
      newlyCompleted.push(m);
    }
  }
  return newlyCompleted;
}

export async function loadCareerSave() {
  let raw = null;
  if (globalThis.window?.vongPhoDesktop?.readSave) {
    raw = await globalThis.window.vongPhoDesktop.readSave().catch(() => null);
  }
  if (!raw) {
    try {
      const txt = globalThis.localStorage?.getItem(SAVE_KEY);
      if (txt) raw = JSON.parse(txt);
    } catch { /* ignore */ }
  }
  const base = createDefaultSave();
  if (!raw || typeof raw !== 'object') return base;
  return {
    ...base,
    ...raw,
    tuning: { ...base.tuning, ...(raw.tuning || {}) },
    stats: { ...base.stats, ...(raw.stats || {}) },
    ownedCars: Array.isArray(raw.ownedCars) && raw.ownedCars.length ? raw.ownedCars : [0],
    claimedMissions: Array.isArray(raw.claimedMissions) ? raw.claimedMissions : [],
  };
}

export async function persistCareerSave(save) {
  try {
    globalThis.localStorage?.setItem(SAVE_KEY, JSON.stringify(save));
  } catch { /* ignore */ }
  if (globalThis.window?.vongPhoDesktop?.writeSave) {
    await globalThis.window.vongPhoDesktop.writeSave(save).catch(() => false);
  }
}

export function formatVND(millions) {
  return `${Math.round(millions).toLocaleString('vi-VN')} Tr VNĐ`;
}
