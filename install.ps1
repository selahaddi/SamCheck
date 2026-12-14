#Requires -Version 5.1
$ErrorActionPreference = 'Stop'

$RepoUrl = 'https://github.com/selahaddi/SamCheck.git'
$ZipUrl = 'https://github.com/selahaddi/SamCheck/archive/refs/heads/main.zip'
$NodeVersion = 'v20.18.1'
$SamCheckHome = if ($env:SAMCHECK_HOME) { $env:SAMCHECK_HOME } else { Join-Path $env:USERPROFILE '.samcheck' }
$AppDir = Join-Path $SamCheckHome 'app'
$NodeDir = Join-Path $SamCheckHome 'node'
$PtDir = Join-Path $SamCheckHome 'platform-tools'
$BinDir = Join-Path $SamCheckHome 'bin'

Write-Host '========================================================' -ForegroundColor Cyan
Write-Host '  SamCheck — Windows Sıfırdan Otomatik Kurulum' -ForegroundColor Cyan
Write-Host '========================================================' -ForegroundColor Cyan
Write-Host 'Git, Node.js, npm ve Google ADB otomatik kontrol edilip'
Write-Host 'eksik olanlar kendiliğinden kurulacaktır.'
Write-Host ''

New-Item -ItemType Directory -Force -Path $SamCheckHome, $BinDir | Out-Null

# Prepend portable directories to current session PATH
if (Test-Path $NodeDir) { $env:Path = "$NodeDir;$env:Path" }
if (Test-Path $PtDir) { $env:Path = "$PtDir;$env:Path" }

# 1. Ensure Git (winget if available; falls back to direct ZIP if unavailable)
Write-Host '[1/5] Git kontrol ediliyor...' -ForegroundColor Yellow
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    if (Get-Command winget -ErrorAction SilentlyContinue) {
        Write-Host '      Git bulunamadı, winget ile kuruluyor...'
        winget install -e --id Git.Git --accept-package-agreements --accept-source-agreements --silent | Out-Null
        $gitBin = 'C:\Program Files\Git\cmd'
        if (Test-Path $gitBin) { $env:Path = "$gitBin;$env:Path" }
    } else {
        Write-Host '      Git yok — SamCheck doğrudan ZIP arşivi olarak indirilecek.'
    }
} else {
    Write-Host '      Git zaten kurulu.' -ForegroundColor Green
}

# 2. Ensure Node.js >= 18 & npm (portable official Node 20 LTS — zero admin prompt needed)
Write-Host '[2/5] Node.js ve npm kontrol ediliyor...' -ForegroundColor Yellow
$needNode = $true
if ((Get-Command node -ErrorAction SilentlyContinue) -and (Get-Command npm -ErrorAction SilentlyContinue)) {
    $nodeVerRaw = (& node -v).TrimStart('v')
    $nodeMajor = [int]($nodeVerRaw.Split('.')[0])
    if ($nodeMajor -ge 18) {
        $needNode = $false
        Write-Host "      Node.js v$nodeVerRaw ve npm hazır." -ForegroundColor Green
    }
}

if ($needNode) {
    $arch = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'arm64' } else { 'x64' }
    $nodeZipName = "node-$NodeVersion-win-$arch.zip"
    $nodeUrl = "https://nodejs.org/dist/$NodeVersion/$nodeZipName"
    $tmpNodeZip = Join-Path $SamCheckHome $nodeZipName

    Write-Host "      Node.js $NodeVersion ($arch) indiriliyor..."
    Invoke-WebRequest -Uri $nodeUrl -OutFile $tmpNodeZip -UseBasicParsing
    if (Test-Path $NodeDir) { Remove-Item -Recurse -Force $NodeDir }
    $extractTmp = Join-Path $SamCheckHome 'node_tmp'
    if (Test-Path $extractTmp) { Remove-Item -Recurse -Force $extractTmp }
    Expand-Archive -Path $tmpNodeZip -DestinationPath $extractTmp -Force
    $innerNode = Get-ChildItem -Path $extractTmp -Directory | Select-Object -First 1
    Move-Item -Path $innerNode.FullName -Destination $NodeDir
    Remove-Item -Recurse -Force $extractTmp, $tmpNodeZip
    $env:Path = "$NodeDir;$env:Path"
    Write-Host "      Node.js $(& node -v) ve npm kuruldu." -ForegroundColor Green
}

