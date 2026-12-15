# Offline tests of tool mode (contract 1) for both engines. No SAP, no logon, nothing is written outside a temp folder.
# Needs Windows PowerShell 5.1 and cscript. Usage:  powershell -File maintainers\tests\run_tests.ps1 [-Engine all|rfc|gui] [-KeepScratch]
# The cases are data (cases.json); the fixtures are tiny projects (fixtures\); the engines under test are the ones in skills\ (copied to a scratch folder).
param([ValidateSet("all", "rfc", "gui", "builder")][string]$Engine = "all", [switch]$KeepScratch)
$ErrorActionPreference = "Stop"
$testsDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$repo = Split-Path -Parent (Split-Path -Parent $testsDir)   # the repository root: this folder is maintainers\tests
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
        $text = $original
        for ($k = 0; $k -lt @($c.replace).Count; $k += 2) { $text = $text.Replace([string]$c.replace[$k], [string]$c.replace[$k + 1]) }   # pairs: what to replace, by what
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

# The real run path of the RFC engine without SAP: lib\rfc.js is replaced by a stand-in (maintainers\tests\fixtures\rfc_stub), which counts logons and logoffs.
# The same requests (cases.json rfc.realRuns) are answered once per call (a logon for every call that gets that far) and by a serve-mode worker fed over its standard input (one logon for all).
function Get-ResultOf([string]$project, [string]$callId) {
    foreach ($rf in @(Get-ChildItem (Join-Path $project "out") -Recurse -Filter "result.json" -ErrorAction SilentlyContinue)) {
        $j = Get-Content $rf.FullName -Raw | ConvertFrom-Json
        if ($j.callId -eq $callId) { return $j }
    }
    return $null
}
function Assert-RealRun([string]$label, $c, $res) {
    $problems = @()
    if ($null -eq $res) { $problems += "no result.json" }
    else {
        if ($res.status -ne $c.status) { $problems += "status " + $res.status + ", expected " + $c.status }
        $all = $res.summary + " " + ($res.problems -join " ")
        foreach ($t in @($c.contains)) { if ($all.IndexOf([string]$t, [System.StringComparison]::OrdinalIgnoreCase) -lt 0) { $problems += "answer does not contain [" + $t + "]: " + $all } }
        foreach ($t in @($c.notContains)) { if ($null -ne $t -and $all.IndexOf([string]$t, [System.StringComparison]::OrdinalIgnoreCase) -ge 0) { $problems += "answer must not contain [" + $t + "]" } }
    }
    Check $label ($problems.Count -eq 0) ($problems -join "; ")
}
function New-StubProject([string]$name) {
    $def = $cases.rfc
    $p = New-Project $name $def
    Copy-Item (Join-Path $testsDir "fixtures\rfc_stub\rfc.js") (Join-Path $p "engine\lib\rfc.js") -Force
    New-Item -ItemType Directory -Path (Join-Path $p "in") -Force | Out-Null
    return $p
}
function Test-RealRuns {
    Write-Host ""
    Write-Host "== RFC engine, real run path with a stand-in library (no SAP)"
    $runs = @($cases.rfc.realRuns)
    $project = New-StubProject "stub_percall"
    $n = 0
    foreach ($c in $runs) {
        $n++
        $f = Join-Path $project ("in\p" + $n + ".txt")
        Write-InputFile $f $c.input
        $null = Invoke-Runner $project @("/tool", "/in:$f")
        Assert-RealRun ("rfc per call: " + $c.name) $c (Get-ResultOf $project ([string]($c.input | Where-Object { $_ -like "callId=*" } | Select-Object -First 1)).Substring(7))
    }
    $log = @(Get-Content (Join-Path $project "stub_rfc.log"))
    $expected = @($runs | Where-Object { $_.logon }).Count
    Check "rfc per call: one logon and one logoff for every call that got that far" ((@($log | Where-Object { $_ -like "logon*" }).Count -eq $expected) -and (@($log | Where-Object { $_ -eq "logoff" }).Count -eq $expected)) ($log -join " / ")
    Check "rfc per call: no lock left behind" (-not (Test-Path (Join-Path $project "out\tool.lock")))

    $project = New-StubProject "stub_serve"
    # The worker as the MCP server starts it: cmd.exe writes its console into files, its standard input is a pipe the test holds.
    $info = New-Object System.Diagnostics.ProcessStartInfo
    $info.FileName = Join-Path $env:windir "System32\cmd.exe"
    $info.Arguments = '/c ""' + $cs + '" //nologo "' + (Join-Path $project "engine\runner.js") + '" /tool /serve >"' + (Join-Path $project "worker_console.txt") + '" 2>"' + (Join-Path $project "worker_errors.txt") + '""'
    $info.UseShellExecute = $false; $info.CreateNoWindow = $true; $info.RedirectStandardInput = $true; $info.RedirectStandardOutput = $true; $info.RedirectStandardError = $true
    $worker = [System.Diagnostics.Process]::Start($info)
    $pipe = New-Object System.IO.StreamWriter($worker.StandardInput.BaseStream)
    $pipe.AutoFlush = $true
    try {
        $pipe.WriteLine("this is not a call id!")   # ignored, the worker goes on
        $n = 0
        foreach ($c in $runs) {
            $n++
            $callId = ([string]($c.input | Where-Object { $_ -like "callId=*" } | Select-Object -First 1)).Substring(7)
            Write-InputFile (Join-Path $project ("in\" + $callId + ".txt")) $c.input   # complete first, then the id goes down the pipe
            $pipe.WriteLine($callId)
            $res = $null
            for ($w = 0; $w -lt 100 -and $null -eq $res; $w++) { $res = Get-ResultOf $project $callId; if ($null -eq $res) { Start-Sleep -Milliseconds 300 } }
            Assert-RealRun ("rfc serve: " + $c.name) $c $res
        }
        $log = @(Get-Content (Join-Path $project "stub_rfc.log"))
        Check "rfc serve: one logon for all requests, no logoff while the worker lives" ((@($log | Where-Object { $_ -like "logon*" }).Count -eq 1) -and (@($log | Where-Object { $_ -eq "logoff" }).Count -eq 0)) ($log -join " / ")
        Check "rfc serve: a line that is not a call id was ignored and no lock is left" ((-not $worker.HasExited) -and -not (Test-Path (Join-Path $project "out\tool.lock")))
        Check "rfc serve: every request has its own run folder" (@(Get-ChildItem (Join-Path $project "out") -Recurse -Filter "result.json").Count -eq $runs.Count)
    }
    finally {
        $pipe.Close()   # the end of the input: the worker logs off and ends
        $null = $worker.WaitForExit(20000)
    }
    Check "rfc serve: the worker ends when its standard input is closed" $worker.HasExited
    $log = @(Get-Content (Join-Path $project "stub_rfc.log"))
    Check "rfc serve: it logs off when it ends" (@($log | Where-Object { $_ -eq "logoff" }).Count -eq 1) ($log -join " / ")
    if (-not $worker.HasExited) { Stop-Process -Id $worker.Id -Force }
}

# TOOL.SYSTEMS after the logon (identify, RFC engine with the stand-in library): "DEV" allows every client, "DEV/200" only client 200. lib\tool.js is the same in both engines.
function Test-Systems {
    Write-Host ""
    Write-Host "== allowed systems (TOOL.SYSTEMS): SID alone or SID/CLIENT"
    $n = 0
    foreach ($c in $cases.systems) {
        $n++
        $project = New-StubProject ("stub_systems" + $n)
        $scenario = Join-Path $project "content\scenario.js"
        [System.IO.File]::WriteAllText($scenario, [System.IO.File]::ReadAllText($scenario).Replace('SYSTEMS: ["DEV"]', "SYSTEMS: [" + $c.systems + "]"), [System.Text.Encoding]::ASCII)
        [System.IO.File]::WriteAllText((Join-Path $project "fake_system.txt"), $c.live, [System.Text.Encoding]::ASCII)
        $f = Join-Path $project "in\y.txt"
        Write-InputFile $f @(("callId=y" + $n), "identify=true")
        $null = Invoke-Runner $project @("/tool", "/in:$f")
        $expect = [pscustomobject]@{ status = $c.status; contains = $(if ($c.status -eq "NOT RUN") { @("is not in TOOL.SYSTEMS", "nothing was run") } else { @() }) }
        Assert-RealRun ("systems: " + $c.name) $expect (Get-ResultOf $project ("y" + $n))
    }
}

function Test-Pin {
    Write-Host ""
    Write-Host "== system pin (lib\tool.js): a run only on the system the person confirmed"
    $tooljs = Join-Path $repo "skills\sap-rfc-automation\engine\lib\tool.js"
    $probe = Join-Path $testsDir "pin_probe.js"
    foreach ($c in $cases.pin) {
        $out = (& $cs //nologo $probe $tooljs $(if ($c.confirm -eq "") { "-" } else { $c.confirm }) $c.live | Out-String).Trim()
        $ok = if ($c.contains -eq "") { $out -eq "pin: []" } else { $out.StartsWith("pin: [") -and $out.IndexOf([string]$c.contains, [System.StringComparison]::OrdinalIgnoreCase) -ge 0 }
        Check ("pin: " + $c.name) $ok $out
    }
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
        Check ($key + " builder: a fresh tool folder has an empty out\ (the validation run of the publisher is removed)") (@(Get-ChildItem (Join-Path $tool "out") -Recurse -Force).Count -eq 0) ((@(Get-ChildItem (Join-Path $tool "out") -Recurse -Force | ForEach-Object { $_.Name })) -join ", ")
        $missing = @("engine\runner.js", "content\scenario.js", "system_parameters\DEV\global.js", "in", "out", "tool_manifest.json", "publish_log.jsonl", "README.txt", "verify.ps1", "mcp_server.ps1", "monitor.ps1", "mcp_tools.json") | Where-Object { -not (Test-Path (Join-Path $tool $_)) }
        Check ($key + " builder: the tool folder has its parts") (@($missing).Count -eq 0) ("missing: " + ($missing -join ", "))
        Check ($key + " builder: only the systems in TOOL.SYSTEMS are copied") ((Test-Path (Join-Path $tool "system_parameters\DEV")) -and -not (Test-Path (Join-Path $tool "system_parameters\PRD")))
        $mcp = [System.IO.File]::ReadAllText((Join-Path $tool "mcp_tools.json")) | ConvertFrom-Json
        Check ($key + " builder: mcp_tools.json defines connect, confirm, the run tool, result and file with the exposed keys") (((@($mcp.tools | ForEach-Object { $_.name }) -join ",") -eq "fixture_tool_connect,fixture_tool_confirm,fixture_tool,fixture_tool_result,fixture_tool_file,fixture_tool_close") -and (@($mcp.tools[2].inputSchema.properties.PSObject.Properties).Count -ge 1) -and ($mcp.tools[2].inputSchema.additionalProperties -eq $false) -and ($mcp.names.connect -eq "fixture_tool_connect") -and ($mcp.names.confirm -eq "fixture_tool_confirm") -and ($mcp.names.close -eq "fixture_tool_close") -and ($mcp.sessionSeconds -eq 300))
        $tail = $mcp.tools.Count - 1
        Check ($key + " builder: tools are annotated: run, result and file only read; connect, confirm and close change the session") (($mcp.tools[2].annotations.readOnlyHint -eq $true) -and ($mcp.tools[$tail - 1].annotations.readOnlyHint -eq $true) -and ($mcp.tools[$tail - 2].annotations.readOnlyHint -eq $true) -and ($mcp.tools[0].annotations.readOnlyHint -eq $false) -and ($mcp.tools[1].annotations.readOnlyHint -eq $false) -and ($mcp.tools[$tail].annotations.readOnlyHint -eq $false))
        Check ($key + " builder: the run tool description tells the AI not to replace a check that was NOT RUN by another tool") ($mcp.tools[2].description -match "do not replace the check by another tool or method unless the person agrees")
        $addHint = "SYSTEMS in the TOOL block of content\scenario.js in th"
        Check ($key + " builder: connect and the run tool tell the AI how a system is added in the tool folder (no absolute path), then close and connect") ($mcp.tools[0].description.Contains($addHint) -and $mcp.tools[2].description.Contains($addHint) -and $mcp.tools[2].description.Contains("fixture_tool_close and fixture_tool_connect again") -and $mcp.tools[2].description.Contains("when the tool was published: DEV") -and -not $mcp.tools[2].description.Contains($proj))
        $manifestPaths = @((Get-Content (Join-Path $tool "tool_manifest.json") -Raw | ConvertFrom-Json).files | ForEach-Object { $_.path })
        Check ($key + " builder: the adapter files are in the manifest") (($manifestPaths -contains "mcp_server.ps1") -and ($manifestPaths -contains "monitor.ps1") -and ($manifestPaths -contains "mcp_tools.json"))
        $readmeText = [System.IO.File]::ReadAllText((Join-Path $tool "README.txt"))
        Check ($key + " builder: README.txt has its lines and the client configuration") ((($readmeText -split "`r`n").Count -gt 20) -and ($readmeText -match '"mcpServers"') -and ($readmeText -match 'system_parameters\\DEV') -and $readmeText.Contains("no wildcard") -and $readmeText.Contains($addHint))
        $configBlock = [regex]::Match($readmeText, '(?s)(?<=\r\n)  \{\r\n    "mcpServers".*?\r\n  \}(?=\r\n)').Value -replace '(?m)^  ', ''
        $configJson = $null
        try { $configJson = $configBlock | ConvertFrom-Json } catch { }
        Check ($key + " builder: the client configuration in README.txt is valid JSON, tidily formatted (no runs of spaces)") (($null -ne $configJson) -and (@($configJson.mcpServers.fixture_tool.args).Count -eq 3) -and ($configJson.mcpServers.fixture_tool.args[2] -like "*mcp_server.ps1") -and ($configBlock -notmatch '\S {3,}\S')) $configBlock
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

        # AS_TOOLS "per_item": one run tool per item of SELECT, each with its own exposed values and a fixed only; no tool for the whole scenario.
        $perItemScenario = $projectScenario
        for ($k = 0; $k -lt @($def.perItem.replace).Count; $k += 2) { $perItemScenario = $perItemScenario.Replace([string]$def.perItem.replace[$k], [string]$def.perItem.replace[$k + 1]) }
        [System.IO.File]::WriteAllText((Join-Path $proj "content\scenario.js"), $perItemScenario, [System.Text.Encoding]::ASCII)
        $tools4 = Join-Path $base "tools4"
        $o = & powershell.exe @psArgs $pub -Project $proj -ToolsRoot $tools4 | Out-String
        Check ($key + " builder per_item: publishes") (($LASTEXITCODE -eq 0) -and ($o -match "PUBLISHED ")) ($o.Trim())
        $tool4 = Join-Path $tools4 "fixture_tool"
        if (Test-Path (Join-Path $tool4 "mcp_tools.json")) {
            $mcp4 = [System.IO.File]::ReadAllText((Join-Path $tool4 "mcp_tools.json")) | ConvertFrom-Json
            Check ($key + " builder per_item: one run tool per item, then the result and file tools") ((@($mcp4.tools | ForEach-Object { $_.name }) -join ",") -eq (@($def.perItem.tools) -join ","))
            foreach ($t in $def.perItem.keys.PSObject.Properties) {
                $schema = ($mcp4.tools | Where-Object { $_.name -eq $t.Name }).inputSchema
                $names = @($schema.properties.PSObject.Properties | ForEach-Object { $_.Name }) -join ","
                Check ($key + " builder per_item: " + $t.Name + " offers only its own values") (($names -eq $t.Value) -and ($schema.additionalProperties -eq $false)) ("offers [" + $names + "]")
            }
            foreach ($t in $def.perItem.only.PSObject.Properties) {
                Check ($key + " builder per_item: " + $t.Name + " is listed to run only " + $t.Value) ($mcp4.runs.($t.Name).only -ceq $t.Value)
            }
            Check ($key + " builder per_item: no run tool for the whole scenario") (-not ($mcp4.runs.PSObject.Properties.Name -contains "fixture_tool"))
            $readme4 = [System.IO.File]::ReadAllText((Join-Path $tool4 "README.txt"))
            Check ($key + " builder per_item: the README lists the tools") ($readme4 -match ($def.perItem.tools[0] + ", " + $def.perItem.tools[1]))
        }
        [System.IO.File]::WriteAllText((Join-Path $proj "content\scenario.js"), $projectScenario, [System.Text.Encoding]::ASCII)

        # SESSION_MINUTES (generator field): how long an unused session stays open; default 5, between 1 and 60.
        [System.IO.File]::WriteAllText((Join-Path $proj "content\scenario.js"), $projectScenario.Replace('MODE: "read",', 'MODE: "read", SESSION_MINUTES: 99,'), [System.Text.Encoding]::ASCII)
        $o = & powershell.exe @psArgs $pub -Project $proj -ToolsRoot (Join-Path $base "tools5") | Out-String
        Check ($key + " builder: a session length above 60 minutes is refused") (($LASTEXITCODE -eq 1) -and ($o -match "SESSION_MINUTES must be between 1 and 60")) ($o.Trim())
        [System.IO.File]::WriteAllText((Join-Path $proj "content\scenario.js"), $projectScenario.Replace('MODE: "read",', 'MODE: "read", SESSION_MINUTES: 2,'), [System.Text.Encoding]::ASCII)
        $o = & powershell.exe @psArgs $pub -Project $proj -ToolsRoot (Join-Path $base "tools6") | Out-String
        $mcp6 = if (Test-Path (Join-Path $base "tools6\fixture_tool\mcp_tools.json")) { [System.IO.File]::ReadAllText((Join-Path $base "tools6\fixture_tool\mcp_tools.json")) | ConvertFrom-Json } else { $null }
        Check ($key + " builder: SESSION_MINUTES sets the idle time of the session") (($LASTEXITCODE -eq 0) -and ($null -ne $mcp6) -and ($mcp6.sessionSeconds -eq 120)) ($o.Trim())
        [System.IO.File]::WriteAllText((Join-Path $proj "content\scenario.js"), $projectScenario, [System.Text.Encoding]::ASCII)
    }
}

# The published tool folders of example-projects (the *_mcp examples) are checked by hashes of their bytes: they must still be what publishing wrote.
function Test-Examples {
    Write-Host ""
    Write-Host "== published tool folders in example-projects"
    foreach ($example in Get-ChildItem (Join-Path $repo "example-projects") -Directory -Filter "*_mcp") {
        foreach ($tool in Get-ChildItem $example.FullName -Directory | Where-Object { Test-Path (Join-Path $_.FullName "tool_manifest.json") }) {
            $v = & powershell.exe -NoProfile -File (Join-Path $tool.FullName "verify.ps1") | Out-String
            Check ("examples: " + $example.Name + "\" + $tool.Name + " is unchanged since publishing (verify.ps1)") (($LASTEXITCODE -eq 0) -and ($v -match "unchanged")) ($v.Trim())
        }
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
    if ($Engine -eq "all" -or $Engine -eq "rfc") { Test-RealRuns; Test-Systems }
    if ($Engine -eq "all") { Test-Lock; Test-Pin; Test-Examples }
    if ($Engine -eq "all" -or $Engine -eq "builder") { Test-Builder }
}
finally {
    if (-not $KeepScratch) { try { Remove-Item $scratch -Recurse -Force -Confirm:$false } catch { Write-Host ("note: the scratch folder " + $scratch + " could not be removed") } }
    else { Write-Host ("scratch folder kept: " + $scratch) }
}

Write-Host ""
Write-Host ("passed: " + $script:pass + "   failed: " + $script:fail)
if ($script:fail -gt 0) { exit 1 } else { exit 0 }
