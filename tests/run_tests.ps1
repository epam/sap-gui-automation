# Offline tests of tool mode (contract 1) for both engines. No SAP, no logon, nothing is written outside a temp folder.
# Needs Windows PowerShell 5.1 and cscript. Usage:  powershell -File tests\run_tests.ps1 [-Engine all|rfc|gui] [-KeepScratch]
# The cases are data (cases.json); the fixtures are tiny projects (fixtures\); the engines under test are the ones in skills\ (copied to a scratch folder).
param([ValidateSet("all", "rfc", "gui", "builder")][string]$Engine = "all", [switch]$KeepScratch)
$ErrorActionPreference = "Stop"
$testsDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$repo = Split-Path -Parent $testsDir
$cs = Join-Path $env:windir "System32\cscript.exe"
$cases = Get-Content (Join-Path $testsDir "cases.json") -Raw | ConvertFrom-Json
$scratch = Join-Path ([System.IO.Path]::GetTempPath()) ("sap_tool_tests_" + [guid]::NewGuid().ToString("N").Substring(0, 8))
New-Item -ItemType Directory -Path $scratch | Out-Null
$script:pass = 0
$script:fail = 0

function Check([string]$name, [bool]$ok, [string]$detail = "") {
    if ($ok) { $script:pass++; Write-Host ("PASS  " + $name) }
    else { $script:fail++; Write-Host ("FAIL  " + $name) -ForegroundColor Red; if ($detail -ne "") { Write-Host ("      " + $detail) -ForegroundColor Red } }
}

# '<a*300>' in a case becomes the character a, 300 times.
function Expand-Line([string]$line) {
    $ev = [System.Text.RegularExpressions.MatchEvaluator]{ param($m) ([string]$m.Groups[1].Value) * [int]$m.Groups[2].Value }
    return [regex]::Replace($line, '<(.)\*(\d+)>', $ev)
}

function Write-InputFile([string]$path, $lines) {
    $text = ((@($lines) | ForEach-Object { Expand-Line $_ }) -join "`r`n") + "`r`n"
    [System.IO.File]::WriteAllText($path, $text, [System.Text.Encoding]::ASCII)
}

function Invoke-Runner([string]$project, [string[]]$arguments) {
    $out = & $cs //nologo (Join-Path $project "engine\runner.js") @arguments | Out-String
    return [pscustomobject]@{ Code = $LASTEXITCODE; Text = $out }
}

function Assert-Result([string]$label, $r, [int]$exit, $contains, $notContains = $null) {
    $problems = @()
    if ($r.Code -ne $exit) { $problems += "exit code " + $r.Code + ", expected " + $exit }
    foreach ($c in @($contains)) { if ($r.Text.IndexOf([string]$c, [System.StringComparison]::OrdinalIgnoreCase) -lt 0) { $problems += "output does not contain [" + $c + "]" } }
    foreach ($c in @($notContains)) { if ($null -ne $c -and $r.Text.IndexOf([string]$c, [System.StringComparison]::OrdinalIgnoreCase) -ge 0) { $problems += "output must not contain [" + $c + "]" } }
    $detail = ""
    if ($problems.Count -gt 0) { $detail = ($problems -join "; ") + " | output: " + ($r.Text -replace "\s+", " ").Trim() }
    if ($detail.Length -gt 400) { $detail = $detail.Substring(0, 400) + "..." }
    Check $label ($problems.Count -eq 0) $detail
}

function New-Project([string]$name, $def) {
    $p = Join-Path $scratch $name
    New-Item -ItemType Directory -Path $p | Out-Null
    Copy-Item (Join-Path $repo $def.engine) (Join-Path $p "engine") -Recurse
    Copy-Item (Join-Path $repo (Join-Path $def.fixture "content")) (Join-Path $p "content") -Recurse
    New-Item -ItemType Directory -Path (Join-Path $p "in") | Out-Null
    return $p
}

