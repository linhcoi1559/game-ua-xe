import fs from 'node:fs';
import zlib from 'node:zlib';

// Pure-Node PNG icon generator (zero external dependencies) for PWA icons (192x192, 512x512).
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crcBuf]);
}

function renderIconPng(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const s = size / 512;

  // Signed distance helpers in 512x512 design coordinates
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const sdRoundRect = (px, py, cx, cy, hw, hh, r) => {
    const dx = Math.abs(px - cx) - hw + r;
    const dy = Math.abs(py - cy) - hh + r;
    return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
  };

  for (let y = 0; y < size; y++) {
    const rowOff = y * (size * 4 + 1);
    raw[rowOff] = 0; // filter type None
    const py = (y + 0.5) / s;
    for (let x = 0; x < size; x++) {
      const px = (x + 0.5) / s;
      // Background dark emerald-charcoal gradient
      const t = clamp((px + py) / 1024, 0, 1);
      let r = 25 - t * 12;
      let g = 33 - t * 15;
      let b = 29 - t * 13;
      let a = 255;

      // Rounded-square subtle mask + golden inner frame
      const outer = sdRoundRect(px, py, 256, 256, 256, 256, 108);
      if (outer > 0.5) a = 0;
      else if (outer > -0.5) a = Math.round(255 * (0.5 - outer));

      const ring = Math.abs(sdRoundRect(px, py, 256, 256, 224, 224, 86)) - 5;
      if (ring < 1) {
        const k = clamp(1 - ring, 0, 1) * 0.42;
        r = r * (1 - k) + 235 * k;
        g = g * (1 - k) + 185 * k;
        b = b * (1 - k) + 84 * k;
      }

      // Slanted italic racing chevron bar ("I" / "V" left stroke)
      const slantX = px + (py - 256) * 0.165;
      const inLeftBar = py >= 142 && py <= 370 && slantX >= 106 && slantX <= 160;

      // Stylized bold "D / P" loop emblem matching Vòng Phố mark
      const loopCx = 276, loopCy = 256;
      const lx = slantX - loopCx, ly = py - loopCy;
      const inStem = py >= 142 && py <= 370 && slantX >= 198 && slantX <= 254;
      const distOuter = Math.hypot(Math.max(lx, 0) * 0.86, ly);
      const distInner = Math.hypot(Math.max(lx + 4, 0) * 0.92, ly);
      const inOuterArc = lx >= -22 && py >= 142 && py <= 370 && distOuter <= 114;
      const inInnerHole = lx >= -20 && distInner <= 58;
      const inGold = inLeftBar || inStem || (inOuterArc && !inInnerHole);

      if (inGold) {
        const gt = clamp((py - 142) / 228, 0, 1);
        r = 247 - gt * 34;
        g = 212 - gt * 62;
        b = 122 - gt * 72;
      }

      // Vermilion accent dot (Cầu Thê Húc / racing apex)
      const dDot = Math.hypot(px - 386, py - 364) - 22;
      if (dDot < 1) {
        const k = clamp(1 - dDot, 0, 1);
        r = r * (1 - k) + 217 * k;
        g = g * (1 - k) + 66 * k;
        b = b * (1 - k) + 48 * k;
      }

      const off = rowOff + 1 + x * 4;
      raw[off] = clamp(Math.round(r), 0, 255);
      raw[off + 1] = clamp(Math.round(g), 0, 255);
      raw[off + 2] = clamp(Math.round(b), 0, 255);
      raw[off + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

fs.writeFileSync('public/icon-192.png', renderIconPng(192));
fs.writeFileSync('public/icon-512.png', renderIconPng(512));
console.log('Generated public/icon-192.png and public/icon-512.png');
