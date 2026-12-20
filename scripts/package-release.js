import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const releaseDir = path.resolve(rootDir, 'release');
const pkgDir = path.resolve(releaseDir, 'com.rayne.raynetools');

function copyFolderSync(from, to) {
  if (!fs.existsSync(to)) fs.mkdirSync(to, { recursive: true });
  fs.readdirSync(from).forEach((element) => {
    const stat = fs.lstatSync(path.join(from, element));
    if (stat.isFile()) {
      fs.copyFileSync(path.join(from, element), path.join(to, element));
    } else if (stat.isDirectory()) {
      copyFolderSync(path.join(from, element), path.join(to, element));
    }
  });
}

function packageRelease() {
  console.log('Packaging RayneTools 1.1 for distribution...');

  if (fs.existsSync(releaseDir)) {
    fs.rmSync(releaseDir, { recursive: true, force: true });
  }
  fs.mkdirSync(pkgDir, { recursive: true });

  // 1. Copy CSXS and dist
  copyFolderSync(path.resolve(rootDir, 'CSXS'), path.resolve(pkgDir, 'CSXS'));
  copyFolderSync(path.resolve(rootDir, 'dist'), path.resolve(pkgDir, 'dist'));

  // 2. Create 1-Click Windows Installer (install.bat)
  const installBat = `@echo off
setlocal
echo =======================================================
echo   Installing RayneTools 1.1 for Adobe After Effects
echo =======================================================
echo.

set "SOURCE_DIR=%~dp0"
if not exist "%SOURCE_DIR%CSXS\\manifest.xml" (
    echo ERROR: CSXS\\manifest.xml was not found next to this installer.
    echo Extract the whole com.rayne.raynetools folder before running install-windows.bat.
    pause
    exit /b 1
)
if not exist "%SOURCE_DIR%dist\\index.jsx" (
    echo ERROR: dist\\index.jsx was not found next to this installer.
    echo Extract the whole com.rayne.raynetools folder before running install-windows.bat.
    pause
    exit /b 1
)

:: 1. Enable Adobe PlayerDebugMode in Windows Registry
echo [1/3] Enabling Adobe CEP Debug Mode...
for /L %%i in (9,1,18) do (
    reg add "HKCU\\Software\\Adobe\\CSXS.%%i" /v PlayerDebugMode /t REG_SZ /d 1 /f >nul 2>&1
)

:: 2. Target Directory
set "TARGET_DIR=%APPDATA%\\Adobe\\CEP\\extensions\\com.rayne.raynetools"

echo [2/3] Copying extension files to "%TARGET_DIR%"...
if not exist "%APPDATA%\\Adobe\\CEP\\extensions" mkdir "%APPDATA%\\Adobe\\CEP\\extensions"
if exist "%TARGET_DIR%" rmdir /s /q "%TARGET_DIR%"
mkdir "%TARGET_DIR%"
if errorlevel 1 (
    echo ERROR: Could not prepare "%TARGET_DIR%". Close After Effects and try again.
    pause
    exit /b 1
)

xcopy /E /I /Y "%SOURCE_DIR%CSXS" "%TARGET_DIR%\\CSXS" >nul
if errorlevel 1 (
    echo ERROR: Failed to copy CSXS files.
    pause
    exit /b 1
)
xcopy /E /I /Y "%SOURCE_DIR%dist" "%TARGET_DIR%\\dist" >nul
if errorlevel 1 (
    echo ERROR: Failed to copy dist files.
    pause
    exit /b 1
)

:: 3. Verify copied files
echo [3/3] Verifying installation...
if not exist "%TARGET_DIR%\\CSXS\\manifest.xml" (
    echo ERROR: Installation verification failed: CSXS\\manifest.xml is missing.
    pause
    exit /b 1
)
if not exist "%TARGET_DIR%\\dist\\panel\\index.html" (
    echo ERROR: Installation verification failed: dist\\panel\\index.html is missing.
    pause
    exit /b 1
)
if not exist "%TARGET_DIR%\\dist\\index.jsx" (
    echo ERROR: Installation verification failed: dist\\index.jsx is missing.
    pause
    exit /b 1
)

echo.
echo =======================================================
echo   SUCCESS! RayneTools 1.1 installed successfully.
echo.
echo   To use:
echo   1. Completely quit and reopen Adobe After Effects
echo   2. Go to: Window -> Extensions -> RayneTools 1.1
echo =======================================================
pause
`;
  fs.writeFileSync(path.resolve(pkgDir, 'install-windows.bat'), installBat, 'utf-8');

  // 3. Create 1-Click Uninstall Windows Script
  const uninstallBat = `@echo off
echo Uninstalling RayneTools 1.1...
set "TARGET_DIR=%APPDATA%\\Adobe\\CEP\\extensions\\com.rayne.raynetools"
if exist "%TARGET_DIR%" (
    rmdir /s /q "%TARGET_DIR%"
    echo RayneTools 1.1 removed from %TARGET_DIR%.
) else (
    echo RayneTools was not installed in %TARGET_DIR%.
)
pause
`;
  fs.writeFileSync(path.resolve(pkgDir, 'uninstall-windows.bat'), uninstallBat, 'utf-8');

  // 4. Create macOS Installer Script (install-mac.sh)
  const installMac = `#!/bin/bash
echo "Installing RayneTools 1.1 for Adobe After Effects (macOS)..."

# Enable PlayerDebugMode
for i in {9..18}; do
  defaults write com.adobe.CSXS.$i PlayerDebugMode 1 2>/dev/null
done

TARGET_DIR="$HOME/Library/Application Support/Adobe/CEP/extensions/com.rayne.raynetools"
mkdir -p "$HOME/Library/Application Support/Adobe/CEP/extensions"
rm -rf "$TARGET_DIR"
mkdir -p "$TARGET_DIR"

DIR="$( cd "$( dirname "\${BASH_SOURCE[0]}" )" >/dev/null 2>&1 && pwd )"
cp -R "$DIR/CSXS" "$TARGET_DIR/"
cp -R "$DIR/dist" "$TARGET_DIR/"

echo "SUCCESS! RayneTools 1.1 installed."
echo "Open After Effects -> Window -> Extensions -> RayneTools 1.1"
`;
  fs.writeFileSync(path.resolve(pkgDir, 'install-mac.sh'), installMac, 'utf-8');

  // 5. Create README instructions
  const readme = `RAYNETOOLS 1.1 - ADOBE AFTER EFFECTS EXTENSION
==================================================

QUICK INSTALLATION:

WINDOWS:
1. Double-click "install-windows.bat"
2. Open Adobe After Effects
3. Top Menu -> Window -> Extensions -> RayneTools 1.1

MAC:
1. Open Terminal, navigate here and run: bash install-mac.sh
2. Open Adobe After Effects
3. Top Menu -> Window -> Extensions -> RayneTools 1.1

REQUIREMENTS:
- Adobe After Effects CC 2018 or newer (including 2022, 2023, 2024, 2025+)
- In AE: Edit -> Preferences -> Scripting & Expressions -> Check "Allow Scripts to Write Files and Access Network"
`;
  fs.writeFileSync(path.resolve(pkgDir, 'README.txt'), readme, 'utf-8');

  console.log(`✓ Release packaged to folder: ${pkgDir}`);
  console.log('You can now zip the "release/com.rayne.raynetools" folder and send it to anyone!');
}

packageRelease();
