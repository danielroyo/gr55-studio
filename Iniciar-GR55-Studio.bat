@echo off
title GR-55 Studio
cd /d "%~dp0"

echo ========================================
echo   Iniciando GR-55 Studio...
echo   URL: http://localhost:5173
echo   Feche esta janela para encerrar.
echo ========================================
echo.

call npm run dev -- --open

if errorlevel 1 (
    echo.
    echo [ERRO] Nao foi possivel iniciar o servidor.
    pause
)
