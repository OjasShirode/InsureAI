# Starts all three InsureAI services in separate PowerShell windows:
#  1. Python AI Microservice (FastAPI)  -> http://localhost:8001
#  2. Java Spring Boot Backend          -> http://localhost:8080
#  3. Angular Frontend                  -> http://localhost:4200

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$mvn = "C:\Users\admin\.m2\wrapper\dists\apache-maven-3.6.3-bin\1iopthnavndlasol9gbrbg6bf2\apache-maven-3.6.3\bin\mvn.cmd"
if (Get-Command mvn -ErrorAction SilentlyContinue) { $mvn = "mvn" }

Write-Host "Starting InsureAI Python AI Service (port 8001)..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\ai-service'; python -m uvicorn main:app --host 127.0.0.1 --port 8001 --reload"

Write-Host "Starting InsureAI Spring Boot Backend (port 8080)..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\backend'; & '$mvn' spring-boot:run"

Write-Host "Starting InsureAI Angular Frontend (port 4200)..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\frontend'; npm start"

Write-Host "`nAll services launched! Open http://localhost:4200 in your browser." -ForegroundColor White
