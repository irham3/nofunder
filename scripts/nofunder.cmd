@echo off
rem Starts the keeper and opens its page. Your key and rules are kept in %USERPROFILE%\.nofunder.
setlocal
set "root=%~dp0.."
if "%~1"=="" goto start
if "%~1"=="--version" (
  type "%root%\VERSION"
  exit /b 0
)
echo Usage: nofunder            start the keeper and open its page
echo        nofunder --version  print the version
if "%~1"=="--help" exit /b 0
exit /b 2

:start
if not defined NOFUNDER_HOME set "NOFUNDER_HOME=%USERPROFILE%\.nofunder"
if not defined NOFUNDER_OPEN set "NOFUNDER_OPEN=1"
set "NOFUNDER_PAGE=%root%\page"
"%root%\runtime\node.exe" "%root%\lib\main.mjs"