function Test-Engine([string]$key) {
    $def = $cases.$key
    Write-Host ""
    Write-Host ("== " + $key + " engine")
    $project = New-Project $key $def
    $okFile = Join-Path $project "in\ok.txt"
    Write-InputFile $okFile $def.okInput

    $n = 0
    foreach ($c in $def.validate) {
        $n++
        $f = Join-Path $project ("in\v" + $n + ".txt")
        Write-InputFile $f $c.input
        Assert-Result ($key + " validate: " + $c.name) (Invoke-Runner $project @("/tool", "/validate", "/in:$f")) $c.exit $c.contains $c.notContains
    }

    foreach ($c in $def.options) {
        $a = @($c.args | ForEach-Object { if ($_ -eq "{in}") { "/in:$okFile" } else { $_ } })
        Assert-Result ($key + " options: " + $c.name) (Invoke-Runner $project $a) $c.exit $c.contains
    }

    $scenario = Join-Path $project "content\scenario.js"
    $original = [System.IO.File]::ReadAllText($scenario)
    foreach ($c in $def.blocks) {
        $text = $original.Replace([string]$c.replace[0], [string]$c.replace[1])
        if ($text -ceq $original) { Check ($key + " block: " + $c.name) $false "the replacement did not change the fixture scenario"; continue }
        [System.IO.File]::WriteAllText($scenario, $text, [System.Text.Encoding]::ASCII)
        $blockInput = $okFile
        if ($c.input) {
            $blockInput = Join-Path $project ("in\block_" + [guid]::NewGuid().ToString("N").Substring(0, 6) + ".txt")
            Write-InputFile $blockInput $c.input
        }
        Assert-Result ($key + " block: " + $c.name) (Invoke-Runner $project @("/tool", "/validate", "/in:$blockInput")) $c.exit $c.contains
    }
    [System.IO.File]::WriteAllText($scenario, $original, [System.Text.Encoding]::ASCII)

    Assert-Result ($key + " normal run is not affected: /validate without /tool") (Invoke-Runner $project @("/validate")) $def.normalValidate.exit $def.normalValidate.contains

    # Real runs that must be rejected before anything is touched: each leaves result.json and a ledger line, no lock, and its own run folder.
    $count = 0
    foreach ($c in $def.rejectedRuns) {
        $count++
        $f = Join-Path $project ("in\r" + $count + ".txt")
        Write-InputFile $f $c.input
        $r = Invoke-Runner $project @("/tool", "/in:$f")
        $callId = ([string]($c.input | Where-Object { $_ -like "callId=*" } | Select-Object -First 1)).Substring(7)
        $res = $null
        $files = @(Get-ChildItem (Join-Path $project "out") -Recurse -Filter "result.json" -ErrorAction SilentlyContinue)
        foreach ($rf in $files) { $j = Get-Content $rf.FullName -Raw | ConvertFrom-Json; if ($j.callId -eq $callId) { $res = $j } }
        $problems = @()
        if ($r.Code -ne 2) { $problems += "exit code " + $r.Code + ", expected 2" }
        if ($r.Text -notmatch "RESULT .*result\.json") { $problems += "no RESULT line" }
        if ($null -eq $res) { $problems += "no result.json for callId " + $callId }
        else {
            if ($res.status -ne $c.status) { $problems += "status " + $res.status + ", expected " + $c.status }
            if ($res.toolContract -ne 1) { $problems += "toolContract is not 1" }
            foreach ($t in @($c.contains)) { if ((($res.problems -join " ").IndexOf([string]$t, [System.StringComparison]::OrdinalIgnoreCase)) -lt 0) { $problems += "problems do not contain [" + $t + "]" } }
            if (-not (Test-Path (Join-Path $res.folder "input.txt"))) { $problems += "input.txt was not copied into the run folder" }
        }
        Check ($key + " rejected run: " + $c.name) ($problems.Count -eq 0) ($problems -join "; ")
    }
    $files = @(Get-ChildItem (Join-Path $project "out") -Recurse -Filter "result.json" -ErrorAction SilentlyContinue)
    Check ($key + " rejected runs: one result.json in its own folder per call") ($files.Count -eq $count) ("found " + $files.Count + ", expected " + $count)
    $ledger = Join-Path $project "out\tool_ledger.jsonl"
    $lines = 0; if (Test-Path $ledger) { $lines = @(Get-Content $ledger).Count }
    Check ($key + " rejected runs: one ledger line per call") ($lines -eq $count) ("found " + $lines + ", expected " + $count)
    Check ($key + " rejected runs: no lock left behind") (-not (Test-Path (Join-Path $project "out\tool.lock")))
}

