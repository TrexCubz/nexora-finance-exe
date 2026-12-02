$ErrorActionPreference = 'Stop'
$installers = @(Get-ChildItem release -File -Filter 'NEXORA-Setup-*.exe')
if ($installers.Count -ne 1) { throw "Expected one NEXORA installer, found $($installers.Count)" }
$dir = Join-Path ([System.IO.Path]::GetTempPath()) ("NEXORA Smoke Install " + [Guid]::NewGuid().ToString('N'))
$install = Start-Process -FilePath $installers[0].FullName -ArgumentList "/S /D=$dir" -Wait -PassThru
if ($install.ExitCode -ne 0) { throw "Installer exited with $($install.ExitCode)" }
$exe = Join-Path $dir 'NEXORA.exe'
if (-not (Test-Path -LiteralPath $exe -PathType Leaf)) { throw 'Installed NEXORA.exe is missing' }
$env:NEXORA_SMOKE_OUTPUT = Join-Path (Get-Location) 'desktop-smoke'
node scripts/smoke-desktop.mjs "$exe"
if ($LASTEXITCODE -ne 0) { throw 'NEXORA installed application smoke failed' }
node scripts/validate-server.cjs (Join-Path $dir 'resources\server')
if ($LASTEXITCODE -ne 0) { throw 'Installed server bundle is incomplete' }
$startup = Join-Path $env:NEXORA_SMOKE_OUTPUT 'nexora-smoke-profile\startup.log'
if ((Test-Path $startup) -and (Select-String -Path $startup -Pattern 'MODULE_NOT_FOUND|Cannot find module|exited unexpectedly' -Quiet)) { throw 'startup.log contains a module or service failure' }
$hash = (Get-FileHash $installers[0].FullName -Algorithm SHA256).Hash.ToLowerInvariant()
"$hash  $($installers[0].Name)" | Set-Content release/SHA256SUMS.txt -Encoding ascii
