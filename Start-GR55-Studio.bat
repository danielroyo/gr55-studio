@echo off
title GR-55 Studio
cd /d "%~dp0"

echo ========================================
echo   Starting GR-55 Studio...
echo   URL: http://localhost:5173
echo   Close this window to stop the app.
echo ========================================
echo.

if not exist node_modules (
    echo Installing dependencies for first run...
    call npm install
    if errorlevel 1 (
        echo.
        echo [ERROR] Failed to install dependencies. Make sure Node.js is installed.
        pause
        exit /b 1
    )
)

call npm run dev -- --open

if errorlevel 1 (
    echo.
    echo [ERROR] Could not start GR-55 Studio. Make sure Node.js is installed.
    pause
)