function Test-Lock {
    Write-Host ""
    Write-Host "== lock (lib\tool.js)"
    $tooljs = Join-Path $repo "skills\sap-rfc-automation\engine\lib\tool.js"
    $probe = Join-Path $testsDir "lock_probe.js"
    $out = Join-Path $scratch "lock_out"
    $argLine = '//nologo "' + $probe + '" "' + $tooljs + '" "' + $out + '" '
    $holder = Start-Process -FilePath $cs -ArgumentList ($argLine + "30") -PassThru -WindowStyle Hidden
    Start-Sleep -Seconds 3
    $second = (& $cs //nologo $probe $tooljs $out 0 | Out-String)
    Check "lock: a second run is refused while the first is alive" ($second -match "ok=false") $second.Trim()
    Stop-Process -Id $holder.Id -Force
    Start-Sleep -Seconds 1
    $third = (& $cs //nologo $probe $tooljs $out 0 | Out-String)
    Check "lock: a lock left by a killed run is taken over at once" (($third -match "ok=true") -and ($third -match "interrupted run")) $third.Trim()
    Check "lock: the lock is released after a normal finish" (-not (Test-Path (Join-Path $out "tool.lock")))
}

function Test-Builder {
    Write-Host ""
    Write-Host "== tool builder (scripts\publish_tool.ps1 and verify.ps1)"
    $pub = Join-Path $repo "skills\sap-tool-builder\scripts\publish_tool.ps1"
    $psArgs = @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File")
    foreach ($key in "rfc", "gui") {
        $def = $cases.$key
        $base = Join-Path $scratch ("builder_" + $key)
        $proj = Join-Path $base "project"
        $tools = Join-Path $base "tools"
        New-Item -ItemType Directory -Path $proj -Force | Out-Null
        Copy-Item (Join-Path $repo $def.engine) (Join-Path $proj "engine") -Recurse
        Copy-Item (Join-Path $repo (Join-Path $def.fixture "content")) (Join-Path $proj "content") -Recurse
        foreach ($sid in "DEV", "PRD") {
            $d = Join-Path $proj ("system_parameters\" + $sid)
            New-Item -ItemType Directory -Path $d -Force | Out-Null
            [System.IO.File]::WriteAllText((Join-Path $d "global.js"), "var PARAMS = {};`r`n", [System.Text.Encoding]::ASCII)
        }
        $projectScenario = [System.IO.File]::ReadAllText((Join-Path $proj "content\scenario.js"))

        $o = & powershell.exe @psArgs $pub -Project $proj -ToolsRoot $tools | Out-String
        Check ($key + " builder: system parameters of an allowed system without the switch: refused, nothing published") (($LASTEXITCODE -eq 1) -and ($o -match "IncludeSystemParameters") -and -not (Test-Path (Join-Path $tools "fixture_tool"))) ($o.Trim())
        $o = & powershell.exe @psArgs $pub -Project $proj -ToolsRoot $tools -IncludeSystemParameters | Out-String
        Check ($key + " builder: publishes a project") (($LASTEXITCODE -eq 0) -and ($o -match "PUBLISHED ")) ($o.Trim())
        $tool = Join-Path $tools "fixture_tool"
        $missing = @("engine\runner.js", "content\scenario.js", "system_parameters\DEV\global.js", "in", "out", "tool_manifest.json", "publish_log.jsonl", "README.txt", "verify.ps1", "mcp_server.ps1", "monitor.ps1", "mcp_tools.json") | Where-Object { -not (Test-Path (Join-Path $tool $_)) }
        Check ($key + " builder: the tool folder has its parts") (@($missing).Count -eq 0) ("missing: " + ($missing -join ", "))
        Check ($key + " builder: only the systems in TOOL.SYSTEMS are copied") ((Test-Path (Join-Path $tool "system_parameters\DEV")) -and -not (Test-Path (Join-Path $tool "system_parameters\PRD")))
        $mcp = [System.IO.File]::ReadAllText((Join-Path $tool "mcp_tools.json")) | ConvertFrom-Json
        Check ($key + " builder: mcp_tools.json defines the three tools with the exposed keys") (((@($mcp.tools | ForEach-Object { $_.name }) -join ",") -eq "fixture_tool,fixture_tool_result,fixture_tool_file") -and (@($mcp.tools[0].inputSchema.properties.PSObject.Properties).Count -ge 1) -and ($mcp.tools[0].inputSchema.additionalProperties -eq $false))
        $manifestPaths = @((Get-Content (Join-Path $tool "tool_manifest.json") -Raw | ConvertFrom-Json).files | ForEach-Object { $_.path })
        Check ($key + " builder: the adapter files are in the manifest") (($manifestPaths -contains "mcp_server.ps1") -and ($manifestPaths -contains "monitor.ps1") -and ($manifestPaths -contains "mcp_tools.json"))
        $readmeText = [System.IO.File]::ReadAllText((Join-Path $tool "README.txt"))
        Check ($key + " builder: README.txt has its lines and the client configuration") ((($readmeText -split "`r`n").Count -gt 20) -and ($readmeText -match '"mcpServers"') -and ($readmeText -match 'system_parameters\\DEV'))
        Check ($key + " builder: the publish log names the system parameters carried") ((Get-Content (Join-Path $tool "publish_log.jsonl") -Raw) -match '"systemParameters":\s*\[?"DEV"')
        $manifest = Get-Content (Join-Path $tool "tool_manifest.json") -Raw | ConvertFrom-Json
        $publishedScenario = [System.IO.File]::ReadAllText((Join-Path $tool "content\scenario.js"))
        Check ($key + " builder: a new publish id is written into the published copy only") (($publishedScenario -match ('PUBLISH_ID: "' + $manifest.publishId + '"')) -and ($projectScenario -match 'PUBLISH_ID: "fixture-1"') -and ([System.IO.File]::ReadAllText((Join-Path $proj "content\scenario.js")) -ceq $projectScenario))
        $v = & powershell.exe @psArgs (Join-Path $tool "verify.ps1") | Out-String
        Check ($key + " builder: verify.ps1 accepts the fresh folder") (($LASTEXITCODE -eq 0) -and ($v -match "unchanged")) ($v.Trim())

        $in = Join-Path $tool "in\c1.txt"
        Write-InputFile $in @("callId=c1")
        $r = Invoke-Runner $tool @("/tool", "/validate", "/in:$in")
        Assert-Result ($key + " builder: the published copy accepts a call") $r 0 @("are valid")

        Add-Content (Join-Path $tool "content\scenario.js") "// changed"
        New-Item -ItemType File -Path (Join-Path $tool "engine\extra.js") | Out-Null
        $v = & powershell.exe @psArgs (Join-Path $tool "verify.ps1") | Out-String
        Check ($key + " builder: verify.ps1 finds a changed and an added file") (($LASTEXITCODE -eq 1) -and ($v -match "changed:\s+content\\scenario.js") -and ($v -match "added:\s+engine\\extra.js")) ($v.Trim())

        [System.IO.File]::WriteAllText((Join-Path $tool "out\keep.txt"), "x", [System.Text.Encoding]::ASCII)
        Start-Sleep -Seconds 1
        $o = & powershell.exe @psArgs $pub -Project $proj -ToolsRoot $tools -IncludeSystemParameters | Out-String
        Check ($key + " builder: publishing again keeps out\ and replaces the published folders") (($LASTEXITCODE -eq 0) -and (Test-Path (Join-Path $tool "out\keep.txt")) -and -not (Test-Path (Join-Path $tool "engine\extra.js")))
        Check ($key + " builder: one publish log line per publishing") (@(Get-Content (Join-Path $tool "publish_log.jsonl")).Count -eq 2)
        $v = & powershell.exe @psArgs (Join-Path $tool "verify.ps1") | Out-String
        Check ($key + " builder: verify.ps1 accepts the republished folder") ($LASTEXITCODE -eq 0) ($v.Trim())

        # Refusals: the engine rejects the block (nothing is published), the folders overlap.
        [System.IO.File]::WriteAllText((Join-Path $proj "content\scenario.js"), $projectScenario.Replace('MODE: "read"', 'MODE: "change"'), [System.Text.Encoding]::ASCII)
        $tools2 = Join-Path $base "tools2"
        $o = & powershell.exe @psArgs $pub -Project $proj -ToolsRoot $tools2 | Out-String
        Check ($key + " builder: refuses when the engine rejects the TOOL block, publishes nothing") (($LASTEXITCODE -eq 1) -and ($o -match "rejects") -and -not (Test-Path (Join-Path $tools2 "fixture_tool"))) ($o.Trim())
        [System.IO.File]::WriteAllText((Join-Path $proj "content\scenario.js"), $projectScenario, [System.Text.Encoding]::ASCII)
        $o = & powershell.exe @psArgs $pub -Project $proj -ToolsRoot $proj -IncludeSystemParameters | Out-String
        Check ($key + " builder: refuses a tools root that overlaps the project") (($LASTEXITCODE -eq 1) -and ($o -match "separate folders")) ($o.Trim())

        # A tool without system parameters (the normal case): only a folder of a system the tool may not run on exists, then none at all.
        Remove-Item (Join-Path $proj "system_parameters\DEV") -Recurse -Force
        $tools3 = Join-Path $base "tools3"
        $o = & powershell.exe @psArgs $pub -Project $proj -ToolsRoot $tools3 | Out-String
        Check ($key + " builder: a folder only for a system that is not allowed does not stop publishing and is not copied") (($LASTEXITCODE -eq 0) -and -not (Test-Path (Join-Path $tools3 "fixture_tool\system_parameters"))) ($o.Trim())
        Check ($key + " builder: the README says the tool carries no system-specific values") ([System.IO.File]::ReadAllText((Join-Path $tools3 "fixture_tool\README.txt")) -match "carries no system-specific values")
        Check ($key + " builder: no export file is left in the temp folder") (@(Get-ChildItem ([System.IO.Path]::GetTempPath()) -Filter "publish_block_*" -ErrorAction SilentlyContinue).Count -eq 0)
    }
}

function Test-Static {
    Write-Host ""
    Write-Host "== static checks on the engines"
    $a = Join-Path $repo "skills\sap-rfc-automation\engine\lib\tool.js"
    $b = Join-Path $repo "skills\sap-gui-automation\engine\lib\tool.js"
    $ta = [System.IO.File]::ReadAllText($a) -replace "`r", ""
    $tb = [System.IO.File]::ReadAllText($b) -replace "`r", ""
    Check "static: lib\tool.js is identical in both skills" ($ta -ceq $tb)
    foreach ($f in Get-ChildItem (Join-Path $repo "skills\sap-tool-builder") -Recurse -File) {
        $bad = @([System.IO.File]::ReadAllBytes($f.FullName) | Where-Object { $_ -gt 127 }).Count
        Check ("static: ASCII only: sap-tool-builder\" + $f.FullName.Substring($f.FullName.IndexOf("sap-tool-builder\") + 17)) ($bad -eq 0) ($bad.ToString() + " byte(s) above 127")
    }
    foreach ($skill in "sap-rfc-automation", "sap-gui-automation") {
        foreach ($f in Get-ChildItem (Join-Path $repo ("skills\" + $skill + "\engine")) -Recurse -Filter "*.js") {
            $abbrev = @(Select-String -Path $f.FullName -Pattern '\bctx\b|[a-z]Ctx\b' | ForEach-Object { $_.LineNumber })
            Check ("static: readable names, no ctx: " + $skill + "\engine\" + $f.FullName.Substring($f.FullName.IndexOf("\engine\") + 8)) ($abbrev.Count -eq 0) ("ctx on line(s) " + ($abbrev -join ", "))
            $bad = @([System.IO.File]::ReadAllBytes($f.FullName) | Where-Object { $_ -gt 127 }).Count
            Check ("static: ASCII only: " + $skill + "\engine\" + $f.FullName.Substring($f.FullName.IndexOf("\engine\") + 8)) ($bad -eq 0) ($bad.ToString() + " byte(s) above 127")
        }
    }
}

try {
    Test-Static
    if ($Engine -eq "all" -or $Engine -eq "rfc") { Test-Engine "rfc" }
    if ($Engine -eq "all" -or $Engine -eq "gui") { Test-Engine "gui" }
    if ($Engine -eq "all") { Test-Lock }
    if ($Engine -eq "all" -or $Engine -eq "builder") { Test-Builder }
}
finally {
    if (-not $KeepScratch) { try { Remove-Item $scratch -Recurse -Force -Confirm:$false } catch { Write-Host ("note: the scratch folder " + $scratch + " could not be removed") } }
    else { Write-Host ("scratch folder kept: " + $scratch) }
}

Write-Host ""
Write-Host ("passed: " + $script:pass + "   failed: " + $script:fail)
if ($script:fail -gt 0) { exit 1 } else { exit 0 }
