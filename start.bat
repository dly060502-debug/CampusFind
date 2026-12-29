@echo off
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"
set "ROOT=%CD%"
set "BACKEND=%ROOT%\backend"
set "FRONTEND=%ROOT%\frontend"

echo ==============================================
echo   CampusFind - one-click launcher
echo   Project: %ROOT%
echo ==============================================

REM ---------- Locate Python ----------
REM Prefer the backend virtualenv so an older python.exe on PATH cannot break startup.
set "PYTHON_CMD="
if not exist "%BACKEND%\.venv\Scripts\python.exe" goto :try_path_python
"%BACKEND%\.venv\Scripts\python.exe" -c "import sys; sys.exit(0 if sys.version_info >= (3,10) else 1)" >nul 2>nul
if errorlevel 1 goto :try_path_python
set PYTHON_CMD="%BACKEND%\.venv\Scripts\python.exe"
goto :python_ready

:try_path_python
where python >nul 2>nul
if errorlevel 1 goto :try_py_launcher
python -c "import sys; sys.exit(0 if sys.version_info >= (3,10) else 1)" >nul 2>nul
if errorlevel 1 goto :try_py_launcher
set "PYTHON_CMD=python"
goto :python_ready

:try_py_launcher
where py >nul 2>nul
if errorlevel 1 goto :try_known_python
py -3 -c "import sys; sys.exit(0 if sys.version_info >= (3,10) else 1)" >nul 2>nul
if errorlevel 1 goto :try_known_python
set "PYTHON_CMD=py -3"
goto :python_ready

:try_known_python
if not exist "C:\py312\python.exe" goto :try_appdata_312
"C:\py312\python.exe" -c "import sys; sys.exit(0 if sys.version_info >= (3,10) else 1)" >nul 2>nul
if errorlevel 1 goto :try_appdata_312
set PYTHON_CMD="C:\py312\python.exe"
goto :python_ready

:try_appdata_312
if not exist "%LOCALAPPDATA%\Programs\Python\Python312\python.exe" goto :try_appdata_311
"%LOCALAPPDATA%\Programs\Python\Python312\python.exe" -c "import sys; sys.exit(0 if sys.version_info >= (3,10) else 1)" >nul 2>nul
if errorlevel 1 goto :try_appdata_311
set PYTHON_CMD="%LOCALAPPDATA%\Programs\Python\Python312\python.exe"
goto :python_ready

:try_appdata_311
if not exist "%LOCALAPPDATA%\Programs\Python\Python311\python.exe" goto :try_appdata_310
"%LOCALAPPDATA%\Programs\Python\Python311\python.exe" -c "import sys; sys.exit(0 if sys.version_info >= (3,10) else 1)" >nul 2>nul
if errorlevel 1 goto :try_appdata_310
set PYTHON_CMD="%LOCALAPPDATA%\Programs\Python\Python311\python.exe"
goto :python_ready

:try_appdata_310
if not exist "%LOCALAPPDATA%\Programs\Python\Python310\python.exe" goto :no_python
"%LOCALAPPDATA%\Programs\Python\Python310\python.exe" -c "import sys; sys.exit(0 if sys.version_info >= (3,10) else 1)" >nul 2>nul
if errorlevel 1 goto :no_python
set PYTHON_CMD="%LOCALAPPDATA%\Programs\Python\Python310\python.exe"
goto :python_ready

:no_python
echo [ERROR] Python 3.10+ was not found.
echo         Install Python 3.10+ and make sure "python" or "py -3" works,
echo         or keep backend\.venv from a previous successful setup.
pause
exit /b 1

:python_ready
echo [env] Python: %PYTHON_CMD%

REM ---------- Locate Node ----------
set "NODE_DIR="
where node >nul 2>nul
if not errorlevel 1 goto :node_ready
if exist "C:\nodejs\node.exe" set "NODE_DIR=C:\nodejs"
if defined NODE_DIR goto :node_path
if exist "%ProgramFiles%\nodejs\node.exe" set "NODE_DIR=%ProgramFiles%\nodejs"
if defined NODE_DIR goto :node_path
echo [ERROR] Node.js was not found. Please install Node.js 18+ and retry.
pause
exit /b 1

:node_path
set "PATH=%NODE_DIR%;%PATH%"

:node_ready
where npm >nul 2>nul
if errorlevel 1 (
  echo [ERROR] npm was not found in PATH.
  pause
  exit /b 1
)

cd /d "%BACKEND%"
set "PY=%BACKEND%\.venv\Scripts\python.exe"
if not exist "%PY%" goto :make_venv
"%PY%" -c "import sys" >nul 2>nul
if not errorlevel 1 goto :venv_ready

:make_venv
echo [1/5] Creating or repairing Python virtual environment...
if exist ".venv" rmdir /s /q ".venv"
%PYTHON_CMD% -m venv .venv
if errorlevel 1 goto :fail

:venv_ready
echo [2/5] Checking backend dependencies...
"%PY%" -m pip install --upgrade pip -q
if exist ".venv\.deps_ok" goto :deps_done
"%PY%" -m pip install -r requirements.txt
if errorlevel 1 goto :fallback_deps
goto :mark_deps

:fallback_deps
echo.
echo [WARN] Full dependency install failed, likely ChromaDB/OpenCV wheels.
echo        Switching to core dependencies with JSON vector fallback.
"%PY%" -m pip install -r requirements-core.txt
if errorlevel 1 goto :fail

:mark_deps
echo ok> ".venv\.deps_ok"

:deps_done
if not exist "%BACKEND%\data\campusfind.db" (
  echo [3/5] First run: generating demo data and placeholder images...
  "%PY%" -m app.seed_data
  if errorlevel 1 goto :fail
) else (
  echo [3/5] Existing database detected, skipping seed.
)

cd /d "%FRONTEND%"
if not exist "node_modules" (
  echo [4/5] Installing frontend dependencies, this may take a while...
  call npm install --no-audit --no-fund
  if errorlevel 1 goto :fail
) else (
  echo [4/5] Frontend dependencies are ready.
)

echo [5/5] Starting backend and frontend...
if exist "%FRONTEND%\node_modules\.vite-temp" rmdir /s /q "%FRONTEND%\node_modules\.vite-temp" >nul 2>nul
start "CampusFind Backend" /D "%BACKEND%" cmd /k ".venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000"
start "CampusFind Frontend" /D "%FRONTEND%" cmd /k "npm run dev -- --host 127.0.0.1 --port 5173"

ping -n 5 127.0.0.1 >nul
start "" "http://localhost:5173"

echo.
echo ==============================================
echo   CampusFind started
echo   Frontend: http://localhost:5173
echo   API docs: http://127.0.0.1:8000/docs
echo   Student : 2024001 / Test@1234
echo   Admin   : admin / Admin@123
echo   Close the two service windows to stop.
echo ==============================================
echo.
pause
exit /b 0

:fail
echo.
echo [ERROR] Startup failed. Check the messages above.
pause
exit /b 1
