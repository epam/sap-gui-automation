# verify_tool.ps1 - is a published tool folder unchanged since publishing? Compares engine\, content\ and system_parameters\ with tool_manifest.json.
# Windows PowerShell 5.1.   Usage:  powershell -File verify.ps1 [-Tool <tool folder>]      (the copy in a tool folder checks that folder)
# Exit code 0 = unchanged, 1 = something changed, was added or is missing.
param([string]$Tool = $PSScriptRoot)
$ErrorActionPreference = "Stop"
if (-not (Test-Path $Tool)) { Write-Host ("ERROR: tool folder not found: " + $Tool); exit 1 }
$Tool = (Get-Item $Tool).FullName.TrimEnd("\")   # the long path name, as the file listing returns it
$manifestFile = Join-Path $Tool "tool_manifest.json"
if (-not (Test-Path $manifestFile)) { Write-Host ("ERROR: no tool_manifest.json in " + $Tool); exit 1 }
$manifest = Get-Content $manifestFile -Raw | ConvertFrom-Json
$known = @{}
$problems = @()
foreach ($f in @($manifest.files)) {
    $known[[string]$f.path] = $true
    $p = Join-Path $Tool $f.path
    if (-not (Test-Path $p)) { $problems += ("missing:  " + $f.path); continue }
    if ((Get-FileHash $p -Algorithm SHA256).Hash -ne $f.sha256) { $problems += ("changed:  " + $f.path) }
}
foreach ($d in "engine", "content", "system_parameters") {
    $root = Join-Path $Tool $d
    if (-not (Test-Path $root)) { continue }
    foreach ($f in Get-ChildItem $root -Recurse -File) {
        $rel = $f.FullName.Substring($Tool.Length + 1)
        if (-not $known.ContainsKey($rel)) { $problems += ("added:    " + $rel) }
    }
}
if ($problems.Count -eq 0) { Write-Host ("OK: " + $manifest.tool + ", publish id " + $manifest.publishId + ": " + @($manifest.files).Count + " files, unchanged since publishing"); exit 0 }
Write-Host ("CHANGED since publishing (" + $manifest.tool + ", publish id " + $manifest.publishId + "):")
$problems | ForEach-Object { Write-Host ("  " + $_) }
exit 1
