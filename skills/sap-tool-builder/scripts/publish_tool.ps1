# publish_tool.ps1 - publishes a verified project as a tool folder (tool mode contract 1). Deterministic: no AI, no SAP, no logon.
# Windows PowerShell 5.1.   Usage:
#   powershell -File publish_tool.ps1 -Project <project folder> [-ToolsRoot <folder>]
# The project must have engine\ (with lib\tool.js), content\scenario.js with a TOOL block, and may have system_parameters\<SID>\.
# It is checked first with  runner.js /tool /validate  (nothing is published when the engine rejects it). The tool folder is
#   <ToolsRoot>\<TOOL.NAME>\  engine\  content\  system_parameters\<SID>\ (only the systems in TOOL.SYSTEMS)  in\  out\  tool_manifest.json  publish_log.jsonl  README.txt  verify.ps1
# Publishing again replaces engine\, content\ and system_parameters\ and keeps in\, out\ and the log.
param(
    [Parameter(Mandatory = $true)][string]$Project,
    [string]$ToolsRoot = (Join-Path $env:USERPROFILE "sap_tools")
)
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$cs = Join-Path $env:windir "System32\cscript.exe"

function Fail([string]$text) { Write-Host ("ERROR: " + $text) -ForegroundColor Red; exit 1 }
# Files are read and written byte for byte (ISO-8859-1), so nothing in them changes except what we replace.
function Read-Bytes([string]$path) { return [System.Text.Encoding]::GetEncoding(28591).GetString([System.IO.File]::ReadAllBytes($path)) }
function Write-Bytes([string]$path, [string]$text) { [System.IO.File]::WriteAllBytes($path, [System.Text.Encoding]::GetEncoding(28591).GetBytes($text)) }
function Write-Ascii([string]$path, [string]$text) { [System.IO.File]::WriteAllText($path, $text, [System.Text.Encoding]::ASCII) }
function Invoke-Validate([string]$dir, [string]$probe) {
    $out = & $cs //nologo (Join-Path $dir "engine\runner.js") /tool /validate "/in:$probe" | Out-String
    return [pscustomobject]@{ Code = $LASTEXITCODE; Text = $out }
}

