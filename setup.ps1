[CmdletBinding()]
param(
    [switch]$SkipBuild
)

$ErrorActionPreference = "Stop"

function Require-Command {
    param([Parameter(Mandatory = $true)][string]$Name)

    if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
        throw "Missing required command: $Name"
    }
}

function Get-EnvValue {
    param(
        [Parameter(Mandatory = $true)][string]$Path,
        [Parameter(Mandatory = $true)][string]$Key,
        [string]$Default = ""
    )

    if (-not (Test-Path $Path)) {
        return $Default
    }

    $line = Get-Content $Path |
        Where-Object { $_ -match "^\s*$([regex]::Escape($Key))=" } |
        Select-Object -Last 1

    if (-not $line) {
        return $Default
    }

    return ($line -replace "^\s*$([regex]::Escape($Key))=", "").Trim()
}

Set-Location $PSScriptRoot
Require-Command docker

$composeAvailable = $false
try {
    docker compose version *> $null
    $composeAvailable = $true
} catch {
    $composeAvailable = $false
}

if (-not $composeAvailable) {
    throw "Missing Docker Compose v2. Install Docker Desktop with Compose support enabled."
}

if (-not (Test-Path ".env")) {
    Copy-Item ".env.example" ".env"
    Write-Host "Created .env from .env.example. Review secrets before production use." -ForegroundColor Yellow
}

$postgresDb = Get-EnvValue -Path ".env" -Key "POSTGRES_DB" -Default "talentpipeline"
$postgresUser = Get-EnvValue -Path ".env" -Key "POSTGRES_USER" -Default "talentpipeline"
$postgresPort = Get-EnvValue -Path ".env" -Key "POSTGRES_PORT" -Default "5432"
$backendPort = Get-EnvValue -Path ".env" -Key "BACKEND_PORT" -Default "8000"
$frontendPort = Get-EnvValue -Path ".env" -Key "FRONTEND_PORT" -Default "3000"

Write-Host "Starting TalentPipeline..." -ForegroundColor Cyan

if ($SkipBuild) {
    docker compose up -d
} else {
    docker compose up --build -d
}

Write-Host ""
Write-Host "TalentPipeline setup complete" -ForegroundColor Green
Write-Host "Backend:  http://localhost:$backendPort"
Write-Host "Frontend: http://localhost:$frontendPort"
Write-Host "Database: localhost:$postgresPort/$postgresDb as $postgresUser"
Write-Host ""
Write-Host "Useful commands:"
Write-Host "  docker compose ps"
Write-Host "  docker compose logs -f backend"
Write-Host "  docker compose down"
