import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const distDir = path.join(root, 'dist');
const releaseDir = path.join(root, 'release');
const winDir = path.join(releaseDir, 'VongPho-HaNoi-Windows');
const winGameDir = path.join(winDir, 'game');
const webZip = path.join(releaseDir, 'VongPho-HaNoi-Web.zip');
const winZip = path.join(releaseDir, 'VongPho-HaNoi-Windows-Portable.zip');

if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  throw new Error('Missing dist/index.html — run `npm run build` first.');
}

function copyRecursive(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const from = path.join(src, entry.name);
    const to = path.join(dst, entry.name);
    if (entry.isDirectory()) copyRecursive(from, to);
    else fs.copyFileSync(from, to);
  }
}

fs.rmSync(releaseDir, { recursive: true, force: true });
fs.mkdirSync(winGameDir, { recursive: true });

// 1. Copy production web build into Windows Portable package
copyRecursive(distDir, winGameDir);

// 2. Compile native Windows GUI launcher executable (VongPho-HaNoi.exe) using built-in .NET csc.exe
const csc = 'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe';
const exeOut = path.join(winDir, 'VongPho-HaNoi.exe');
if (fs.existsSync(csc)) {
  const icoPath = path.join(root, 'public', 'favicon.ico');
  const args = [
    '/nologo',
    '/target:winexe',
    '/optimize+',
    `/out:${exeOut}`,
    '/r:System.Windows.Forms.dll',
    ...(fs.existsSync(icoPath) ? [`/win32icon:${icoPath}`] : []),
    path.join(root, 'tools', 'launcher.cs'),
  ];
  execFileSync(csc, args, { stdio: 'inherit' });
  console.log('Compiled native launcher:', exeOut);

  // Self-test compiled executable's embedded HTTP server & game assets!
  execFileSync(exeOut, ['--self-test'], { stdio: 'inherit', timeout: 15000 });
  console.log('Verified VongPho-HaNoi.exe --self-test PASSED (HTTP 200 on core assets)');
} else {
  console.warn('csc.exe not found; skipped Windows .exe compilation.');
}

// 3. Add concise Vietnamese player README inside Windows Portable package
fs.writeFileSync(
  path.join(winDir, 'HUONG-DAN.txt'),
  [
    'VÒNG PHỐ — HÀ NỘI (Bản Windows Portable)',
    '========================================',
    '',
    'CÁCH CHƠI:',
    '1. Giải nén toàn bộ thư mục này ra ổ đĩa (không chạy trực tiếp bên trong file .zip).',
    '2. Nhấp đúp vào file "VongPho-HaNoi.exe" để mở cửa sổ game toàn màn hình.',
    '   (Không cần cài Node.js, không cần kết nối Internet sau khi tải về!)',
    '',
    'ĐIỀU KHIỂN:',
    '- W / S (hoặc ↑ / ↓) : Ga / Phanh & Số lùi (dừng hẳn rồi nhấn giữ S)',
    '- A / D (hoặc ← / →) : Đánh lái',
    '- SPACE               : Phanh 4 bánh ABS',
    '- SHIFT               : Nitro (N₂O)',
    '- C                   : Đổi 5 góc camera (gồm ghế lái Cockpit)',
    '- Q / E / B           : Nhìn trái / phải / sau',
    '- Z / X               : Về số / Lên số (khi bật Hộp số tay)',
    '- T                   : Đổi thời tiết (Ban ngày / Hoàng hôn / Trời mưa / Đêm phố)',
    '- P                   : Chế độ chụp ảnh siêu thực 24 mẫu Bokeh (lưu PNG)',
    '- R                   : Về vạch xuất phát',
    '- M                   : Bật / tắt âm thanh',
    '- ESC                 : Mở menu cài đặt (chọn xe, sơn, đồ họa, giới hạn tốc độ)',
    '',
    'YÊU CẦU HỆ THỐNG:',
    '- Windows 10 / 11 (có sẵn Microsoft Edge hoặc Google Chrome, hỗ trợ WebGL 2).',
    '- Dữ liệu cài đặt & kỷ lục vòng đua tự lưu tại %LOCALAPPDATA%\\VongPho-HaNoi.',
    '',
  ].join('\r\n'),
  'utf8',
);

// 4. Build POSIX-compatible (forward-slash `/`) zip archives via .NET ZipArchive
//    so Web.zip unzips cleanly on Linux hosts (itch.io, Cloudflare Pages, Netlify) & macOS/Windows!
const createPosixZip = (srcDir, dstZip, prefix = '') => {
  if (fs.existsSync(dstZip)) fs.rmSync(dstZip, { force: true });
  const esc = (s) => s.replace(/'/g, "''");
  const ps = `
Add-Type -AssemblyName System.IO.Compression;
Add-Type -AssemblyName System.IO.Compression.FileSystem;
$root = (Resolve-Path '${esc(srcDir)}').Path.TrimEnd('\\');
$zip = [System.IO.Compression.ZipFile]::Open('${esc(dstZip)}', [System.IO.Compression.ZipArchiveMode]::Create);
try {
  foreach ($f in Get-ChildItem -Path $root -Recurse -File) {
    $rel = $f.FullName.Substring($root.Length + 1).Replace('\\', '/');
    $entry = if ('${esc(prefix)}' -ne '') { '${esc(prefix)}/' + $rel } else { $rel };
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $f.FullName, $entry, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null;
  }
} finally {
  $zip.Dispose();
}
`.trim();
  execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], { stdio: 'inherit' });
};

createPosixZip(distDir, webZip, '');
createPosixZip(winDir, winZip, 'VongPho-HaNoi-Windows');

const mb = (p) => (fs.statSync(p).size / (1024 * 1024)).toFixed(2) + ' MB';
console.log('\n=== PACKAGING COMPLETE ===');
console.log('1. Web / itch.io / Hosting Zip :', webZip, `(${mb(webZip)})`);
console.log('2. Windows Portable Folder     :', winDir);
console.log('3. Windows Portable Zip (.exe) :', winZip, `(${mb(winZip)})`);
