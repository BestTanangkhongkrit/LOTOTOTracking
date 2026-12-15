@echo off
chcp 65001 >nul
title LOTOTO Safety Management Web Application
cls
echo ======================================================================
echo    ระบบบริหารจัดการความปลอดภัย LOTOTO (Lockout / Tagout / Tryout)
echo    Microsoft Azure SQL Database ^& Azure Blob Storage Architecture
echo ======================================================================
echo.
echo [1] เปิดหน้าต่าง Web Application บนเบราว์เซอร์ทันที (Standalone SPA)
echo [2] เริ่มต้น Backend Server ด้วย PowerShell REST API (Native .NET HttpListener)
echo [3] เริ่มต้น Backend Server ด้วย Node.js (หากเครื่องติดตั้ง Node.js ไว้)
echo [4] ออกจากโปรแกรม
echo.
set /p choice="กรุณาเลือกหมายเลข (1-4) [ค่าเริ่มต้น: 1]: "

if "%choice%"=="" set choice=1

if "%choice%"=="1" (
    echo กำลังเปิด Web Application...
    start "" "%~dp0frontend\index.html"
    exit /b
)

if "%choice%"=="2" (
    echo กำลังเริ่มต้น Native PowerShell REST API Server บน http://127.0.0.1:5000/ ...
    start "" "http://127.0.0.1:5000/"
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0backend\server.ps1" -Port 5000
    exit /b
)

if "%choice%"=="3" (
    echo กำลังเริ่มต้น Node.js Backend Server...
    start "" "http://127.0.0.1:5000/"
    node "%~dp0backend\server.js"
    exit /b
)

if "%choice%"=="4" (
    exit /b
)
