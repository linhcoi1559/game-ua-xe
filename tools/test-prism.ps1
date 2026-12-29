# Run from the project root. Capture control frames from the unmodified Aurora build.
param([switch]$Baseline)
. ./tools/test-aurora.ps1 -ShotsOnly -DriveOnly
if($Baseline){
    Invoke-AvenueCapture Aurora preDuskDrive 0 0 -Drive
    Invoke-AvenueCapture Aurora preRainDrive 2 2 -Drive
    Invoke-AvenueCapture Aurora preRain 2 2
    Invoke-AvenueCapture Aurora preNight 0 1
    Invoke-AvenueCapture Aurora preDusk 0 0
    return
}
Invoke-AvenueCapture Prism prismDuskDrive 0 0 -Drive
Invoke-AvenueCapture Prism prismRainDrive 2 2 -Drive
Invoke-AvenueCapture Prism prismNightDrive 0 1 -Drive
Invoke-AvenueCapture Prism prismDayDrive 2 3 -Drive
Invoke-AvenueCapture Prism prismDuskRepeat 0 0 -Drive
Invoke-AvenueCapture Prism prismRainRepeat 2 2 -Drive
Invoke-AvenueCapture Prism prismRain 2 2
Invoke-AvenueCapture Prism prismNight 0 1
Invoke-AvenueCapture Prism prismDusk 0 0
