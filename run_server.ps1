# PowerShell script to run server.py using venv
# Description: Activates virtual environment and starts the dragon viewer server

Write-Host "Starting Dragon Flask App Server..." -ForegroundColor Cyan

# Check if venv exists
if (-Not (Test-Path ".venv\Scripts\Activate.ps1")) {
    Write-Host "Virtual environment not found. Creating venv..." -ForegroundColor Yellow
    python -m venv .venv
    if ($LASTEXITCODE -ne 0) {
        Write-Host "Failed to create virtual environment" -ForegroundColor Red
        exit 1
    }
    Write-Host "Virtual environment created" -ForegroundColor Green
}

# Activate virtual environment
Write-Host "Activating virtual environment..." -ForegroundColor Yellow
& ".venv\Scripts\Activate.ps1"

# Check if dependencies are installed (check for Flask since it's in requirements.txt)
python -m pip show Flask *> $null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Installing dependencies from requirements.txt..." -ForegroundColor Yellow
    python -m pip install -r requirements.txt
    if ($LASTEXITCODE -ne 0) {
        Write-Host "Failed to install dependencies" -ForegroundColor Red
        if (Get-Command deactivate -ErrorAction SilentlyContinue) { deactivate }
        exit 1
    }
    Write-Host "Dependencies installed" -ForegroundColor Green
}

# Run the server
Write-Host "Starting server on http://localhost:8000/" -ForegroundColor Green
Write-Host "   Press Ctrl+C to stop the server" -ForegroundColor Gray
Write-Host ""

python server.py
