@echo off
echo Uninstalling RayneTools 1.1...
set "TARGET_DIR=%APPDATA%\Adobe\CEP\extensions\com.rayne.raynetools"
if exist "%TARGET_DIR%" (
    rmdir /s /q "%TARGET_DIR%"
    echo RayneTools 1.1 removed from %TARGET_DIR%.
) else (
    echo RayneTools was not installed in %TARGET_DIR%.
)
pause
