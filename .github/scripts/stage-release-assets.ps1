param(
  [string]$ReleaseTag = "",
  [string]$TauriConfigPath = "src-tauri/tauri.conf.json",
  [string]$PortablePath = "src-tauri/target/release/linkstructure-dsa-visualizer.exe",
  [string]$NsisBundleDir = "src-tauri/target/release/bundle/nsis",
  [string]$OutDir = "release-artifacts"
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $TauriConfigPath)) {
  throw "Tauri config not found at $TauriConfigPath"
}

$tauriConfig = Get-Content -Path $TauriConfigPath -Raw | ConvertFrom-Json
$productSlug = ($tauriConfig.productName.Trim() -replace '\s+', '-')
if ([string]::IsNullOrWhiteSpace($productSlug)) {
  throw "productName in $TauriConfigPath must not be empty"
}

$version = ($ReleaseTag.Trim() -replace '^v', '')
if ([string]::IsNullOrWhiteSpace($version)) {
  $version = [string]$tauriConfig.version
}
if ([string]::IsNullOrWhiteSpace($version)) {
  throw "Could not determine release version from tag or $TauriConfigPath"
}

$defaultArch = switch ($env:PROCESSOR_ARCHITECTURE) {
  "AMD64" { "x64" }
  "ARM64" { "arm64" }
  "x86"   { "x86" }
  default { "x64" }
}

if (Test-Path $OutDir) {
  Remove-Item -Recurse -Force -Path $OutDir
}
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

$installers = @(Get-ChildItem -Path $NsisBundleDir -Filter "*.exe" -ErrorAction SilentlyContinue)
if ($installers.Count -eq 0) {
  throw "Expected at least one NSIS installer .exe in $NsisBundleDir"
}

$archForPortable = $defaultArch
foreach ($inst in $installers) {
  $instArch = $defaultArch
  if ($inst.Name -match '_([A-Za-z0-9]+)-setup\.exe$') {
    $instArch = $matches[1]
    $archForPortable = $instArch
  }
  $setupName = "${productSlug}_${version}_${instArch}-setup.exe"
  Copy-Item -Path $inst.FullName -Destination (Join-Path $OutDir $setupName)
}

if (-not (Test-Path $PortablePath)) {
  throw "Expected portable executable at $PortablePath"
}

$portableName = "${productSlug}_${version}_${archForPortable}-portable.exe"
Copy-Item -Path $PortablePath -Destination (Join-Path $OutDir $portableName)

Get-ChildItem -Path $OutDir
