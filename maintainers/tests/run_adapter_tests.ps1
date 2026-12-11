# Offline test of the MCP adapter of the tool builder (adapter\mcp_server.ps1). No SAP, no logon dialog:
#   phase A: an RFC tool with the real engine and a stand-in library (the worker logs on once; confirmation of the system, rejected and real runs, file tool);
#   phase B: the same tool with a fake engine (fake_engine_runner.js) for long runs, polling, file reading, a lost worker, restart and a moved folder;
#   phase C: a GUI tool (one engine process per call) with the fake engine;
#   phase D: per-item tools (AS_TOOLS per_item); phase E: Stop tool of the tray menu (its flag file) stops the server and its worker; phase F: the tray icon starts and is removed.
# Usage: powershell -File maintainers\tests\run_adapter_tests.ps1   (about 4 minutes; writes only into a temp folder)
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$repo = Split-Path -Parent (Split-Path -Parent $here)   # the repository root: this folder is maintainers\tests
$builder = Join-Path $repo "skills\sap-tool-builder"
$utf8 = New-Object System.Text.UTF8Encoding($false)
$base = Join-Path $env:TEMP ("adapter_test_" + [guid]::NewGuid().ToString("N").Substring(0, 6))
New-Item -ItemType Directory -Path $base | Out-Null
$cases = Get-Content (Join-Path $here "cases.json") -Raw | ConvertFrom-Json
$failures = 0
function Check($ok, [string]$what) { if ($ok) { Write-Host ("  ok    " + $what) } else { Write-Host ("  FAIL  " + $what); $script:failures++ } }

