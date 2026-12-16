$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'

try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 -bor 3072
} catch {
    # Modern PowerShell already uses TLS 1.2/1.3
}

$RepoUrl = 'https://github.com/selahaddi/SamCheck.git'
$ZipUrl = 'https://github.com/selahaddi/SamCheck/archive/refs/heads/main.zip'
$NodeVersion = 'v22.12.0'
$SamCheckHome = if ($env:SAMCHECK_HOME) { $env:SAMCHECK_HOME } else { Join-Path $env:USERPROFILE '.samcheck' }
$AppDir = Join-Path $SamCheckHome 'app'
$NodeDir = Join-Path $SamCheckHome 'node'
$PtDir = Join-Path $SamCheckHome 'platform-tools'
$BinDir = Join-Path $SamCheckHome 'bin'

# Only stop SamCheck's OWN Electron (inside $AppDir); other Electron-based programs are left alone.
function Stop-SamCheckElectron {
    Get-Process -Name electron -ErrorAction SilentlyContinue |
        Where-Object { $_.Path -and $_.Path.StartsWith($AppDir, [System.StringComparison]::OrdinalIgnoreCase) } |
        Stop-Process -Force -ErrorAction SilentlyContinue
}

# Verifies a downloaded Node.js archive against the official SHASUMS256.txt of that release.
function Test-NodeArchiveHash([string]$ArchivePath, [string]$ArchiveName) {
    try {
        $sums = (Invoke-WebRequest -Uri "https://nodejs.org/dist/$NodeVersion/SHASUMS256.txt" -UseBasicParsing -ErrorAction Stop).Content
        $line = ($sums -split "`n") | Where-Object { $_ -match ("\s" + [regex]::Escape($ArchiveName) + "\s*$") } | Select-Object -First 1
        if (-not $line) { return $false }
        $expected = ($line -split '\s+')[0].Trim().ToLower()
        $actual = (Get-FileHash -Algorithm SHA256 -Path $ArchivePath).Hash.ToLower()
        return ($expected -eq $actual)
    } catch {
        return $false
    }
}

Write-Host '========================================================' -ForegroundColor Cyan
Write-Host '  SamCheck - Windows Sifirdan Otomatik Kurulum' -ForegroundColor Cyan
Write-Host '========================================================' -ForegroundColor Cyan
Write-Host 'Git, Node.js, npm ve Google ADB otomatik kontrol edilip'
Write-Host 'eksik olanlar kendiliginden kurulacaktir.'
Write-Host ''

New-Item -ItemType Directory -Force -Path $SamCheckHome, $BinDir | Out-Null

if (Test-Path $NodeDir) { $env:Path = "$NodeDir;$env:Path" }
if (Test-Path $PtDir) { $env:Path = "$PtDir;$env:Path" }

# Helper: Add standard Git locations to PATH if present
foreach ($gPath in @(
    'C:\Program Files\Git\cmd',
    'C:\Program Files (x86)\Git\cmd',
    (Join-Path $env:LOCALAPPDATA 'Programs\Git\cmd')
)) {
    if ((Test-Path $gPath) -and ($env:Path -notlike "*$gPath*")) {
        $env:Path = "$gPath;$env:Path"
    }
}

# 1. Ensure Git (or gracefully fall back to ZIP download)
Write-Host '[1/5] Git kontrol ediliyor...' -ForegroundColor Yellow
if (-not (Get-Command git.exe -ErrorAction SilentlyContinue)) {
    if (Get-Command winget.exe -ErrorAction SilentlyContinue) {
        Write-Host '      Git bulunamadi, winget ile kuruluyor (ilk seferde 1 dk surebilir)...'
        & winget.exe install -e --id Git.Git --accept-package-agreements --accept-source-agreements --disable-interactivity --silent | Out-Null
        foreach ($gPath in @(
            'C:\Program Files\Git\cmd',
            'C:\Program Files (x86)\Git\cmd',
            (Join-Path $env:LOCALAPPDATA 'Programs\Git\cmd')
        )) {
            if ((Test-Path $gPath) -and ($env:Path -notlike "*$gPath*")) {
                $env:Path = "$gPath;$env:Path"
            }
        }
    }
    if (-not (Get-Command git.exe -ErrorAction SilentlyContinue)) {
        Write-Host '      Not: Git yerine dogrudan ZIP arsivi kullanilacak.' -ForegroundColor DarkYellow
    } else {
        Write-Host '      Git kuruldu.' -ForegroundColor Green
    }
} else {
    Write-Host '      Git hazir.' -ForegroundColor Green
}

