@echo off
setlocal
cd /d "%~dp0"
set "HOST=127.0.0.1"
set "PORT=2027"
call npm.cmd run dev