function Publish-Fixture([string]$name, [string]$engineSkill, [string]$fixture, [bool]$stub, $replacePairs = $null) {
    $project = Join-Path $base ($name + "_project")
    New-Item -ItemType Directory -Path $project | Out-Null
    Copy-Item (Join-Path $repo ("skills\" + $engineSkill + "\engine")) (Join-Path $project "engine") -Recurse
    Copy-Item (Join-Path $here ($fixture + "\content")) (Join-Path $project "content") -Recurse
    if ($stub) { Copy-Item (Join-Path $here "fixtures\rfc_stub\rfc.js") (Join-Path $project "engine\lib\rfc.js") -Force }
    if ($null -ne $replacePairs) {
        $scenarioFile = Join-Path $project "content\scenario.js"
        $text = [System.IO.File]::ReadAllText($scenarioFile)
        for ($k = 0; $k -lt @($replacePairs).Count; $k += 2) { $text = $text.Replace([string]$replacePairs[$k], [string]$replacePairs[$k + 1]) }
        [System.IO.File]::WriteAllText($scenarioFile, $text, [System.Text.Encoding]::ASCII)
    }
    & powershell -NoProfile -File (Join-Path $builder "scripts\publish_tool.ps1") -Project $project -ToolsRoot (Join-Path $base ($name + "_tools")) | Out-Null
    return (Join-Path $base ($name + "_tools\fixture_tool"))
}
# The same tool folder with the fake engine instead of the real one.
function Copy-WithFakeEngine([string]$toolFolder, [string]$name) {
    $copy = Join-Path $base ($name + "\fixture_tool")
    New-Item -ItemType Directory -Path (Split-Path -Parent $copy) | Out-Null
    Copy-Item $toolFolder $copy -Recurse
    Copy-Item (Join-Path $here "fake_engine_runner.js") (Join-Path $copy "engine\runner.js") -Force
    return $copy
}

function Start-Server([string]$toolFolder, [int]$budget, [int]$sessionSeconds = 0, [switch]$WithTray) {
    $env:MCP_BUDGET_SECONDS = [string]$budget
    if ($WithTray) { [Environment]::SetEnvironmentVariable("MCP_NO_TRAY", $null, "Process") } else { $env:MCP_NO_TRAY = "1" }   # no icon in the tests, except where the icon is the test
    if ($sessionSeconds -gt 0) { $env:MCP_SESSION_SECONDS = [string]$sessionSeconds }
    $info = New-Object System.Diagnostics.ProcessStartInfo
    $info.FileName = "powershell.exe"; $info.Arguments = '-NoProfile -File "' + (Join-Path $toolFolder "mcp_server.ps1") + '"'
    $info.UseShellExecute = $false; $info.RedirectStandardInput = $true; $info.RedirectStandardOutput = $true; $info.RedirectStandardError = $true
    $info.StandardOutputEncoding = $utf8; $info.CreateNoWindow = $true
    $proc = [System.Diagnostics.Process]::Start($info)
    if ($sessionSeconds -gt 0) { Remove-Item Env:\MCP_SESSION_SECONDS }
    $writer = New-Object System.IO.StreamWriter($proc.StandardInput.BaseStream, $utf8); $writer.NewLine = "`n"; $writer.AutoFlush = $true
    $s = @{ proc = $proc; writer = $writer; n = 0 }
    $null = Ask $s "initialize" @{ protocolVersion = "2025-06-18"; capabilities = @{}; clientInfo = @{ name = "adapter-test"; version = "1" } }
    $writer.WriteLine('{"jsonrpc":"2.0","method":"notifications/initialized"}')
    return $s
}
function Ask($s, [string]$method, $params, [int]$timeout = 90) {
    $s.n = $s.n + 1
    $s.writer.WriteLine((@{ jsonrpc = "2.0"; id = $s.n; method = $method; params = $params } | ConvertTo-Json -Depth 12 -Compress))
    $task = $s.proc.StandardOutput.ReadLineAsync()
    if (-not $task.Wait($timeout * 1000)) { throw "no answer within $timeout s to $method" }
    return ($task.Result | ConvertFrom-Json)
}
function CallTool($s, [string]$name, $arguments, [int]$timeout = 90) { return (Ask $s "tools/call" @{ name = $name; arguments = $arguments } $timeout).result }
function Text($r) { return [string]$r.content[0].text }
function Stop-Server($s) { $s.writer.Close(); $null = $s.proc.WaitForExit(15000); return $s.proc.StandardError.ReadToEnd() }
# The person's yes: connect reports the system, confirm repeats it.
function Confirm-Tool($s, [string]$name = "fixture_tool") {
    $null = CallTool $s ($name + "_connect") @{}
    return (CallTool $s ($name + "_confirm") @{ system = "DEV"; client = "100"; user = "TESTER" })
}
function Get-RunIdOf($r) { return [regex]::Match((Text $r), "run_id=([A-Za-z0-9_.\-]+)").Groups[1].Value }
# The request as the engine saw it: the engine copies it into the run folder as input.txt.
function Get-InputOf($r) {
    $t = Text $r
    $json = $t.Substring($t.IndexOf("`n") + 1)
    $json = $json.Substring(0, $json.LastIndexOf("}") + 1)   # a hint for the AI may follow the result
    return [System.IO.File]::ReadAllText((Join-Path ($json | ConvertFrom-Json).folder "input.txt"))
}
function Get-Workers {   # always use @(Get-Workers): a single result is not an array
    $token = Split-Path $base -Leaf
    return @(Get-CimInstance Win32_Process -Filter "Name='cscript.exe'" | Where-Object { $_.CommandLine -like ("*" + $token + "*") -and $_.CommandLine -like "*/serve*" })
}
function Wait-NoWorker { for ($i = 0; $i -lt 40 -and @(Get-Workers).Count -gt 0; $i++) { Start-Sleep -Milliseconds 250 }; return (@(Get-Workers).Count -eq 0) }

$tool = Publish-Fixture "rfc" "sap-rfc-automation" "fixtures\rfc" $true
$toolFake = Copy-WithFakeEngine $tool "rfc_fake"

Write-Host "phase A: RFC tool, real engine and a stand-in library (the worker logs on once)"
# An MCP client may start the server without the SNC settings of the SAP logon (Claude Desktop does): the server takes them from the user or machine settings.
$sncValue = [Environment]::GetEnvironmentVariable("SNC_LIB_64", "User")
if (-not $sncValue) { $sncValue = [Environment]::GetEnvironmentVariable("SNC_LIB_64", "Machine") }
$sncHere = [Environment]::GetEnvironmentVariable("SNC_LIB_64", "Process")
if ($sncValue) { [Environment]::SetEnvironmentVariable("SNC_LIB_64", $null, "Process") }
$s = Start-Server $tool 45
if ($sncValue) { [Environment]::SetEnvironmentVariable("SNC_LIB_64", $sncHere, "Process") }
$list = (Ask $s "tools/list" @{}).result.tools
Check ((@($list | ForEach-Object { $_.name }) -join ",") -eq "fixture_tool_connect,fixture_tool_confirm,fixture_tool,fixture_tool_result,fixture_tool_file,fixture_tool_close") "connect, confirm, run, result, file and close tools listed"
$r = CallTool $s "fixture_tool" @{ "tool_demo.DAYS" = 1 }
Check ($r.isError -eq $true -and (Text $r).Contains("NOT CONFIRMED")) "a run before the person confirmed the system is refused, no worker is started"
Check (@(Get-Workers).Count -eq 0) "no SAP logon was started by the refused run"
$r = CallTool $s "fixture_tool_connect" @{}
Check ((Text $r).StartsWith("STATUS IDENTIFIED") -and (Text $r).Contains("NEXT STEP")) "connect starts the worker, which logs on and reports the system"
Check (@(Get-Workers).Count -eq 1) "one worker process"
$r = CallTool $s "fixture_tool_confirm" @{ system = "DEV"; client = "100"; user = "TESTER" }
Check ((Text $r).StartsWith("Confirmed: DEV/100/TESTER")) "the system was confirmed"
$r = CallTool $s "fixture_tool" @{ "tool_demo.DAYS" = 99 }
Check ((Text $r).StartsWith("STATUS REJECTED") -and (Text $r).Contains("maximum")) "value above MAX: the engine rejects it (REJECTED, reason in the answer)"
$runId = Get-RunIdOf $r
Check ($runId -ne "") "answer carries a run_id"
Check ((Get-InputOf $r) -eq ("callId=" + $runId + "`r`nconfirm=DEV/100/TESTER`r`ntool_demo.DAYS=99`r`n")) "the request is exact: callId line, the confirmed system, key=value, CRLF"
Check ((Get-Content (Join-Path $tool "out\tool_ledger.jsonl") -Raw).Contains($runId)) "ledger line of the engine exists"
$r = CallTool $s "fixture_tool" @{ "tool_demo.DAYS" = 2 }
Check ((Text $r).StartsWith("STATUS OK") -and (Text $r).Contains("2 task(s)")) "a real run of both tasks in the same session"
$okId = Get-RunIdOf $r
$r = CallTool $s "fixture_tool_file" @{ run_id = $okId; path = "trace.log" }
Check ((-not $r.isError) -and (Text $r).Contains("system=DEV client=100 user=TESTER")) "file tool reads the trace of a real run"
$r = CallTool $s "fixture_tool" @{ "nope" = 1 }
Check ($r.isError -eq $true -and (Text $r).Contains("not a parameter")) "unknown key refused by the adapter"
$r = CallTool $s "fixture_tool" @{ "callId" = "x" }
Check ($r.isError -eq $true) "callId cannot be set by the caller"
$r = CallTool $s "fixture_tool" @{ "confirm" = "PRD/100/TESTER" }
Check ($r.isError -eq $true -and (Text $r).Contains("not a parameter")) "confirm cannot be set by the caller"
$r = CallTool $s "fixture_tool" @{ "identify" = "true" }
Check ($r.isError -eq $true -and (Text $r).Contains("not a parameter")) "identify cannot be set by the caller of a run tool"
$r = CallTool $s "fixture_tool" @{ "tool_demo.LABEL" = "a`ntool_demo.DAYS=1" }
Check ($r.isError -eq $true -and (Text $r).Contains("printable ASCII")) "a line break in a value is refused (no second input line)"
$r = CallTool $s "fixture_tool" @{ "tool_demo.LABEL" = ("caf" + [char]0x00E9) }
Check ($r.isError -eq $true) "non-ASCII value refused"
$r = CallTool $s "fixture_tool" @{ "tool_demo.DAYS" = @(1, 2) }
Check ($r.isError -eq $true) "a list for a number refused"
$r = CallTool $s "fixture_tool" @{ "tool_demo.LABEL" = "bad value!" }
Check ((Text $r).StartsWith("STATUS REJECTED") -and (Text $r).Contains("pattern")) "pattern mismatch: rejected by the engine"
$r = CallTool $s "fixture_tool_result" @{ run_id = $runId }
Check ((Text $r).StartsWith("STATUS REJECTED") -and -not $r.isError) "result tool returns the stored result of an earlier run"
$r = CallTool $s "fixture_tool_result" @{ run_id = "20200101-000000-aaa" }
Check ($r.isError -eq $true) "unknown run_id is an error"
$r = CallTool $s "fixture_tool_result" @{ run_id = "..\..\x" }
Check ($r.isError -eq $true) "run_id with path characters refused"
$r = CallTool $s "fixture_tool_file" @{ run_id = $runId; path = "input.txt" }
Check ($r.isError -eq $true -and (Text $r).Contains("Not a file of this run")) "a file that result.json does not list is refused"
$r = CallTool $s "fixture_tool_file" @{ run_id = $runId; path = "..\..\tool_manifest.json" }
Check ($r.isError -eq $true) "path traversal refused"
$stubLog = @(Get-Content (Join-Path $tool "stub_rfc.log"))
Check (@($stubLog | Where-Object { $_ -like "logon*" }).Count -eq 1) ("one SAP logon for all calls of the session: " + ($stubLog -join " / "))
if ($sncValue) { Check ($stubLog -contains ("env SNC_LIB_64=" + $sncValue)) "the server gave the worker the SNC setting the client had left out" }
else { Write-Host "  skip  SNC_LIB_64 is not set on this machine: the restore of the SNC settings was not tested" }
$r = CallTool $s "fixture_tool_close" @{}
Check ((-not $r.isError) -and (Text $r).Contains("session is closed") -and (Wait-NoWorker)) "close ends the session: the worker (the logon) is gone"
Check (@(Get-Content (Join-Path $tool "stub_rfc.log") | Where-Object { $_ -eq "logoff" }).Count -eq 1) "the worker logged off by itself when its input was closed (it was not killed)"
$r = CallTool $s "fixture_tool" @{ "tool_demo.DAYS" = 1 }
Check ($r.isError -eq $true -and (Text $r).Contains("NOT CONFIRMED") -and (Text $r).Contains("closed by the AI")) "after close a run is refused and the AI is told why and what to do"
$null = Confirm-Tool $s
$r = CallTool $s "fixture_tool" @{ "tool_demo.DAYS" = 1 }
Check ((Text $r).StartsWith("STATUS OK") -and @(Get-Content (Join-Path $tool "stub_rfc.log") | Where-Object { $_ -like "logon*" }).Count -eq 2) "connect and the person's confirmation open a new session with a new logon"
$null = CallTool $s "fixture_tool_close" @{}
$r = CallTool $s "fixture_tool_close" @{}
Check ((Text $r) -eq "No session was open.") "close without a session is harmless"
$errors = Stop-Server $s
Check ($errors -eq "") ("nothing on stderr" + $(if ($errors) { ": " + $errors } else { "" }))
Check (Wait-NoWorker) "the worker ends with the server (the SAP session ends)"
Check ((Get-Content (Join-Path $tool "out\activity.log") -Raw).Contains("the server stops")) "activity log written"

Write-Host "phase B: RFC tool, fake engine (no SAP)"
$s = Start-Server $toolFake 2
$r = CallTool $s "fixture_tool" @{ "tool_demo.DAYS" = 1 }
Check ($r.isError -eq $true -and (Text $r).Contains("NOT CONFIRMED")) "a run before the person confirmed the system is refused, nothing starts"
$r = CallTool $s "fixture_tool_confirm" @{ system = "DEV"; client = "100"; user = "TESTER" }
Check ($r.isError -eq $true -and (Text $r).Contains("connect first")) "confirm before connect is refused"
$r = CallTool $s "fixture_tool_connect" @{}
Check ((Text $r).StartsWith("STATUS IDENTIFIED") -and (Text $r).Contains("NEXT STEP") -and (Text $r).Contains("system DEV, client 100, user TESTER")) "connect reports the system and tells the AI to ask the person"
$connectId = Get-RunIdOf $r
Check ((Get-InputOf $r) -eq ("callId=" + $connectId + "`r`nidentify=true`r`n")) "connect asks the engine with identify=true and nothing else"
$r = CallTool $s "fixture_tool" @{ "tool_demo.DAYS" = 1 }
Check ($r.isError -eq $true -and (Text $r).Contains("NOT CONFIRMED")) "a reported but not yet confirmed system does not allow a run"
$r = CallTool $s "fixture_tool_confirm" @{ system = "PRD"; client = "100"; user = "TESTER" }
Check ($r.isError -eq $true -and (Text $r).Contains("not the system the tool reported")) "confirm with another system than the reported one is refused"
$r = CallTool $s "fixture_tool_confirm" @{ system = "DEV"; client = "100"; user = "TESTER" }
Check ((-not $r.isError) -and (Text $r).StartsWith("Confirmed: DEV/100/TESTER")) "confirm with the reported system is accepted"
$r = CallTool $s "fixture_tool" @{ "tool_demo.DAYS" = 1 }
Check ((Text $r).StartsWith("STATUS OK")) "short run finishes inside the budget"
$firstId = Get-RunIdOf $r
$r = CallTool $s "fixture_tool" @{ "tool_demo.DAYS" = 5 }
Check ((Text $r).StartsWith("RUNNING run_id=")) "long run: RUNNING after the budget"
$longId = Get-RunIdOf $r
$r = CallTool $s "fixture_tool" @{ "tool_demo.DAYS" = 1 }
Check ($r.isError -eq $true -and (Text $r).Contains("still going")) "a second run is refused while one goes"
$r = CallTool $s "fixture_tool_result" @{ run_id = $longId } 30
Check ((Text $r).StartsWith("RUNNING") -or (Text $r).StartsWith("STATUS OK")) "result tool waits again"
if ((Text $r).StartsWith("RUNNING")) { $r = CallTool $s "fixture_tool_result" @{ run_id = $longId } 30 }
Check ((Text $r).StartsWith("STATUS OK")) "result tool returns the finished run"
$r = CallTool $s "fixture_tool_file" @{ run_id = $longId; path = "datasets/demo.tsv"; max_chars = 1000 }
$t = Text $r
Check ((-not $r.isError) -and $t.Contains("characters 0 to 1000 of") -and $t.Contains("more: call again with offset=1000")) "file tool: first part, forward slashes accepted, says how to go on"
$r = CallTool $s "fixture_tool_file" @{ run_id = $longId; path = "datasets\demo.tsv"; offset = 1000; max_chars = 1000 }
Check ((Text $r).Contains("characters 1000 to 2000 of") -and (Text $r).Contains("row")) "file tool: next part by offset"
$r = CallTool $s "fixture_tool_file" @{ run_id = $longId; path = "run.json" }
Check ((Text $r).Contains("end of file") -and (Text $r).Contains('"stub"')) "file tool: small file in one piece"
$r = CallTool $s "fixture_tool_file" @{ run_id = $longId; path = "shot.png" }
Check ($r.isError -eq $true -and (Text $r).Contains("Screenshots")) "screenshot refused"
$r = CallTool $s "fixture_tool_file" @{ run_id = $longId; path = "secret.txt" }
Check ($r.isError -eq $true) "file in the run folder but not listed: refused"
# The system changes behind the tool's back (another logon): the engine refuses and the confirmation is cancelled.
[System.IO.File]::WriteAllText((Join-Path $toolFake "fake_system.txt"), "PRD/100/TESTER", [System.Text.Encoding]::ASCII)
$r = CallTool $s "fixture_tool" @{ "tool_demo.DAYS" = 1 }
Check ((Text $r).StartsWith("STATUS NOT RUN") -and (Text $r).Contains("the system changed") -and (Text $r).Contains("confirmation is cancelled")) "the system changed: the engine refuses and the AI is told to connect again"
Check ((Text $r).Contains("Do not replace this check by another tool or method unless the person agrees")) "a NOT RUN answer tells the AI to tell the person and wait, not to switch to another tool"
$r = CallTool $s "fixture_tool" @{ "tool_demo.DAYS" = 1 }
Check ($r.isError -eq $true -and (Text $r).Contains("NOT CONFIRMED")) "after a change nothing runs until the person confirms again"
$r = CallTool $s "fixture_tool_connect" @{}
Check ((Text $r).Contains("system PRD, client 100, user TESTER")) "connect reports the new system"
$r = CallTool $s "fixture_tool_confirm" @{ system = "PRD"; client = "100"; user = "TESTER" }
Check ((Text $r).StartsWith("Confirmed: PRD/100/TESTER")) "the new system can be confirmed by the person"
Remove-Item (Join-Path $toolFake "fake_system.txt")
# The worker is lost (the person closed the SAP session, the process died): the confirmation goes with it, a new worker needs a new logon.
foreach ($w in Get-Workers) { Stop-Process -Id $w.ProcessId -Force }
$null = Wait-NoWorker
$r = CallTool $s "fixture_tool" @{ "tool_demo.DAYS" = 1 }
Check ($r.isError -eq $true -and (Text $r).Contains("NOT CONFIRMED") -and @(Get-Workers).Count -eq 0) "a lost worker cancels the confirmation and no new logon starts by itself"
$r = Confirm-Tool $s
$r = CallTool $s "fixture_tool" @{ "tool_demo.DAYS" = 1 }
Check ((Text $r).StartsWith("STATUS OK") -and @(Get-Workers).Count -eq 1) "connect starts a new worker; after the confirmation runs work again"
$null = Stop-Server $s
$log = Get-Content (Join-Path $toolFake "out\activity.log") -Raw
Check ($log.Contains("   | stub tick 1") -and $log.Contains("   | RESULT ")) "console lines of the run are in the activity log"
Check ($log.Contains("system confirmed: DEV/100/TESTER") -and $log.Contains("confirmation cancelled") -and $log.Contains("the worker ended")) "confirmation, its cancelling and the lost worker are in the activity log"
Check (Wait-NoWorker) "no worker is left after the server ended"

Write-Host "a session that nobody uses is closed by the tool (3 seconds for the test, 5 minutes by default)"
$s = Start-Server $toolFake 2 3
$null = Confirm-Tool $s
Check (@(Get-Workers).Count -eq 1) "the session is open after confirm"
$r = CallTool $s "fixture_tool" @{ "tool_demo.DAYS" = 7 }
Check ((Text $r).StartsWith("RUNNING run_id=")) "a long run is going"
$idleRun = Get-RunIdOf $r
Start-Sleep -Seconds 5
Check (@(Get-Workers).Count -eq 1) "a run that is going keeps the session open, however long the AI does not call"
$r = CallTool $s "fixture_tool_result" @{ run_id = $idleRun } 30
if ((Text $r).StartsWith("RUNNING")) { $r = CallTool $s "fixture_tool_result" @{ run_id = $idleRun } 30 }
Check ((Text $r).StartsWith("STATUS OK")) "the run finished and its result was collected"
$closed = $false
for ($i = 0; $i -lt 40 -and -not $closed; $i++) { Start-Sleep -Milliseconds 500; $closed = (@(Get-Workers).Count -eq 0) }
Check $closed "after the idle time without a call the session is closed and the worker (the logon) is gone"
$r = CallTool $s "fixture_tool" @{ "tool_demo.DAYS" = 1 }
Check ($r.isError -eq $true -and (Text $r).Contains("NOT CONFIRMED") -and (Text $r).Contains("no call for")) "a call after that needs connect and the confirmation again, and says why"
$null = Stop-Server $s
Check ((Get-Content (Join-Path $toolFake "out\activity.log") -Raw).Contains("session closed: no call for")) "the idle close is in the activity log"

Write-Host "runs kept one level deeper (the GUI engine writes out\output\run...)"
$env:FAKE_NESTED = "1"
$s = Start-Server $toolFake 20
$null = Confirm-Tool $s
$r = CallTool $s "fixture_tool" @{ "tool_demo.DAYS" = 1 }
$nestedId = Get-RunIdOf $r
Check ((Text $r).StartsWith("STATUS OK") -and (Test-Path (Join-Path $toolFake ("out\output\run_stub_" + $nestedId)))) "run finishes, its folder is under out\output"
$r = CallTool $s "fixture_tool_result" @{ run_id = $nestedId }
Check ((Text $r).StartsWith("STATUS OK") -and -not $r.isError) "result tool finds the nested run through the ledger"
$r = CallTool $s "fixture_tool_file" @{ run_id = $nestedId; path = "datasets\demo.tsv"; max_chars = 1000 }
Check ((-not $r.isError) -and (Text $r).Contains("characters 0 to 1000 of")) "file tool reads from the nested run folder"
$null = Stop-Server $s
Remove-Item Env:\FAKE_NESTED
$moved2 = Join-Path $base "moved2\fixture_tool"
New-Item -ItemType Directory -Path (Split-Path -Parent $moved2) | Out-Null
Copy-Item $toolFake $moved2 -Recurse
$s = Start-Server $moved2 2
$r = CallTool $s "fixture_tool_file" @{ run_id = $nestedId; path = "run.json" }
Check ((-not $r.isError) -and (Text $r).Contains("stub")) "nested run found after the folder was moved"
$null = Stop-Server $s

Write-Host "restart and a moved folder"
$moved = Join-Path $base "moved\fixture_tool"
New-Item -ItemType Directory -Path (Split-Path -Parent $moved) | Out-Null
Copy-Item $toolFake $moved -Recurse
$s = Start-Server $moved 2
$r = CallTool $s "fixture_tool_result" @{ run_id = $firstId }
Check ((Text $r).StartsWith("STATUS OK")) "after a restart in a moved folder the earlier run is found through the ledger"
$r = CallTool $s "fixture_tool_file" @{ run_id = $firstId; path = "run.json" }
Check ((-not $r.isError) -and (Text $r).Contains("stub")) "its evidence file is read from the new location"
$r = CallTool $s "fixture_tool" @{ "tool_demo.DAYS" = 1 }
Check ($r.isError -eq $true -and (Text $r).Contains("NOT CONFIRMED")) "a restarted server has no confirmation: the person confirms again"
$null = Stop-Server $s

Write-Host "phase C: GUI tool (one engine process per call on the open SAP GUI session), fake engine"
$guiTool = Publish-Fixture "gui" "sap-gui-automation" "fixtures\gui" $false
$guiFake = Copy-WithFakeEngine $guiTool "gui_fake"
$s = Start-Server $guiFake 2
$list = (Ask $s "tools/list" @{}).result.tools
Check ((@($list | ForEach-Object { $_.name }) -join ",") -eq "fixture_tool_connect,fixture_tool_confirm,fixture_tool,fixture_tool_result,fixture_tool_file,fixture_tool_close") "the same tools for a GUI tool"
$r = CallTool $s "fixture_tool" @{ DAYS = 1 }
Check ($r.isError -eq $true -and (Text $r).Contains("NOT CONFIRMED")) "a run before the person confirmed the system is refused"
$r = CallTool $s "fixture_tool_connect" @{}
Check ((Text $r).StartsWith("STATUS IDENTIFIED")) "connect asks the engine once and reports the session"
$connectId = Get-RunIdOf $r
Check ([System.IO.File]::ReadAllText((Join-Path $guiFake ("in\" + $connectId + ".txt"))) -eq ("callId=" + $connectId + "`r`nidentify=true`r`n")) "the request is a file in in\ and an engine process per call"
Check ((-not (Test-Path (Join-Path $guiFake "in\queue"))) -and @(Get-Workers).Count -eq 0) "no worker and no queue for a GUI tool"
$null = CallTool $s "fixture_tool_confirm" @{ system = "DEV"; client = "100"; user = "TESTER" }
$r = CallTool $s "fixture_tool" @{ DAYS = 1 }
Check ((Text $r).StartsWith("STATUS OK") -and (Get-InputOf $r).Contains("confirm=DEV/100/TESTER") -and (Get-InputOf $r).Contains("DAYS=1")) "a confirmed run carries the pin and the value"
$r = CallTool $s "fixture_tool" @{ DAYS = 5 }
Check ((Text $r).StartsWith("RUNNING run_id=")) "long run: RUNNING after the budget (the engine process is still going)"
$guiLong = Get-RunIdOf $r
$r = CallTool $s "fixture_tool_result" @{ run_id = $guiLong } 30
if ((Text $r).StartsWith("RUNNING")) { $r = CallTool $s "fixture_tool_result" @{ run_id = $guiLong } 30 }
Check ((Text $r).StartsWith("STATUS OK")) "result tool returns the finished run"
[System.IO.File]::WriteAllText((Join-Path $guiFake "fake_system.txt"), "PRD/100/TESTER", [System.Text.Encoding]::ASCII)
$r = CallTool $s "fixture_tool" @{ DAYS = 1 }
Check ((Text $r).StartsWith("STATUS NOT RUN") -and (Text $r).Contains("the system changed")) "another session than the confirmed one: the run is refused"
$null = Stop-Server $s

Write-Host "report and screenshots: what the AI is told, and the person's choice at confirm"
$guiList = $list   # phase C: the GUI tool without a report
$connectText = (($list | Where-Object { $_.name -eq "fixture_tool_connect" }).description)
Check ($connectText.Contains("takes no screenshots") -and -not $connectText.Contains("Remind the person once")) "a GUI tool without screenshots tells the AI there are none; without a report there is no report reminder"
Check ($null -eq ($list | Where-Object { $_.name -eq "fixture_tool_confirm" }).inputSchema.properties.screenshots) "its confirm tool has no screenshots parameter"
Remove-Item (Join-Path $guiFake "fake_system.txt") -ErrorAction SilentlyContinue   # phase C left the changed system there
$s = Start-Server $guiFake 2
$null = CallTool $s "fixture_tool_connect" @{}
$r = CallTool $s "fixture_tool_confirm" @{ system = "DEV"; client = "100"; user = "TESTER"; screenshots = $true }
Check ($r.isError -eq $true -and (Text $r).Contains("does not offer screenshots")) "screenshots at confirm are refused when the tool offers none"
$null = CallTool $s "fixture_tool_confirm" @{ system = "DEV"; client = "100"; user = "TESTER" }
$r = CallTool $s "fixture_tool" @{ DAYS = 1 }
Check ((Text $r).Contains('"kind": "report"') -or (Text $r).Contains('"kind":"report"')) "the report is listed in the result files (folder plus path), not announced in the answer"
Check ((-not (Text $r).Contains("REPORT:")) -and (-not (Text $r).Contains("SCREENSHOTS:"))) "a run answer says nothing extra about the report or the screenshots"
$r2 = CallTool $s "fixture_tool_file" @{ run_id = (Get-RunIdOf $r); path = "report.html" }
Check ($r2.isError -eq $true -and (Text $r2).Contains("for the person")) "the file tool does not serve the HTML report"
$null = Stop-Server $s

$guiShotsTool = Publish-Fixture "gui_shots" "sap-gui-automation" "fixtures\gui" $false @('SCREENSHOTS: false', 'SCREENSHOTS: "on_request"', 'PARAMS: {},', 'PARAMS: {}, REPORT: true,')
$guiShotsFake = Copy-WithFakeEngine $guiShotsTool "gui_shots_fake"
# A stand-in for Explorer: it writes its arguments into a file, so no window opens.
$openerFile = Join-Path $base "opener.cmd"
$openedFile = Join-Path $base "opened.txt"
[System.IO.File]::WriteAllText($openerFile, "@echo %* > `"$openedFile`"`r`n", [System.Text.Encoding]::ASCII)
$env:MCP_OPEN_COMMAND = $openerFile
$s = Start-Server $guiShotsFake 2
Remove-Item Env:\MCP_OPEN_COMMAND
$list = (Ask $s "tools/list" @{}).result.tools
Check (-not (@($guiList | ForEach-Object { $_.name }) -contains "fixture_tool_open")) "a tool whose project builds no report has no open tool"
$openTool = $list | Where-Object { $_.name -eq "fixture_tool_open" }
Check ($null -ne $openTool -and $openTool.annotations.readOnlyHint -eq $false -and $openTool.inputSchema.required -contains "run_id") "a tool with a report has an open tool (run_id, not marked read-only)"
$confirmTool = $list | Where-Object { $_.name -eq "fixture_tool_confirm" }
Check ($confirmTool.inputSchema.properties.screenshots.type -eq "boolean" -and -not (@($confirmTool.inputSchema.required) -contains "screenshots")) "a tool with screenshots on request: confirm has an optional boolean screenshots"
Check ($null -eq ($list | Where-Object { $_.name -eq "fixture_tool" }).inputSchema.properties.screenshots) "the run tool has no screenshots parameter: only the person's answer at confirm switches them on"
$r = CallTool $s "fixture_tool_connect" @{}
$connectRunId = Get-RunIdOf $r
Check ((Text $r).Contains("NEXT STEP") -and (Text $r).Contains("ask whether they want screenshots")) "connect tells the AI to ask the person about screenshots together with the system"
Check ((Text $r).Contains("Remind the person once") -and (Text $r).Contains("fixture_tool_open")) "a tool whose project builds a report: connect tells the AI to remind the person once, offer it at the end and open it with the open tool"
Check (($list | Where-Object { $_.name -eq "fixture_tool" }).description.Contains("Do not mention it after each run")) "the run tool says not to mention the report after each run"
$r = CallTool $s "fixture_tool_confirm" @{ system = "DEV"; client = "100"; user = "TESTER"; screenshots = $true }
Check ((Text $r).StartsWith("Confirmed: DEV/100/TESTER") -and (Text $r).Contains("Screenshots in the runs of this session: on")) "confirm with screenshots true: on for the session"
$r = CallTool $s "fixture_tool" @{ DAYS = 1 }
Check ((Get-InputOf $r) -eq ("callId=" + (Get-RunIdOf $r) + "`r`nconfirm=DEV/100/TESTER`r`nscreenshots=true`r`nDAYS=1`r`n")) "every run of the session carries screenshots=true"
$r = CallTool $s "fixture_tool" @{ "screenshots" = $true }
Check ($r.isError -eq $true -and (Text $r).Contains("not a parameter")) "the caller of a run tool cannot switch screenshots on"
$r = CallTool $s "fixture_tool_confirm" @{ system = "DEV"; client = "100"; user = "TESTER"; screenshots = $false }
Check ((Text $r).Contains("Screenshots in the runs of this session: off")) "confirming again with false switches them off"
$r = CallTool $s "fixture_tool" @{ DAYS = 1 }
Check (-not (Get-InputOf $r).Contains("screenshots")) "a run after that carries no screenshots line"
$null = CallTool $s "fixture_tool_confirm" @{ system = "DEV"; client = "100"; user = "TESTER"; screenshots = $true }
$null = CallTool $s "fixture_tool_close" @{}
$null = Confirm-Tool $s
$r = CallTool $s "fixture_tool" @{ DAYS = 1 }
Check (-not (Get-InputOf $r).Contains("screenshots")) "a new session starts with screenshots off again"
$openRun = Get-RunIdOf $r
$r = CallTool $s "fixture_tool_open" @{ run_id = $openRun }
$waited = 0
while (-not (Test-Path $openedFile) -and $waited -lt 20) { Start-Sleep -Milliseconds 250; $waited++ }
$opened = if (Test-Path $openedFile) { [System.IO.File]::ReadAllText($openedFile) } else { "" }
Check ((-not $r.isError) -and (Text $r).Contains("Opened Windows Explorer") -and $opened.Contains("/select,") -and $opened.Contains("run_stub_" + $openRun) -and $opened.Contains("report.html")) "open starts Explorer on the report of that run (the path comes from its result)"
$r = CallTool $s "fixture_tool_open" @{ run_id = $connectRunId }
Check ($r.isError -eq $true -and (Text $r).Contains("no HTML report")) "open for a run without a report is refused"
$r = CallTool $s "fixture_tool_open" @{ run_id = "..\..\x" }
Check ($r.isError -eq $true) "open with a run_id that has path characters is refused"
$r = CallTool $s "fixture_tool_open" @{ run_id = "20200101-000000-aaa" }
Check ($r.isError -eq $true -and (Text $r).Contains("Unknown run_id")) "open for an unknown run is refused"
$null = Stop-Server $s

Write-Host "phase D: per-item tools (AS_TOOLS per_item), real engine and stand-in library"
$perItem = $cases.rfc.perItem
$tool2 = Publish-Fixture "item" "sap-rfc-automation" "fixtures\rfc" $true $perItem.replace
$s = Start-Server $tool2 45
$list = (Ask $s "tools/list" @{}).result.tools
Check ((@($list | ForEach-Object { $_.name }) -join ",") -eq (@($perItem.tools) -join ",")) "connect and confirm, one run tool per item, then the result and file tools"
$null = Confirm-Tool $s
$r = CallTool $s "fixture_tool_tool_demo" @{ "tool_demo.DAYS" = 99 }
Check ((Text $r).StartsWith("STATUS REJECTED") -and (Text $r).Contains("maximum")) "a value above MAX is rejected by the engine"
$runId = Get-RunIdOf $r
Check ((Get-InputOf $r) -eq ("callId=" + $runId + "`r`nonly=tool_demo`r`nconfirm=DEV/100/TESTER`r`ntool_demo.DAYS=99`r`n")) "the request carries the fixed only line of the tool"
$r = CallTool $s "fixture_tool_tool_second" @{}
Check ((Text $r).StartsWith("STATUS OK") -and (Text $r).Contains("selected: tool_second")) "a real run of one item in the same session"
$r = CallTool $s "fixture_tool_tool_second" @{ "tool_demo.DAYS" = 1 }
Check ($r.isError -eq $true -and (Text $r).Contains("not a parameter")) "a value of another item is refused by the adapter"
$r = CallTool $s "fixture_tool_tool_demo" @{ "only" = @("tool_second") }
Check ($r.isError -eq $true -and (Text $r).Contains("not a parameter")) "the caller cannot choose the item with only"
$answer = Ask $s "tools/call" @{ name = "fixture_tool"; arguments = @{} }
Check ($null -ne $answer.error) "there is no tool for the whole scenario"
$r = CallTool $s "fixture_tool_result" @{ run_id = $runId }
Check ((Text $r).StartsWith("STATUS REJECTED") -and -not $r.isError) "the result tool works for a run of a per-item tool"
$errors = Stop-Server $s
Check ($errors -eq "") "nothing on stderr"

Write-Host "phase E: Stop tool (the tray menu writes out\stop_all.flag) stops the server and its worker; an old flag does not"
$flag = Join-Path $toolFake "out\stop_all.flag"
[System.IO.File]::WriteAllText($flag, "old", [System.Text.Encoding]::ASCII)
(Get-Item $flag).LastWriteTime = (Get-Date).AddMinutes(-10)
$s = Start-Server $toolFake 2
$null = CallTool $s "fixture_tool_connect" @{}
Start-Sleep -Seconds 2
Check ((-not $s.proc.HasExited) -and @(Get-Workers).Count -eq 1) "a flag from before the start does not stop the server"
[System.IO.File]::WriteAllText($flag, "now", [System.Text.Encoding]::ASCII)
$stopped = $s.proc.WaitForExit(15000)
Check $stopped "a new flag stops the server"
Check (Wait-NoWorker) "the worker (the SAP session) ends with it"
Check ((Get-Content (Join-Path $toolFake "out\activity.log") -Raw).Contains("stopped the tool from the tray menu")) "the activity log says why the server stopped"

Write-Host "phase F: the tray icon itself (it shows for a moment in the notification area of this computer)"
$s = Start-Server $toolFake 2 0 -WithTray
$shown = $false
for ($i = 0; $i -lt 40 -and -not $shown; $i++) { Start-Sleep -Milliseconds 250; $shown = (Get-Content (Join-Path $toolFake "out\activity.log") -Raw).Contains("tray: icon shown") }
Check $shown "the icon is shown (the tray thread started, no console window needed)"
$errors = Stop-Server $s
Check (-not $errors) ("nothing on stderr" + $(if ($errors) { ": " + $errors } else { "" }))
Check ((Get-Content (Join-Path $toolFake "out\activity.log") -Raw).Contains("tray: icon removed")) "the icon is removed before the server ends"

Remove-Item $base -Recurse -Force
Write-Host ("failures: " + $failures)
exit $failures
