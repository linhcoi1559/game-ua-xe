# Run from the project root on a 1920x1080 Windows desktop.
param([switch]$NightOnly,[switch]$ShotsOnly,[switch]$DriveOnly,[switch]$SunOnly)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
function Invoke-AvenueCapture($Version,$Name,$Spot,$Weather,[switch]$Drive) {
    $exe = Join-Path $PWD "release-native/VongPhoHaNoi-Avenue$Version.exe"
    $flags = if($Drive){@('--','--benchmark','--drive-test','--repeat-drive')}else{@('--audio-driver','Dummy','--fixed-fps','60','--')}
    $log = Join-Path $PWD "$Name.log"
    $image = Join-Path $PWD "$Name.png"
    $start = Get-Date
    & $exe --fullscreen --resolution 1920x1080 --log-file $log @flags "--spot=$Spot" "--weather=$Weather" "--smoke-screenshot=$image" | Out-Null
    if($LASTEXITCODE -ne 0 -or (Select-String -Path $log -Pattern 'ERROR:') -or !(Select-String -Path $log -Pattern 'SMOKE_OK') -or (Get-Item $image).LastWriteTime -lt $start){throw "Failed $Name. Check $log"}
    $shot = [Drawing.Image]::FromFile($image)
    try {
        $pad = if($Drive){0}else{2}
        if($shot.Width -ne (1920-$pad) -or $shot.Height -ne (1080-$pad)){throw "$Name captured at $($shot.Width)x$($shot.Height)"}
    } finally { $shot.Dispose() }
    Write-Output "$Name verified"
    if($Drive){ Get-Content $log | Select-String 'FPS limit|Average FPS|Frames above' | ForEach-Object { $_.Line } }
}
if($SunOnly){
    Invoke-AvenueCapture Aurora 'auroraEastRun' 0 0 -Drive
    Invoke-AvenueCapture Aurora 'auroraWestRun' 1 0 -Drive
    return
}
if($NightOnly){
    Invoke-AvenueCapture Aurora 'fullAuroraNightLake' 0 1 -Drive
    Invoke-AvenueCapture Aurora 'fullAuroraNightOpera' 2 1 -Drive
    return
}
if(!$DriveOnly){
foreach($version in 'Aurora'){
    $prefix = $version.ToLowerInvariant()
    Invoke-AvenueCapture $version "${prefix}Sun" 0 0
    Invoke-AvenueCapture $version "${prefix}West" 1 0
    Invoke-AvenueCapture $version "${prefix}B" 2 3
    Invoke-AvenueCapture $version "${prefix}Night" 0 1
    Invoke-AvenueCapture $version "${prefix}Cafe" 2 1
    Invoke-AvenueCapture $version "${prefix}Rain" 2 2
}
}
if($ShotsOnly){return}
foreach($mode in 1,2,0,3){
    $spot=if($mode -ge 2){2}else{0}
    Invoke-AvenueCapture Aurora "fullAurora$mode" $spot $mode -Drive
}
