# Run from repository root. Cycle tests measure real frames including first rain.
param([switch]$RainOnly, [switch]$DayOnly, [switch]$NightOnly, [switch]$Split)
$ErrorActionPreference = 'Stop'
$exe = if ($Split) { './pc-native/play/VongPhoHaNoi.exe' } else { './release-native/VongPhoHaNoi-PC-Native-v1.0.13.exe' }

function Invoke-DriverCapture($name,$mode,$weather,$vehicle=0,$extra='--still',$spot=0) {
    $cycle = $extra -eq '--cycle-rain'
    $flags = if ($extra -notin @('--drive-test','--cycle-rain')) {
        @('--audio-driver','Dummy','--fixed-fps','60','--')
    } else {
        @('--','--benchmark','--repeat-drive','--drive-test')
    }
    if ($cycle -or $extra -like '--look_*' -or $extra -like '--steer_*') { $flags += $extra }
    $start = Get-Date
    $log = "$pwd/$name.log"
    $shot = "$pwd/$name.png"
    & $exe --fullscreen --resolution 1920x1080 --log-file $log @flags "--spot=$spot" "--view=$mode" "--vehicle=$vehicle" "--weather=$weather" "--smoke-screenshot=$shot" | Out-Null
    $exitCode = $LASTEXITCODE
    $lines = Get-Content -LiteralPath $log
    if ($exitCode -ne 0 -or ($lines -match 'ERROR:') -or !($lines -match 'SMOKE_OK') -or
        !($lines -match "MIRROR updates=\d+ vehicle=$vehicle view=$mode") -or (Get-Item $shot).LastWriteTime -lt $start) {
        throw "Check $log"
    }
    if ($cycle -and (@($lines -match '^Weather frame').Count -ne 5 -or !($lines -match 'Average FPS'))) {
        throw "Incomplete transition test in $log"
    }
    # A physics escape can leave only sky in view, invalidating the GPU sample.
    $summary = $lines -match '^SMOKE_OK ' | Select-Object -Last 1
    if ($summary -notmatch 'pos=\(([-.0-9]+), ([-.0-9]+), ([-.0-9]+)\)' -or
        [Math]::Abs([double]$Matches[2]) -gt 50 -or
        ($lines -match '^Frame \d+ ms [\d.]+ km/h (?:[6-9]\d{2}|\d{4,})(?:\.| )')) {
        throw "Invalid drive position or speed. Inspect $log before reporting FPS."
    }
    "$name OK"
    $lines -match 'Average FPS|FPS limit|MIRROR'
}

if ($DayOnly) {
    Invoke-DriverCapture dayEast 0 3 0 '--drive-test' 0
    Invoke-DriverCapture dayOpera 4 3 1 '--drive-test' 2
    Invoke-DriverCapture dayWest 0 3 2 '--drive-test' 1
    return
}
if ($NightOnly) {
    Invoke-DriverCapture nightEast 0 1 0 '--drive-test' 0
    Invoke-DriverCapture nightOpera 4 1 1 '--drive-test' 2
    Invoke-DriverCapture nightWest 0 1 2 '--drive-test' 1
    return
}
if ($RainOnly) {
    Invoke-DriverCapture rainCycleCab 4 3 2 '--cycle-rain' 2
    Invoke-DriverCapture rainCycleChase 0 3 0 '--cycle-rain' 0
    Invoke-DriverCapture rainContinuous 4 2 1 '--drive-test' 0
    return
}
Invoke-DriverCapture driveSun 4 0 0 '--drive-test'
Invoke-DriverCapture driveNight 4 1 1 '--drive-test'
Invoke-DriverCapture driveRain 4 2 2 '--drive-test' 2
Invoke-DriverCapture driveDay 4 3 0 '--drive-test' 2
Invoke-DriverCapture driverSun 4 0
Invoke-DriverCapture driverNight 4 1 1
Invoke-DriverCapture driverRain 4 2 2 '--still' 2
Invoke-DriverCapture driverRight 4 0 0 '--look_right'
Invoke-DriverCapture driverTurn 4 3 0 '--steer_right'
Invoke-DriverCapture driverBack 4 0 0 '--look_back'
Invoke-DriverCapture driveRainRepeat 4 2 2 '--drive-test' 2
Invoke-DriverCapture driveRainLake 4 2 0 '--drive-test' 0
