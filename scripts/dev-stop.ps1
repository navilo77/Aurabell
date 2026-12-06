# AuraBell Stop Script
# Safely stop all AuraBell services without destroying data

$ProjectRoot = Split-Path -Parent $PSScriptRoot
$ComposeFiles = "-f docker-compose.yml -f docker-compose.dev.yml"

function Write-Info([string]$message) {
    Write-Host "[INFO] $message" -ForegroundColor Green
}

function Write-Warning([string]$message) {
    Write-Host "[WARNING] $message" -ForegroundColor Yellow
}

function Write-Error([string]$message) {
    Write-Host "[ERROR] $message" -ForegroundColor Red
}

function Stop-AllServices {
    Write-Info "Stopping all AuraBell services..."
    
    # Stop Docker services (without removing volumes)
    try {
        Write-Info "Stopping Docker services..."
        & docker compose $ComposeFiles down
        Write-Info "Docker services stopped successfully."
    }
    catch {
        Write-Warning "Could not stop Docker services: $($_.Exception.Message)"
    }
    
    Write-Info "All services stopped. Docker volumes and data preserved."
}

function Main {
    param(
        [switch]$Force
    )
    
    if ($Force) {
        Write-Warning "FORCE STOP requested. This will stop running containers but preserve volumes."
    }
    
    Stop-AllServices
}

Main