# 2. Ensure Node.js >= 18 & npm.cmd
Write-Host '[2/5] Node.js ve npm kontrol ediliyor...' -ForegroundColor Yellow
$needNode = $true
if ((Get-Command node.exe -ErrorAction SilentlyContinue) -and (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
    try {
        $nodeVerRaw = (& node.exe -v).Trim().TrimStart('v')
        $nodeMajor = [int]($nodeVerRaw.Split('.')[0])
        if ($nodeMajor -ge 18) {
            $needNode = $false
            Write-Host "      Node.js v$nodeVerRaw ve npm.cmd hazir." -ForegroundColor Green
        }
    } catch {
        $needNode = $true
    }
}

if ($needNode) {
    $arch = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64' -or $env:PROCESSOR_ARCHITEW6432 -eq 'ARM64') { 'arm64' } else { 'x64' }
    $nodeZipName = "node-$NodeVersion-win-$arch.zip"
    $nodeUrl = "https://nodejs.org/dist/$NodeVersion/$nodeZipName"
    $tmpNodeZip = Join-Path $SamCheckHome $nodeZipName

    Write-Host "      Node.js $NodeVersion ($arch) indiriliyor..."
    try {
        Invoke-WebRequest -Uri $nodeUrl -OutFile $tmpNodeZip -UseBasicParsing -ErrorAction Stop
        if (-not (Test-NodeArchiveHash $tmpNodeZip $nodeZipName)) {
            Remove-Item -Force $tmpNodeZip -ErrorAction SilentlyContinue
            throw 'Indirilen Node.js dosyasi resmi SHA256 ozetiyle uyusmuyor (eksik/bozuk indirme).'
        }
        if (Test-Path $NodeDir) { Remove-Item -Recurse -Force $NodeDir -ErrorAction Stop }
        $extractTmp = Join-Path $SamCheckHome 'node_tmp'
        if (Test-Path $extractTmp) { Remove-Item -Recurse -Force $extractTmp -ErrorAction Stop }
        Expand-Archive -Path $tmpNodeZip -DestinationPath $extractTmp -Force -ErrorAction Stop
        $innerNode = Get-ChildItem -Path $extractTmp -Directory | Select-Object -First 1
        if (-not $innerNode) { throw 'Node.js arsivi bos cikti.' }
        Move-Item -Path $innerNode.FullName -Destination $NodeDir -ErrorAction Stop
        Remove-Item -Recurse -Force $extractTmp, $tmpNodeZip -ErrorAction SilentlyContinue
    } catch {
        Write-Host "      HATA: Node.js indirilemedi veya acilamadi: $($_.Exception.Message)" -ForegroundColor Red
        Write-Host '      Internet baglantinizi kontrol edip komutu tekrar calistirin.' -ForegroundColor Yellow
        return
    }
    $env:Path = "$NodeDir;$env:Path"
    Write-Host "      Node.js $(& node.exe -v) ve npm.cmd kuruldu." -ForegroundColor Green
}

# 3. Ensure Google Official ADB (platform-tools-latest-windows.zip)
Write-Host '[3/5] Android ADB (platform-tools) kontrol ediliyor...' -ForegroundColor Yellow
# Always use SamCheck's own, up-to-date ADB: an old adb.exe left by another program can fail on new phones.
if (-not (Test-Path (Join-Path $PtDir 'adb.exe'))) {
    $ptUrl = 'https://dl.google.com/android/repository/platform-tools-latest-windows.zip'
    $tmpPtZip = Join-Path $SamCheckHome 'platform-tools.zip'
    Write-Host '      Google Resmi Android ADB indiriliyor...'
    try {
        Invoke-WebRequest -Uri $ptUrl -OutFile $tmpPtZip -UseBasicParsing -ErrorAction Stop
        if (Test-Path (Join-Path $PtDir 'adb.exe')) {
            & (Join-Path $PtDir 'adb.exe') kill-server 2>$null | Out-Null
        }
        if (Test-Path $PtDir) { Remove-Item -Recurse -Force $PtDir -ErrorAction SilentlyContinue }
        Expand-Archive -Path $tmpPtZip -DestinationPath $SamCheckHome -Force -ErrorAction Stop
        Remove-Item -Force $tmpPtZip -ErrorAction SilentlyContinue
    } catch {
        Write-Host "      HATA: Android ADB indirilemedi veya acilamadi: $($_.Exception.Message)" -ForegroundColor Red
        Write-Host '      Internet baglantinizi kontrol edip komutu tekrar calistirin.' -ForegroundColor Yellow
        return
    }
    $env:Path = "$PtDir;$env:Path"
    Write-Host "      ADB kuruldu: $PtDir\adb.exe" -ForegroundColor Green
} else {
    Write-Host '      ADB hazir.' -ForegroundColor Green
}

# 4. Download / Update SamCheck & Build
Write-Host '[4/5] SamCheck indiriliyor ve hazirlaniyor...' -ForegroundColor Yellow
# Close any running SamCheck Electron instance first so locked files don't break updates/npm install
Stop-SamCheckElectron
# The ADB server keeps running after SamCheck closes and may hold the app folder open; stop it so updates can replace files.
$ownAdb = Join-Path $PtDir 'adb.exe'
if (Test-Path $ownAdb) { & $ownAdb kill-server 2>$null | Out-Null }
Get-Process -Name adb -ErrorAction SilentlyContinue |
    Where-Object { $_.Path -and $_.Path.StartsWith($SamCheckHome, [System.StringComparison]::OrdinalIgnoreCase) } |
    Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 500
$needBuild = $false
$repoReady = $false

if (Get-Command git.exe -ErrorAction SilentlyContinue) {
    if (-not (Test-Path (Join-Path $AppDir '.git'))) {
        if (Test-Path $AppDir) { Remove-Item -Recurse -Force $AppDir }
        & git.exe clone -c core.longpaths=true --depth 1 --quiet $RepoUrl $AppDir
        if ($LASTEXITCODE -eq 0 -and (Test-Path (Join-Path $AppDir 'package.json'))) {
            $repoReady = $true
            $needBuild = $true
        }
    } else {
        Push-Location $AppDir
        try {
            $oldRev = (& git.exe rev-parse HEAD 2>$null)
            & git.exe -c core.longpaths=true fetch origin main --quiet 2>$null | Out-Null
            if ($LASTEXITCODE -ne 0) {
                Write-Host '      UYARI: Guncelleme kontrol edilemedi (internet?). Mevcut surumle devam ediliyor.' -ForegroundColor Yellow
            } else {
                & git.exe -c core.longpaths=true reset --hard origin/main --quiet 2>$null | Out-Null
                if ($LASTEXITCODE -ne 0) {
                    Write-Host '      UYARI: Guncelleme uygulanamadi; mevcut surumle devam ediliyor.' -ForegroundColor Yellow
                }
            }
            $newRev = (& git.exe rev-parse HEAD 2>$null)
            $repoReady = Test-Path (Join-Path $AppDir 'package.json')
        } finally {
            Pop-Location
        }
        if ($oldRev -ne $newRev) { $needBuild = $true }
    }
}

# Fallback to direct ZIP archive if git wasn't available or git clone failed
if (-not $repoReady) {
    Write-Host '      GitHub ZIP paketi indiriliyor...'
    $tmpSrcZip = Join-Path $SamCheckHome 'samcheck-main.zip'
    try {
        Invoke-WebRequest -Uri $ZipUrl -OutFile $tmpSrcZip -UseBasicParsing -ErrorAction Stop
        if (Test-Path $AppDir) { Remove-Item -Recurse -Force $AppDir -ErrorAction Stop }
        $srcTmp = Join-Path $SamCheckHome 'src_tmp'
        if (Test-Path $srcTmp) { Remove-Item -Recurse -Force $srcTmp -ErrorAction Stop }
        Expand-Archive -Path $tmpSrcZip -DestinationPath $srcTmp -Force -ErrorAction Stop
        $innerApp = Get-ChildItem -Path $srcTmp -Directory | Select-Object -First 1
        if (-not $innerApp) { throw 'SamCheck ZIP arsivi bos cikti.' }
        Move-Item -Path $innerApp.FullName -Destination $AppDir -ErrorAction Stop
        Remove-Item -Recurse -Force $srcTmp, $tmpSrcZip -ErrorAction SilentlyContinue
    } catch {
        Write-Host "      HATA: SamCheck kaynak paketi indirilemedi veya acilamadi: $($_.Exception.Message)" -ForegroundColor Red
        Write-Host '      Internet baglantinizi kontrol edip komutu tekrar calistirin.' -ForegroundColor Yellow
        return
    }
    $needBuild = $true
}

# Verify Electron binary and build artifacts
$electronPathTxt = Join-Path $AppDir 'node_modules\electron\path.txt'
$electronExeValid = $false
if (Test-Path $electronPathTxt) {
    $relExe = "$((Get-Content $electronPathTxt -Raw -ErrorAction SilentlyContinue))".Trim()
    if ($relExe -and (Test-Path (Join-Path $AppDir "node_modules\electron\dist\$relExe"))) {
        $electronExeValid = $true
    }
}

$lockFile = Join-Path $AppDir 'package-lock.json'
$lockStamp = Join-Path $SamCheckHome 'package-lock.sha256'
$currentLockHash = if (Test-Path $lockFile) { (Get-FileHash -Algorithm SHA256 -Path $lockFile).Hash.ToLower() } else { '' }
$savedLockHash = if (Test-Path $lockStamp) { "$((Get-Content $lockStamp -Raw -ErrorAction SilentlyContinue))".Trim().ToLower() } else { '' }
$needNpmInstall = (-not (Test-Path (Join-Path $AppDir 'node_modules'))) -or (-not $electronExeValid) -or ($currentLockHash -and $currentLockHash -ne $savedLockHash)

if ($needNpmInstall -or (-not (Test-Path (Join-Path $AppDir 'dist-electron\electron\main.js'))) -or (-not (Test-Path (Join-Path $AppDir 'dist\index.html')))) {
    $needBuild = $true
}

if ($needBuild) {
    Push-Location $AppDir
    try {
        if ($needNpmInstall) {
            Write-Host '      Bagimliliklar kuruluyor ve derleniyor...'
            # npm ci installs the exact versions in package-lock.json (reproducible); fall back to install
            if (Test-Path $lockFile) {
                & npm.cmd ci --no-audit --no-fund
                if ($LASTEXITCODE -ne 0) { & npm.cmd install --no-audit --no-fund }
            } else {
                & npm.cmd install --no-audit --no-fund
            }
            if ($LASTEXITCODE -ne 0) {
                Write-Host '      HATA: npm.cmd install tamamlanamadi.' -ForegroundColor Red
                return
            }
        } else {
            Write-Host '      Bagimliliklar degismedi; yalnizca uygulama derleniyor...'
        }

        # Ensure esbuild & Electron native binaries (for Node 24/26+ / npm 11+ allowScripts)
        foreach ($esbScript in @(
            (Join-Path $AppDir 'node_modules\esbuild\install.js'),
            (Join-Path $AppDir 'node_modules\vite\node_modules\esbuild\install.js')
        )) {
            if (Test-Path $esbScript) {
                $esbDir = Split-Path $esbScript -Parent
                if (-not (Test-Path (Join-Path $esbDir 'bin\esbuild.exe'))) {
                    & node.exe $esbScript
                }
            }
        }

        $elDir = Join-Path $AppDir 'node_modules\electron'
        $elDistDir = Join-Path $elDir 'dist'
        $elExePath = Join-Path $elDistDir 'electron.exe'
        $elInstallJs = Join-Path $elDir 'install.js'

        if (-not (Test-Path $elExePath)) {
            Write-Host '      Electron masaustu motoru indiriliyor (ilk sefer ~25 sn)...'
            $env:ELECTRON_SKIP_BINARY_DOWNLOAD = $null
            if (Test-Path $elDistDir) { Remove-Item -Recurse -Force $elDistDir -ErrorAction SilentlyContinue }
            if (Test-Path $electronPathTxt) { Remove-Item -Force $electronPathTxt -ErrorAction SilentlyContinue }
            if (Test-Path $elInstallJs) {
                & node.exe $elInstallJs
            }
        }

        # Bulletproof fallback: if Node 26 / @electron/get skipped or failed to download electron.exe,
        # download the official Electron Windows release ZIP directly from GitHub!
        if (-not (Test-Path $elExePath)) {
            Write-Host '      Resmi Electron Windows paketi dogrudan indiriliyor (~110 MB)...' -ForegroundColor Yellow
            try {
                $elPkgJson = Get-Content (Join-Path $elDir 'package.json') -Raw | ConvertFrom-Json
                $elVer = $elPkgJson.version
                $elArch = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64' -or $env:PROCESSOR_ARCHITEW6432 -eq 'ARM64') { 'arm64' } else { 'x64' }
                $elZipUrl = "https://github.com/electron/electron/releases/download/v$elVer/electron-v$elVer-win32-$elArch.zip"
                $elTmpZip = Join-Path $SamCheckHome "electron-v$elVer-win32-$elArch.zip"

                Invoke-WebRequest -Uri $elZipUrl -OutFile $elTmpZip -UseBasicParsing -ErrorAction Stop
                Stop-SamCheckElectron
                if (Test-Path $elDistDir) { Remove-Item -Recurse -Force $elDistDir -ErrorAction SilentlyContinue }
                New-Item -ItemType Directory -Force -Path $elDistDir | Out-Null
                Expand-Archive -Path $elTmpZip -DestinationPath $elDistDir -Force -ErrorAction Stop
                Remove-Item -Force $elTmpZip -ErrorAction SilentlyContinue
                [System.IO.File]::WriteAllText($electronPathTxt, 'electron.exe')
            } catch {
                Write-Host "      HATA: Resmi Electron paketi indirilemedi: $($_.Exception.Message)" -ForegroundColor Red
                return
            }
        }

        if (-not (Test-Path $elExePath)) {
            Write-Host '      HATA: electron.exe kurulamadi. Internet baglantinizi kontrol edip tekrar deneyin.' -ForegroundColor Red
            return
        }
        if (-not (Test-Path $electronPathTxt)) {
            [System.IO.File]::WriteAllText($electronPathTxt, 'electron.exe')
        }
        if ($currentLockHash) {
            [System.IO.File]::WriteAllText($lockStamp, $currentLockHash)
        }

        & npm.cmd run build
        if ($LASTEXITCODE -ne 0) {
            Write-Host '      HATA: Uygulama derlemesi basarisiz oldu.' -ForegroundColor Red
            return
        }
    } finally {
        Pop-Location
    }
} else {
    Write-Host '      SamCheck zaten en guncel surumde.' -ForegroundColor Green
}

# 5. Create permanent `samcheck` CLI wrapper, User PATH & Native Desktop Shortcut (no VBS/CMD flash!)
Write-Host '[5/5] Masaustu kisayolu ve terminal komutu olusturuluyor...' -ForegroundColor Yellow
$cmdPath = Join-Path $BinDir 'samcheck.cmd'
$cmdContent = @'
@echo off
chcp 65001 >nul
set "SC_HOME=%~dp0.."
set "PATH=%SC_HOME%\node;%SC_HOME%\platform-tools;%PATH%"
node.exe "%SC_HOME%\app\bin\samcheck.js" %*
'@
Set-Content -Path $cmdPath -Value $cmdContent -Encoding ASCII

if ($env:SAMCHECK_HOME) {
    [Environment]::SetEnvironmentVariable('SAMCHECK_HOME', $SamCheckHome, 'User')
}
$userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
if ($null -eq $userPath) { $userPath = '' }
if ($userPath -notlike "*$BinDir*") {
    [Environment]::SetEnvironmentVariable('Path', "$BinDir;$userPath", 'User')
}
if ($env:Path -notlike "*$BinDir*") {
    $env:Path = "$BinDir;$env:Path"
}

$electronExePath = Join-Path $AppDir 'node_modules\electron\dist\electron.exe'

try {
    $desktop = [Environment]::GetFolderPath('Desktop')
    $startMenuPrograms = [Environment]::GetFolderPath('Programs')
    $ws = New-Object -ComObject WScript.Shell

    foreach ($shortcutPath in @(
        (Join-Path $desktop 'SamCheck.lnk'),
        (Join-Path $startMenuPrograms 'SamCheck.lnk')
    )) {
        $sc = $ws.CreateShortcut($shortcutPath)
        if (Test-Path $electronExePath) {
            $sc.TargetPath = $electronExePath
            $sc.Arguments = "`"$AppDir`""
            $sc.IconLocation = "$electronExePath,0"
        } else {
            $sc.TargetPath = $cmdPath
        }
        $sc.WorkingDirectory = $AppDir
        $sc.Description = 'SamCheck - Samsung Ikinci El Cihaz Ekspertiz Uygulamasi'
        $sc.Save()
    }
    Write-Host "      Masaustu ve Baslat Menusu kisayollari hazir." -ForegroundColor Green
} catch {
    # Non-fatal
}

# Check if Samsung USB Driver is installed on Windows
try {
    $pnpOut = (& pnputil.exe /enum-drivers 2>$null | Out-String)
    if ($pnpOut -and ($pnpOut -notmatch 'SAMSUNG|ssudbus')) {
        Write-Host ''
        Write-Host 'BILGI: Bilgisayarda Samsung USB Surucusu tespit edilemedi.' -ForegroundColor DarkYellow
        Write-Host '       Telefonu kabloyla taktiginizda algilanmazsa uygulama icindeki' -ForegroundColor DarkYellow
        Write-Host '       "Samsung Windows USB Surucusu" baglantisindan tek tikla kurabilirsiniz.' -ForegroundColor DarkYellow
    }
} catch {
    # Non-fatal
}

Write-Host ''
Write-Host 'Kurulum basariyla tamamlandi!' -ForegroundColor Green
Write-Host '- Masaustundeki "SamCheck" simgesine cift tiklayarak veya' -ForegroundColor Green
Write-Host '- Terminalde "samcheck" (ozet icin "samcheck --cli") yazarak acabilirsiniz.' -ForegroundColor Green
Write-Host 'SamCheck aciliyor...' -ForegroundColor Cyan

if (Test-Path $electronExePath) {
    Start-Process -FilePath $electronExePath -ArgumentList "`"$AppDir`"" -WorkingDirectory $AppDir
} else {
    & $cmdPath
}
