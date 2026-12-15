@echo off
chcp 65001 >nul
title LOTOTO Safety Management Web Application (Production Server)
cls
echo ======================================================================
echo    LOTOTO Safety Management Web Application (Full-Stack Production)
echo    Node.js / Express + Microsoft Azure SQL + Azure Blob Storage
echo ======================================================================
echo.
if not exist "%~dp0node_modules" (
    echo Installing npm dependencies...
    call npm install --prefix "%~dp0"
)
if not exist "%~dp0.env" (
    echo [WARNING] .env file not found. Copy .env.example to .env and configure Azure credentials.
    echo.
)
echo Starting LOTOTO Production Server...
start "" "http://127.0.0.1:5000/"
npm start --prefix "%~dp0"
