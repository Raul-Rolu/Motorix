<#
.SYNOPSIS
  Compila la versión web de Motorix para publicarla y comprueba la salida.
  (009-despliegue-cumplimiento, T071; FR-018; research R-16)

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File client\tool\build_web.ps1 -ApiUrl https://mi-api.example.com/api
#>
param(
  [string]$ApiUrl
)

$ErrorActionPreference = 'Stop'

function Stop-Build([string]$Message) {
  Write-Host "Error: $Message" -ForegroundColor Red
  exit 1
}

# La dirección debe ser pública, con HTTPS y terminar en /api (sin barra final).
if ([string]::IsNullOrWhiteSpace($ApiUrl)) {
  Stop-Build 'indique la dirección de la API con -ApiUrl, por ejemplo https://mi-api.example.com/api'
}
if ($ApiUrl -cnotmatch '^https://') {
  Stop-Build 'la dirección de la API debe empezar con https://'
}
if ($ApiUrl.EndsWith('/')) {
  Stop-Build 'la dirección de la API no debe terminar con /'
}
if ($ApiUrl -cnotmatch '^https://[A-Za-z0-9.-]+(:[0-9]+)?(/[A-Za-z0-9._~-]+)*/api$') {
  Stop-Build 'la dirección de la API debe terminar en /api y no llevar espacios, parámetros ni otros símbolos'
}

$clientDir = Split-Path -Parent $PSScriptRoot
$outputDir = Join-Path $clientDir 'build\web'

Push-Location $clientDir
try {
  # --no-web-resources-cdn: los recursos del motor se publican junto a la aplicación.
  & flutter build web --release --no-web-resources-cdn "--dart-define=API_BASE_URL=$ApiUrl"
  if ($LASTEXITCODE -ne 0) {
    Stop-Build "la compilación falló (código $LASTEXITCODE)"
  }
}
finally {
  Pop-Location
}

$scripts = @(Get-ChildItem -Path $outputDir -Filter '*.js' -Recurse -File)
if (-not ($scripts | Select-String -SimpleMatch -Pattern $ApiUrl -List)) {
  Stop-Build 'la salida no contiene la dirección de la API indicada'
}
if ($scripts | Select-String -SimpleMatch -Pattern 'localhost:3000' -List) {
  Stop-Build 'la salida todavía apunta a localhost:3000'
}
if (-not (Test-Path (Join-Path $outputDir 'aviso-privacidad.html'))) {
  Stop-Build 'la salida no incluye aviso-privacidad.html'
}

Write-Host "Compilación web correcta: $outputDir" -ForegroundColor Green
Write-Host "API configurada: $ApiUrl"
exit 0
