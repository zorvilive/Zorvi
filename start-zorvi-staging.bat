@echo off
setlocal
cd /d "%~dp0"

where docker >nul 2>nul
if errorlevel 1 (
  echo Docker Desktop is required for the free local staging environment.
  echo Install and start Docker Desktop, then run this file again.
  pause
  exit /b 1
)

if not exist ".env.staging" (
  copy ".env.staging.example" ".env.staging" >nul
  echo Created .env.staging from the example.
  echo Open .env.staging and replace STAGING_DB_PASSWORD with a long random local password using letters and numbers only.
  echo Add TMDB_API_KEY if you want metadata-backed pages during staging.
  notepad ".env.staging"
  pause
)

findstr /c:"STAGING_DB_PASSWORD=replace-with-a-long-random-local-password" ".env.staging" >nul
if not errorlevel 1 (
  echo Replace the example database password with letters and numbers only, then run this file again.
  pause
  exit /b 1
)

docker compose --env-file .env.staging -f docker-compose.staging.yml up --build -d
if errorlevel 1 (
  echo Staging did not start. Check the Docker Desktop status and the messages above.
  pause
  exit /b 1
)

echo.
echo Zorvi isolated local staging is starting at http://localhost:4173
echo Its database and app containers are separate from zorvi.live and Render.
echo To stop it without deleting its local database, run stop-zorvi-staging.bat.
pause
