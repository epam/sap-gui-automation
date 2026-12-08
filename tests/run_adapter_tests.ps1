# Offline test of the MCP adapter of the tool builder (adapter\mcp_server.ps1). Publishes the RFC fixture project as a tool, then
#   phase A: real engine, calls the engine rejects before any logon (no SAP);
#   phase B: a fake engine (fake_engine_runner.js) for long runs, polling, file reading, restart and a moved folder.
# Usage: powershell -File tests\run_adapter_tests.ps1   (about 3 minutes; no SAP, no logon; writes only into a temp folder)
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$repo = Split-Path -Parent $here
$builder = Join-Path $repo "skills\sap-tool-builder"
$utf8 = New-Object System.Text.UTF8Encoding($false)
$base = Join-Path $env:TEMP ("adapter_test_" + [guid]::NewGuid().ToString("N").Substring(0, 6))
New-Item -ItemType Directory -Path $base | Out-Null
$project = Join-Path $base "project"
New-Item -ItemType Directory -Path $project | Out-Null
Copy-Item (Join-Path $repo "skills\sap-rfc-automation\engine") (Join-Path $project "engine") -Recurse
Copy-Item (Join-Path $here "fixtures\rfc\content") (Join-Path $project "content") -Recurse
& powershell -NoProfile -File (Join-Path $builder "scripts\publish_tool.ps1") -Project $project -ToolsRoot (Join-Path $base "tools") | Out-Null
$tool = Join-Path $base "tools\fixture_tool"
$failures = 0
function Check($ok, [string]$what) { if ($ok) { Write-Host ("  ok    " + $what) } else { Write-Host ("  FAIL  " + $what); $script:failures++ } }