if (-not (Test-Path $Project)) { Fail ("project folder not found: " + $Project) }
$project = (Get-Item $Project).FullName.TrimEnd("\")   # Get-Item gives the long path name; a short (8.3) name would break the relative paths below
if (-not (Test-Path (Join-Path $project "engine\runner.js"))) { Fail ("no engine\runner.js in " + $project + ": this is not a project folder") }
if (-not (Test-Path (Join-Path $project "content\scenario.js"))) { Fail ("no content\scenario.js in " + $project + ": a tool is the scenario of a project") }
if (-not (Test-Path (Join-Path $project "engine\lib\tool.js"))) { Fail "the engine has no lib\tool.js: copy the engine of the current skill into the project first (RFC engine 0.4 or GUI engine 2.13, or newer)" }
if (Test-Path (Join-Path $project "engine\lib\rfc.js")) { $kind = "rfc" }
elseif (Test-Path (Join-Path $project "engine\lib\screen_capture.js")) { $kind = "gui" }
else { Fail "cannot tell whether this is an RFC or a GUI engine" }

# 1. The engine must accept the TOOL block (a probe call with only a call id).
$probe = Join-Path ([System.IO.Path]::GetTempPath()) ("publish_probe_" + [guid]::NewGuid().ToString("N").Substring(0, 8) + ".txt")
Write-Ascii $probe "callId=publish-check`r`n"
try {
    $v = Invoke-Validate $project $probe
    if ($v.Code -ne 0) { Fail ("the engine rejects the TOOL block or the project, nothing was published:`n" + $v.Text.Trim()) }
    $m = [regex]::Match($v.Text, '(?:Tool |\[tool\] )([a-z][a-z0-9_]*), call ')
    if (-not $m.Success) { Fail "the tool name could not be read from the validation output" }
    $name = $m.Groups[1].Value

    # 2. Which systems the tool may run on decides which system parameters are copied.
    $scenarioText = Read-Bytes (Join-Path $project "content\scenario.js")
    $sm = [regex]::Match($scenarioText, '(?m)^\s*SYSTEMS:\s*\[([^\]]*)\]')
    if (-not $sm.Success) { Fail "SYSTEMS was not found in the TOOL block" }
    $sids = @([regex]::Matches($sm.Groups[1].Value, '"([A-Z0-9]{3})(?:/[0-9]{3})?"') | ForEach-Object { $_.Groups[1].Value } | Select-Object -Unique)

    # 3. The tool folder.
    if (-not (Test-Path $ToolsRoot)) { New-Item -ItemType Directory -Path $ToolsRoot | Out-Null }
    $target = Join-Path (Get-Item $ToolsRoot).FullName.TrimEnd("\") $name
    if ($target.TrimEnd("\") -eq $project -or $target.StartsWith($project + "\", [System.StringComparison]::OrdinalIgnoreCase) -or $project.StartsWith($target + "\", [System.StringComparison]::OrdinalIgnoreCase)) {
        Fail ("the tool folder " + $target + " and the project " + $project + " must be separate folders")
    }
    $republish = Test-Path $target
    if ($republish) {
        foreach ($d in "engine", "content", "system_parameters") { $p = Join-Path $target $d; if (Test-Path $p) { Remove-Item $p -Recurse -Force -Confirm:$false } }
    } else { New-Item -ItemType Directory -Path $target | Out-Null }
    foreach ($d in "in", "out") { $p = Join-Path $target $d; if (-not (Test-Path $p)) { New-Item -ItemType Directory -Path $p | Out-Null } }
    Copy-Item (Join-Path $project "engine") (Join-Path $target "engine") -Recurse
    Copy-Item (Join-Path $project "content") (Join-Path $target "content") -Recurse
    $notCopied = @()
    $spSrc = Join-Path $project "system_parameters"
    if (Test-Path $spSrc) {
        foreach ($d in Get-ChildItem $spSrc -Directory) {
            if ($sids -ccontains $d.Name) {
                New-Item -ItemType Directory -Path (Join-Path $target "system_parameters") -Force | Out-Null
                Copy-Item $d.FullName (Join-Path $target ("system_parameters\" + $d.Name)) -Recurse
            } else { $notCopied += $d.Name }
        }
    }

    # 4. A new publish id in the published copy only (the development project is not touched).
    $id = Get-Date -Format "yyyyMMdd-HHmmss"
    $tScenario = Join-Path $target "content\scenario.js"
    $text = Read-Bytes $tScenario
    $new = [regex]::Replace($text, '(?m)^(\s*)PUBLISH_ID:\s*"[^"]*"', ('${1}PUBLISH_ID: "' + $id + '"'))
    if ($new -ceq $text) { Fail 'the TOOL block has no line PUBLISH_ID: "" (add it, the publisher fills it in)' }
    Write-Bytes $tScenario $new

    # 5. Manifest, log, readme, verify script.
    $files = @()
    foreach ($d in "engine", "content", "system_parameters") {
        $root = Join-Path $target $d
        if (Test-Path $root) {
            foreach ($f in Get-ChildItem $root -Recurse -File) { $files += [pscustomobject]@{ path = $f.FullName.Substring($target.Length + 1); sha256 = (Get-FileHash $f.FullName -Algorithm SHA256).Hash } }
        }
    }
    $manifest = [ordered]@{ toolContract = 1; tool = $name; publishId = $id; published = (Get-Date -Format "yyyy-MM-dd HH:mm:ss"); kind = $kind; files = $files }
    Write-Ascii (Join-Path $target "tool_manifest.json") (($manifest | ConvertTo-Json -Depth 4) + "`r`n")
    $manifestHash = (Get-FileHash (Join-Path $target "tool_manifest.json") -Algorithm SHA256).Hash
    $logLine = [ordered]@{ time = (Get-Date -Format "yyyy-MM-dd HH:mm:ss"); publishId = $id; user = $env:USERNAME; manifestSha256 = $manifestHash; files = $files.Count; project = $project }
    [System.IO.File]::AppendAllText((Join-Path $target "publish_log.jsonl"), (($logLine | ConvertTo-Json -Compress) + "`r`n"), [System.Text.Encoding]::ASCII)
    Copy-Item (Join-Path $here "verify_tool.ps1") (Join-Path $target "verify.ps1") -Force
    $readme = @(
        "Tool " + $name + " (" + $kind + " engine), published " + (Get-Date -Format "yyyy-MM-dd HH:mm:ss") + ", publish id " + $id,
        "",
        "This folder is a published SAP automation tool. It runs without any AI: a program (for example an AI assistant) writes an input file into in\ and starts",
        "  cscript //nologo engine\runner.js /tool /in:<input file>",
        "The engine checks the values against the TOOL block in content\scenario.js before anything is touched.",
        "",
        "What happened, without any assistant:",
        "  out\tool_ledger.jsonl   one line per call: time, call id, status, system, the values asked for, the run folder",
        "  out\<run folder>\      result.json, input.txt and the evidence of that call",
        "  publish_log.jsonl      one line per publishing",
        "",
        "Is this folder unchanged since publishing:  powershell -File verify.ps1",
        "Do not edit engine\, content\ or system_parameters\ here: change the development project and publish again.",
        "",
        "out\ contains SAP system data. Do not share it. Delete old run folders from time to time, but keep out\tool_ledger.jsonl."
    )
    Write-Ascii (Join-Path $target "README.txt") (($readme -join "`r`n") + "`r`n")

    # 6. The published copy must accept the same probe.
    $v2 = Invoke-Validate $target $probe
    if ($v2.Code -ne 0) { Fail ("the published copy rejects the probe call:`n" + $v2.Text.Trim()) }
}
finally { if (Test-Path $probe) { Remove-Item $probe -Force -Confirm:$false } }

Write-Host ("Tool " + $name + " (" + $kind + " engine), publish id " + $id + (& { if ($republish) { ", republished" } else { ", new" } }))
Write-Host ("Allowed systems: " + ($sids -join ", "))
if ($notCopied.Count -gt 0) { Write-Host ("System parameters not copied (not in TOOL.SYSTEMS): " + ($notCopied -join ", ")) }
Write-Host ("Files in the manifest: " + $files.Count)
Write-Host ("PUBLISHED " + $target)
exit 0
