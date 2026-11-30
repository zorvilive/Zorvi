@echo off
setlocal
cd /d "%~dp0"
docker compose --env-file .env.staging -f docker-compose.staging.yml down
echo Staging stopped. Its local database volume has been preserved.
pause
