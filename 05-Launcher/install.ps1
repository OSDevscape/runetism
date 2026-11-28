# Runetism installer (Windows 10/11). Installs to %LOCALAPPDATA%\Runetism, makes Desktop + Start menu shortcuts.
# Safe to run again: it updates the game files and keeps your saves (data\ folder).
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path          # ...\05-Launcher
$src  = Split-Path -Parent $here                                  # the unzipped game folder
$dest = Join-Path $env:LOCALAPPDATA 'Runetism'

function Fail($m) { Write-Host "`n$m`n" -ForegroundColor Red; exit 1 }
if (-not (Test-Path (Join-Path $src '03-Game_Servers\proto-server\package.json'))) { Fail "Run this from the unzipped Runetism folder (05-Launcher\Install-Runetism.bat)." }

# --- Node.js 20+
$node = Get-Command node -ErrorAction SilentlyContinue
$ok = $false
if ($node) { try { $ok = ([int](((& node -v) -replace '^v(\d+).*', '$1')) -ge 20) } catch {} }
if (-not $ok) {
  Write-Host 'Runetism needs Node.js 20 or newer (free).' -ForegroundColor Yellow
  if (Get-Command winget -ErrorAction SilentlyContinue) {
    $a = Read-Host 'Install it now with winget? (Y/n)'
    if ($a -eq '' -or $a -match '^[Yy]') { winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements; Fail 'Node.js installed. Close this window and run Install-Runetism.bat once more.' }
  }
  Fail 'Please install Node.js LTS from https://nodejs.org and run this installer again.'
}

Write-Host "Installing to $dest ..."
New-Item -ItemType Directory -Force $dest, "$dest\data\saves" | Out-Null
$rc = @('/E', '/NFL', '/NDL', '/NJH', '/NJS', '/NP', '/XD', '.git', 'saves', '_update', 'release', 'android', '/XF', '.env', '*.zip')
if (Test-Path "$dest\app") { Remove-Item "$dest\app" -Recurse -Force }
robocopy $src "$dest\app" @rc | Out-Null
if ($LASTEXITCODE -ge 8) { Fail 'Copying the game files failed.' }
robocopy "$here" "$dest\launcher" /E /NFL /NDL /NJH /NJS /NP /XD test | Out-Null
if ($LASTEXITCODE -ge 8) { Fail 'Copying the launcher failed.' }
if (-not (Test-Path "$dest\launcher.config.json")) { Copy-Item "$here\launcher.config.json" "$dest\launcher.config.json" }
if (-not (Test-Path "$dest\data\.env")) { Copy-Item "$src\03-Game_Servers\proto-server\.env.example" "$dest\data\.env" -ErrorAction SilentlyContinue }

# --- game libraries (only if the package did not bring them)
if (-not (Test-Path "$dest\app\03-Game_Servers\proto-server\node_modules\ws")) {
  Write-Host 'Installing game libraries (needs internet, one time) ...'
  Push-Location "$dest\app\03-Game_Servers\proto-server"; npm install --omit=dev --no-audit --no-fund; Pop-Location
}

# --- shortcuts (hidden console: Runetism.vbs starts the launcher)
$ws = New-Object -ComObject WScript.Shell
$icon = "$dest\launcher\runetism.ico"
foreach ($dir in @([Environment]::GetFolderPath('Desktop'), (Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'))) {
  $s = $ws.CreateShortcut((Join-Path $dir 'Runetism.lnk'))
  $s.TargetPath = "$env:WINDIR\System32\wscript.exe"; $s.Arguments = "`"$dest\launcher\Runetism.vbs`""; $s.WorkingDirectory = $dest; $s.Description = 'Play Runetism'
  if (Test-Path $icon) { $s.IconLocation = $icon }; $s.Save()
}
# uninstall entry point
Copy-Item "$here\Uninstall-Runetism.bat" "$dest\Uninstall-Runetism.bat" -ErrorAction SilentlyContinue

Write-Host "`nDone! Use the Runetism shortcut on your Desktop." -ForegroundColor Green
Write-Host "Your saves live in $dest\data\saves (updates never touch them)."
Start-Process wscript.exe "`"$dest\launcher\Runetism.vbs`""
