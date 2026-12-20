@echo off
echo =======================================================
echo   Installing RayneTools 1.1 for Adobe After Effects
echo =======================================================
echo.

:: 1. Enable Adobe PlayerDebugMode in Windows Registry
echo [1/2] Enabling Adobe CEP Debug Mode...
for /L %%i in (9,1,18) do (
    reg add "HKCU\Software\Adobe\CSXS.%%i" /v PlayerDebugMode /t REG_SZ /d 1 /f >nul 2>&1
)

:: 2. Target Directory
set "TARGET_DIR=%APPDATA%\Adobe\CEP\extensions\com.rayne.raynetools"

echo [2/2] Copying extension files to %TARGET_DIR%...
if not exist "%APPDATA%\Adobe\CEP\extensions" mkdir "%APPDATA%\Adobe\CEP\extensions"
if exist "%TARGET_DIR%" rmdir /s /q "%TARGET_DIR%"
mkdir "%TARGET_DIR%"

xcopy /E /I /Y "%~dp0CSXS" "%TARGET_DIR%\CSXS" >nul
xcopy /E /I /Y "%~dp0dist" "%TARGET_DIR%\dist" >nul

echo.
echo =======================================================
echo   SUCCESS! RayneTools 1.1 installed successfully.
echo.
echo   To use:
echo   1. Open / Restart Adobe After Effects
echo   2. Go to: Window -> Extensions -> RayneTools 1.1
echo =======================================================
pause
