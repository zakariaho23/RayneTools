@echo off
setlocal
echo =======================================================
echo   Installing RayneTools 1.1 for Adobe After Effects
echo =======================================================
echo.

set "SOURCE_DIR=%~dp0"
if not exist "%SOURCE_DIR%CSXS\manifest.xml" (
    echo ERROR: CSXS\manifest.xml was not found next to this installer.
    echo Extract the whole com.rayne.raynetools folder before running install-windows.bat.
    pause
    exit /b 1
)
if not exist "%SOURCE_DIR%dist\index.jsx" (
    echo ERROR: dist\index.jsx was not found next to this installer.
    echo Extract the whole com.rayne.raynetools folder before running install-windows.bat.
    pause
    exit /b 1
)

:: 1. Enable Adobe PlayerDebugMode in Windows Registry
echo [1/3] Enabling Adobe CEP Debug Mode...
for /L %%i in (9,1,18) do (
    reg add "HKCU\Software\Adobe\CSXS.%%i" /v PlayerDebugMode /t REG_SZ /d 1 /f >nul 2>&1
)

:: 2. Target Directory
set "TARGET_DIR=%APPDATA%\Adobe\CEP\extensions\com.rayne.raynetools"

echo [2/3] Copying extension files to "%TARGET_DIR%"...
if not exist "%APPDATA%\Adobe\CEP\extensions" mkdir "%APPDATA%\Adobe\CEP\extensions"
if exist "%TARGET_DIR%" rmdir /s /q "%TARGET_DIR%"
mkdir "%TARGET_DIR%"
if errorlevel 1 (
    echo ERROR: Could not prepare "%TARGET_DIR%". Close After Effects and try again.
    pause
    exit /b 1
)

xcopy /E /I /Y "%SOURCE_DIR%CSXS" "%TARGET_DIR%\CSXS" >nul
if errorlevel 1 (
    echo ERROR: Failed to copy CSXS files.
    pause
    exit /b 1
)
xcopy /E /I /Y "%SOURCE_DIR%dist" "%TARGET_DIR%\dist" >nul
if errorlevel 1 (
    echo ERROR: Failed to copy dist files.
    pause
    exit /b 1
)

:: 3. Verify copied files
echo [3/3] Verifying installation...
if not exist "%TARGET_DIR%\CSXS\manifest.xml" (
    echo ERROR: Installation verification failed: CSXS\manifest.xml is missing.
    pause
    exit /b 1
)
if not exist "%TARGET_DIR%\dist\panel\index.html" (
    echo ERROR: Installation verification failed: dist\panel\index.html is missing.
    pause
    exit /b 1
)
if not exist "%TARGET_DIR%\dist\index.jsx" (
    echo ERROR: Installation verification failed: dist\index.jsx is missing.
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
