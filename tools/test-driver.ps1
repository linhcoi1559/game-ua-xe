$ErrorActionPreference='Stop'
function Invoke-DriverCapture($name,$mode,$weather,$vehicle=0,$extra='--still',$spot=0) { $flags=if($extra -eq '--drive-test'){@('--','--benchmark','--repeat-drive')}else{@('--audio-driver','Dummy','--fixed-fps','60','--')};
& ./release-native/VongPhoHaNoi-PC-Native-v1.0.2.exe --fullscreen --resolution 1920x1080 --log-file "$pwd/$name.log" @flags "--spot=$spot" "--view=$mode" "--vehicle=$vehicle" "--weather=$weather" "--smoke-screenshot=$pwd/$name.png" $extra|Out-Null;
if($LASTEXITCODE -ne 0 -or !(Select-String "$name.log" -Pattern 'SMOKE_OK') -or !(Select-String "$name.log" -Pattern "MIRROR updates=\d+ vehicle=$vehicle view=$mode") -or (Select-String "$name.log" -Pattern 'ERROR:')){Get-Content "$name.log" -Tail 10;throw $name};
"$name OK";
Select-String "$name.log" -Pattern 'Average FPS|FPS limit|MIRROR'|ForEach-Object {$_.Line}};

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
