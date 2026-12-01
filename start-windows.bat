@echo off
rem ---------------------------------------------------------------------------
rem  simplepos - start the POS on this Windows PC
rem  1. starts MariaDB/MySQL if it is installed locally and not already running
rem  2. serves the app at http://localhost:8080 and opens it in the browser
rem  Close this window to stop the POS server.
rem ---------------------------------------------------------------------------
setlocal
cd /d "%~dp0"

rem ---- find PHP -------------------------------------------------------------
set "PHP=php"
where php >nul 2>nul
if not errorlevel 1 goto :php_ok
if exist "C:\xampp\php\php.exe" set "PHP=C:\xampp\php\php.exe" & goto :php_ok
for /d %%D in ("%LOCALAPPDATA%\Microsoft\WinGet\Packages\PHP.PHP.*") do if exist "%%D\php.exe" set "PHP=%%D\php.exe"
if not "%PHP%"=="php" goto :php_ok
echo PHP was not found. Install PHP 8.1 or newer (e.g. "winget install PHP.PHP.8.3") and try again.
pause
exit /b 1
:php_ok

rem ---- start the database if needed ------------------------------------------
netstat -an | find ":3306 " | find "LISTENING" >nul
if not errorlevel 1 goto :db_ok
set "MYSQLD="
for /d %%D in ("C:\Program Files\MariaDB*") do if exist "%%D\bin\mysqld.exe" set "MYSQLD=%%D\bin\mysqld.exe" & set "MYINI=%%D\data\my.ini"
if defined MYSQLD goto :start_db
if exist "C:\xampp\mysql\bin\mysqld.exe" set "MYSQLD=C:\xampp\mysql\bin\mysqld.exe" & set "MYINI=C:\xampp\mysql\bin\my.ini"
if defined MYSQLD goto :start_db
echo Could not find MySQL/MariaDB. Start your database server, then press any key.
pause
goto :db_ok
:start_db
echo Starting database...
start "simplepos database" /min "%MYSQLD%" --defaults-file="%MYINI%"
timeout /t 4 /nobreak >nul
:db_ok

echo.
echo  simplepos is running at http://localhost:8080
echo  Keep this window open while you use the POS.
echo.
start "" "http://localhost:8080/login.html"
"%PHP%" -S localhost:8080
