# Builds the Synology NAS deployment package for Flight Tracker.
#
#   .\build-package.ps1 [-Version 1.0.0]
#
# Produces:
#   synology\flight-tracker-synology-<version>-amd64.zip  containing:
#     - flight-tracker-<version>-amd64.tar  (docker image archive, linux/amd64)
#     - docker-compose.yml                  (imports the image; no build needed)
#     - .env.example
#     - INSTALL.md
#   synology\flight-tracker-<version>-amd64.tar  (the image archive on its own,
#     e.g. for `docker load -i` on Docker Desktop for Windows)
#
# Requirements: Docker Desktop (or any Docker daemon) with buildx, and Node.js 24.
# The image is built from the repository root with --platform linux/amd64, so the
# package works on any Intel/AMD (x86-64) Synology model running DSM 7.2+.

[CmdletBinding()]
param(
  [string]$Version = '1.0.0'
)

$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
$outDir = $PSScriptRoot
$slug = "flight-tracker-synology-$Version-amd64"
$stage = Join-Path $env:TEMP $slug
$imageTag = "flight-tracker:$Version"
$imageTar = Join-Path $stage "flight-tracker-$Version-amd64.tar"
$zipPath = Join-Path $outDir "$slug.zip"
$tarOut = Join-Path $outDir "flight-tracker-$Version-amd64.tar"

Write-Host "==> Building the image for linux/amd64 (tag $imageTag)"
Push-Location $repoRoot
try {
  # --provenance=false keeps the exported tar a plain single-platform image (no attestation manifest),
  # which is what Container Manager's "import from file" expects.
  # Tagged latest as well, so the exported tar carries the tag the compose file references.
  docker buildx build --platform linux/amd64 --provenance=false --build-arg "APP_VERSION=$Version" -t $imageTag -t flight-tracker:latest --load .
  if ($LASTEXITCODE -ne 0) { throw "docker build failed with exit code $LASTEXITCODE" }

  Write-Host "==> Exporting the image to $imageTar"
  if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
  New-Item -ItemType Directory -Path $stage | Out-Null
  docker save -o $imageTar $imageTag flight-tracker:latest
  if ($LASTEXITCODE -ne 0) { throw "docker save failed with exit code $LASTEXITCODE" }

  Write-Host "==> Assembling the package"
  Copy-Item (Join-Path $repoRoot 'synology\docker-compose.yml') $stage
  Copy-Item (Join-Path $repoRoot '.env.example') $stage
  Copy-Item (Join-Path $PSScriptRoot 'INSTALL.md') $stage

  Write-Host "==> Creating $zipPath"
  if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
  Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $zipPath -CompressionLevel Optimal

  Write-Host "==> Copying the image tar to $tarOut"
  Copy-Item $imageTar $tarOut -Force
}
finally {
  Pop-Location
  if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
}

$sizeMb = [math]::Round((Get-Item $zipPath).Length / 1MB, 1)
$tarMb = [math]::Round((Get-Item $tarOut).Length / 1MB, 1)
Write-Host "==> Done: $zipPath ($sizeMb MB)"
Write-Host "==> Done: $tarOut ($tarMb MB)"