function Start-Server([string]$toolFolder, [int]$budget) {
    $env:MCP_NO_MONITOR = "1"; $env:MCP_BUDGET_SECONDS = [string]$budget
    $info = New-Object System.Diagnostics.ProcessStartInfo
    $info.FileName = "powershell.exe"; $info.Arguments = '-NoProfile -File "' + (Join-Path $toolFolder "mcp_server.ps1") + '"'
    $info.UseShellExecute = $false; $info.RedirectStandardInput = $true; $info.RedirectStandardOutput = $true; $info.RedirectStandardError = $true
    $info.StandardOutputEncoding = $utf8; $info.CreateNoWindow = $true
    $proc = [System.Diagnostics.Process]::Start($info)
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

Write-Host "phase A: real engine, calls that are rejected before any logon"
$s = Start-Server $tool 45
$list = (Ask $s "tools/list" @{}).result.tools
Check ((@($list | ForEach-Object { $_.name }) -join ",") -eq "fixture_tool,fixture_tool_result,fixture_tool_file") "three tools listed"
$r = CallTool $s "fixture_tool" @{ "tool_demo.DAYS" = 99 }
Check ((Text $r).StartsWith("STATUS REJECTED") -and (Text $r).Contains("maximum")) "value above MAX: the engine rejects it (REJECTED, reason in the answer)"
$runId = [regex]::Match((Text $r), "run_id=([A-Za-z0-9_.\-]+)").Groups[1].Value
Check ($runId -ne "") "answer carries a run_id"
$inFile = Join-Path $tool ("in\" + $runId + ".txt")
Check ((Test-Path $inFile) -and ([System.IO.File]::ReadAllText($inFile) -eq ("callId=" + $runId + "`r`ntool_demo.DAYS=99`r`n"))) "input file written exactly (callId line, key=value, CRLF)"
Check ((Get-Content (Join-Path $tool "out\tool_ledger.jsonl") -Raw).Contains($runId)) "ledger line of the engine exists"
$r = CallTool $s "fixture_tool" @{ "nope" = 1 }
Check ($r.isError -eq $true -and (Text $r).Contains("not a parameter")) "unknown key refused by the adapter"
$r = CallTool $s "fixture_tool" @{ "callId" = "x" }
Check ($r.isError -eq $true) "callId cannot be set by the caller"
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
$errors = Stop-Server $s
Check ($errors -eq "") ("nothing on stderr" + $(if ($errors) { ": " + $errors } else { "" }))
Check ((Get-Content (Join-Path $tool "out\activity.log") -Raw).Contains("server stops")) "activity log written"

Write-Host "phase B: fake engine (no SAP)"
Copy-Item (Join-Path $here "fake_engine_runner.js") (Join-Path $tool "engine\runner.js") -Force
$s = Start-Server $tool 2
$r = CallTool $s "fixture_tool" @{ "tool_demo.DAYS" = 1 }
Check ((Text $r).StartsWith("STATUS OK")) "short run finishes inside the budget"
$firstId = [regex]::Match((Text $r), "run_id=([A-Za-z0-9_.\-]+)").Groups[1].Value
$r = CallTool $s "fixture_tool" @{ "tool_demo.DAYS" = 5 }
Check ((Text $r).StartsWith("RUNNING run_id=")) "long run: RUNNING after the budget"
$longId = [regex]::Match((Text $r), "run_id=([A-Za-z0-9_.\-]+)").Groups[1].Value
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
$null = Stop-Server $s
$log = Get-Content (Join-Path $tool "out\activity.log") -Raw
Check ($log.Contains("   | stub tick 1") -and $log.Contains("   | RESULT ")) "console lines of the run are in the activity log"

Write-Host "runs kept one level deeper (the GUI engine writes out\output\run...)"
$env:FAKE_NESTED = "1"
$s = Start-Server $tool 20
$r = CallTool $s "fixture_tool" @{ "tool_demo.DAYS" = 1 }
$nestedId = [regex]::Match((Text $r), "run_id=([A-Za-z0-9_.\-]+)").Groups[1].Value
Check ((Text $r).StartsWith("STATUS OK") -and (Test-Path (Join-Path $tool ("out\output\run_stub_" + $nestedId)))) "run finishes, its folder is under out\output"
$r = CallTool $s "fixture_tool_result" @{ run_id = $nestedId }
Check ((Text $r).StartsWith("STATUS OK") -and -not $r.isError) "result tool finds the nested run through the ledger"
$r = CallTool $s "fixture_tool_file" @{ run_id = $nestedId; path = "datasets\demo.tsv"; max_chars = 1000 }
Check ((-not $r.isError) -and (Text $r).Contains("characters 0 to 1000 of")) "file tool reads from the nested run folder"
$null = Stop-Server $s
Remove-Item Env:\FAKE_NESTED
$moved2 = Join-Path $base "moved2\fixture_tool"
New-Item -ItemType Directory -Path (Split-Path -Parent $moved2) | Out-Null
Copy-Item $tool $moved2 -Recurse
$s = Start-Server $moved2 2
$r = CallTool $s "fixture_tool_file" @{ run_id = $nestedId; path = "run.json" }
Check ((-not $r.isError) -and (Text $r).Contains("stub")) "nested run found after the folder was moved"
$null = Stop-Server $s

Write-Host "restart and a moved folder"
$moved = Join-Path $base "moved\fixture_tool"
New-Item -ItemType Directory -Path (Split-Path -Parent $moved) | Out-Null
Copy-Item $tool $moved -Recurse
$s = Start-Server $moved 2
$r = CallTool $s "fixture_tool_result" @{ run_id = $firstId }
Check ((Text $r).StartsWith("STATUS OK")) "after a restart in a moved folder the earlier run is found through the ledger"
$r = CallTool $s "fixture_tool_file" @{ run_id = $firstId; path = "run.json" }
Check ((-not $r.isError) -and (Text $r).Contains("stub")) "its evidence file is read from the new location"
$null = Stop-Server $s

Remove-Item $base -Recurse -Force
Write-Host ("failures: " + $failures)
exit $failures
