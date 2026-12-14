@echo off
cd /d "%~dp0"
title Pokayori - keep this window open
echo Starting Pokayori. Keep this window open while watching or reading.
start "" /b powershell.exe -NoProfile -Command "$url='http://127.0.0.1:3217/'; for($i=0;$i -lt 60;$i++){ Start-Sleep -Seconds 2; try { $page=Invoke-WebRequest -UseBasicParsing -Uri $url -TimeoutSec 45; if($page.Content -match 'Pokayori'){ Start-Process $url; exit } } catch {} }; Write-Host 'Could not verify Pokayori. Check the server messages above.'"
call npm.cmd run dev -- --hostname 127.0.0.1 --port 3217
pause
