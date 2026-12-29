@echo off
title Vong Pho - Ha Noi (Ban Web Local Server)
set "DIST=%~dp0web-edition\dist"
if not exist "%DIST%\index.html" (
  echo Khong tim thay web-edition\dist\index.html!
  pause
  exit /b 1
)
echo Dang khoi dong may chu cuc bo cho Vong Pho - Ha Noi (Ban Web)...
echo Giu cua so nay mo khi choi, dong cua so nay de tat server.
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$root = Resolve-Path '%DIST%'; " ^
  "$port = 4179; " ^
  "$listener = New-Object System.Net.HttpListener; " ^
  "$listener.Prefixes.Add('http://127.0.0.1:' + $port + '/'); " ^
  "$listener.Start(); " ^
  "$url = 'http://127.0.0.1:' + $port + '/'; " ^
  "Start-Process $url; " ^
  "$mime = @{'.html'='text/html; charset=utf-8';'.js'='application/javascript; charset=utf-8';'.css'='text/css; charset=utf-8';'.json'='application/json';'.webmanifest'='application/manifest+json';'.svg'='image/svg+xml';'.png'='image/png';'.jpg'='image/jpeg';'.webp'='image/webp';'.ico'='image/x-icon';'.woff'='font/woff';'.woff2'='font/woff2';'.bin'='application/octet-stream';'.car'='application/octet-stream';'.glb'='model/gltf-binary'}; " ^
  "Write-Host ('Dang chay tai ' + $url + ' - Nhan Ctrl+C hoac dong cua so de thoat.'); " ^
  "while ($listener.IsListening) { " ^
  "  $ctx = $listener.GetContext(); " ^
  "  $rel = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath.TrimStart('/')); " ^
  "  if ([string]::IsNullOrEmpty($rel)) { $rel = 'index.html' }; " ^
  "  $file = Join-Path $root ($rel -replace '/', '\'); " ^
  "  if ((Test-Path $file -PathType Leaf)) { " ^
  "    $ext = [IO.Path]::GetExtension($file).ToLower(); " ^
  "    $ctx.Response.ContentType = if ($mime.ContainsKey($ext)) { $mime[$ext] } else { 'application/octet-stream' }; " ^
  "    $bytes = [IO.File]::ReadAllBytes($file); " ^
  "    $ctx.Response.ContentLength64 = $bytes.Length; " ^
  "    $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length); " ^
  "  } else { $ctx.Response.StatusCode = 404 }; " ^
  "  $ctx.Response.OutputStream.Close(); " ^
  "}"