# 3. Ensure Google Official ADB (platform-tools-latest-windows.zip)
Write-Host '[3/5] Android ADB (platform-tools) kontrol ediliyor...' -ForegroundColor Yellow
if (-not (Get-Command adb -ErrorAction SilentlyContinue)) {
    $ptUrl = 'https://dl.google.com/android/repository/platform-tools-latest-windows.zip'
    $tmpPtZip = Join-Path $SamCheckHome 'platform-tools.zip'
    Write-Host '      Google Resmi Android ADB indiriliyor...'
    Invoke-WebRequest -Uri $ptUrl -OutFile $tmpPtZip -UseBasicParsing
    if (Test-Path $PtDir) { Remove-Item -Recurse -Force $PtDir }
    Expand-Archive -Path $tmpPtZip -DestinationPath $SamCheckHome -Force
    Remove-Item -Force $tmpPtZip
    $env:Path = "$PtDir;$env:Path"
    Write-Host "      ADB kuruldu: $PtDir\adb.exe" -ForegroundColor Green
} else {
    Write-Host '      ADB zaten kurulu.' -ForegroundColor Green
}

# 4. Download / Update SamCheck & Build
Write-Host '[4/5] SamCheck indiriliyor ve hazırlanıyor...' -ForegroundColor Yellow
$needBuild = $false
if (Get-Command git -ErrorAction SilentlyContinue) {
    if (-not (Test-Path (Join-Path $AppDir '.git'))) {
        if (Test-Path $AppDir) { Remove-Item -Recurse -Force $AppDir }
        & git clone --depth 1 $RepoUrl $AppDir
        $needBuild = $true
    } else {
        Push-Location $AppDir
        $oldRev = (& git rev-parse HEAD)
        & git pull --ff-only origin main 2>$null | Out-Null
        $newRev = (& git rev-parse HEAD)
        Pop-Location
        if (($oldRev -ne $newRev) -or (-not (Test-Path (Join-Path $AppDir 'node_modules'))) -or (-not (Test-Path (Join-Path $AppDir 'dist-electron\electron\main.js')))) {
            $needBuild = $true
        }
    }
} else {
    $tmpSrcZip = Join-Path $SamCheckHome 'samcheck-main.zip'
    Invoke-WebRequest -Uri $ZipUrl -OutFile $tmpSrcZip -UseBasicParsing
    if (Test-Path $AppDir) { Remove-Item -Recurse -Force $AppDir }
    $srcTmp = Join-Path $SamCheckHome 'src_tmp'
    if (Test-Path $srcTmp) { Remove-Item -Recurse -Force $srcTmp }
    Expand-Archive -Path $tmpSrcZip -DestinationPath $srcTmp -Force
    $innerApp = Get-ChildItem -Path $srcTmp -Directory | Select-Object -First 1
    Move-Item -Path $innerApp.FullName -Destination $AppDir
    Remove-Item -Recurse -Force $srcTmp, $tmpSrcZip
    $needBuild = $true
}

if ($needBuild) {
    Write-Host '      Bağımlılıklar kuruluyor ve uygulama derleniyor (ilk sefer ~40 sn)...'
    Push-Location $AppDir
    & npm install --no-audit --no-fund
    & npm run build
    Pop-Location
} else {
    Write-Host '      SamCheck zaten güncel.' -ForegroundColor Green
}

# 5. Create permanent `samcheck` CLI wrapper, User PATH entry & Desktop Shortcut
Write-Host '[5/5] Masaüstü kısayolu ve terminal komutu oluşturuluyor...' -ForegroundColor Yellow
$cmdPath = Join-Path $BinDir 'samcheck.cmd'
$cmdContent = @"
@echo off
set "PATH=$NodeDir;$PtDir;%PATH%"
node "$AppDir\bin\samcheck.js" %*
"@
Set-Content -Path $cmdPath -Value $cmdContent -Encoding ASCII

# Add BinDir to User PATH if not already present
$userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
if ($null -eq $userPath) { $userPath = '' }
if ($userPath -notlike "*$BinDir*") {
    [Environment]::SetEnvironmentVariable('Path', "$BinDir;$userPath", 'User')
}

# Create Desktop Shortcut (SamCheck.lnk)
try {
    $desktop = [Environment]::GetFolderPath('Desktop')
    $shortcutPath = Join-Path $desktop 'SamCheck.lnk'
    $ws = New-Object -ComObject WScript.Shell
    $sc = $ws.CreateShortcut($shortcutPath)
    $sc.TargetPath = $cmdPath
    $sc.WorkingDirectory = $AppDir
    $sc.Description = 'SamCheck — Samsung İkinci El Cihaz Ekspertiz Uygulaması'
    $sc.Save()
    Write-Host "      Masaüstü kısayolu oluşturuldu: $shortcutPath" -ForegroundColor Green
} catch {
    # Non-fatal
}

Write-Host ''
Write-Host 'Kurulum tamamlandı! Bundan sonra Masaüstündeki SamCheck simgesine' -ForegroundColor Green
Write-Host 'tıklayabilir veya terminalden doğrudan "samcheck" yazabilirsiniz.' -ForegroundColor Green
Write-Host 'SamCheck şimdi başlatılıyor...' -ForegroundColor Cyan

& $cmdPath
