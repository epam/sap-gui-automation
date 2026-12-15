# Design notes

For people who change the skills. Not needed to use them.

These notes say how the skills are built and why. The contracts themselves are the reference pages next to each skill (`reference\`): the skills and the AI read those, so they are the specification and this file does not repeat them. Read this file for the reasons behind the shape, the traps that cost time, and what has been proven on a real SAP system.

## 1. What this is

Three skills in one repository. They share a style and one contract (tool mode), nothing else.

| Skill | What it does | Runs on |
|---|---|---|
| `sap-gui-automation` | SAP GUI scripting: steps (one transaction each), a scenario, checks, an evidence report. Engine 2.x | JScript under WSH (`cscript`) |
| `sap-rfc-automation` | Function modules over RFC through the SAP GUI COM controls: tasks, a scenario, a design session on a sandbox, datasets and a report. Engine 0.4 | JScript under WSH |
| `sap-tool-builder` | Turns a verified project into a tool folder with its own small local MCP server, so an AI client can run read-only checks | Windows PowerShell 5.1 |

The work is linear. A team builds and tests a script with its own skill on a sandbox, runs it without any AI, and only when it is trusted publishes it as a tool. Publishing copies; it never changes the project. The AI client has no shell and can only call the tools of the published folder.

This is a small automation tool for a Basis team: local, read-only, no enterprise integration. Complex orchestration, scheduling, comparing systems and tasks that change data belong in another tool, or are not supported yet.

## 2. Hard constraints

- Pure JScript under WSH, ES3 style, ASCII files. No Python, no installation, no administrator rights. The builder and the server are Windows PowerShell 5.1 started with a plain `-File`.
- 64-bit `cscript` only: the SAP GUI controls are registered for 64-bit.
- Libraries are found through COM (`SAP.LogonControl.1`, `SAP.Functions`, the SAP GUI scripting engine), never by an absolute path.
- Logon is interactive: the person chooses the system and types credentials (or uses SSO) in the SAP dialog. Nothing is stored.
- English only: texts from SAP depend on the logon language and the checks compare texts. The RFC engine presets the language and stops when it is not EN.
- Small footprint: write only below the output folder, no environment variables set by the engine, no registry or system changes.
- Read-only: tasks that change data are not supported (stateful calls such as a BAPI with a commit are untested).

## 3. Projects and engines

A project is a folder with the engine copied unchanged (its version is printed on every run), `content\` (scenario, one folder per step or task, an optional report builder) and `system_parameters\<SID>\` (only values that differ per system). `out\` holds what a run writes. A project runs without Claude or any AI; the skill folder in this repository is the master copy and a copy in a project can drift.

- **Parameters**, later wins: default in the step or task, scenario `PARAMS`, system `global.js`, system step or task `config.js`, system `scenario.js`, command line. The run record shows the origin of every value. A value that belongs to a system never goes into content.
- **Status** per item: `OK`, `FINDINGS` (something for a person to look at, a pointer and not a verdict), `ERROR`, and `EVIDENCE` (GUI, evidence only) or `NOT CHECKED` (RFC). Exit code 0 when nothing was found, 1 for findings or errors, 2 for bad arguments or no logon.
- **Evidence has two layers.** The engine's own trace (every call, every input read back) is trusted. What a task reports is declared and untrusted: the engine verifies that the rows a task says it examined equal the rows SAP returned, and turns the status into `ERROR` when they differ.
- **RFC: function modules only.** Tables, structures and reports are reached only through function modules. A task may call only the modules it declares, with access `read`.
- **Tasks and steps are independent**; a failed one never blocks the others. A scenario is a named list with one logon and one report, no data passing between tasks. (The GUI scenario can pass an exported list to a later step; such a step cannot run alone.)
- **The engine stays simple.** It checks only what it sees itself (calls, read-back, row counts). The skill's text and templates guide the generated code; scanning generated code was rejected.

## 4. Tool mode (contract 1)

The engines have a mode, `runner.js /tool /in:<file>`, for an AI caller; see `reference\tool-mode.md` of each skill.

- The caller's values come from one input file of `KEY=VALUE` lines. Nothing in it is ever evaluated. Values are printable ASCII, checked against the TOOL block before SAP is touched.
- The TOOL block in `content\scenario.js` states what may be set: exposed parameters with a range or an anchored pattern, never technical or system-specific ones, never lists. `SELECT` lists the steps or tasks that may run alone (`only=`); a GUI step qualifies only when nothing ties it to its neighbours. `AS_TOOLS` decides whether the AI gets one run tool or one per item. `SYSTEMS` is a guard (which systems the tool may run on), not system data.
- Reserved keys: `callId`, `only`, `identify=true` (report the system, run nothing) and `confirm=SID/CLIENT/USER` (required for every run, compared with the live system before any step).
- Every call leaves `result.json`, a ledger line and a `RESULT <path>` line, also a rejected one. Statuses: `OK`, `FINDINGS`, `ERROR`, `REJECTED` (the values were refused, nothing ran), `NOT RUN` (the system or SAP state was wrong), `IDENTIFIED`.
- One run at a time per tool folder (a lock folder that the running process keeps open, so a lock left by a dead process is taken over at once).
- `lib\tool.js` is the same file in both skills; a test checks it.

## 5. The published tool and its MCP server

`publish_tool.ps1` validates the project with the engine, copies `engine\` and `content\`, exports the TOOL block, writes `mcp_tools.json`, the manifest, a log, a README with the client configuration, `verify.ps1`, and copies the server. See `skills\sap-tool-builder\reference\tool-folder.md`.

- **Tools the AI sees:** `<name>_connect`, `<name>_confirm`, the run tool (or one `<name>_<item>` per item), `<name>_result`, `<name>_file`, `<name>_close`. The descriptions are everything the AI knows; they come from `FOR_AI`, `MEANING`, `ITEM_NOTES` and fixed texts.
- **Who can do what.** The AI can only run the allowed items with the exposed values and read the files a run lists. It cannot edit the folder or the engine. What protects: the exposed keys and their limits (checked again by the engine), the SAP authorizations of the logon user, the person at the machine, and the confirmation of the system. What does not: a client that also gives the AI a shell on the same machine, and the fact that SAP data goes to the model provider (the user's decision per system).
- **Confirmation.** Nothing runs before the person confirmed the system that `connect` reported. The server sends the confirmed `SID/CLIENT/USER` with every run and the engine refuses another system (a second SAP window, another logon), after which the server cancels the confirmation. The AI cannot set `confirm` or `identify`.
- **Session.** It ends when the AI calls `close`, after `SESSION_MINUTES` (default 5) without a call (a run that is going keeps it open), or when the server ends. A new session needs `connect` and a new confirmation. For an RFC tool the session is a worker: one engine process (`/tool /serve`) that logs on once, reads call ids from its standard input, answers each (the request is `in\<callId>.txt`) and logs off when the input closes. For a GUI tool each call is its own engine process on the open SAP GUI session.
- **Long runs.** A client times out after about a minute, so a run waits 45 seconds and then answers `RUNNING <run_id>`; `<name>_result` waits again. A GUI run that outlives the client's connection keeps going; an RFC run ends with its worker when the server ends.
- **Evidence files.** The file tool reads only paths listed in that run's `result.json`, in parts, never screenshots or the HTML report, never outside the run folder.
- **Report and screenshots.** The HTML report is built in tool mode like in a normal run (the project's `report.js`, for the selected parts of a run of parts); it is for the person. The run answers say nothing about it: `connect` tells the AI to remind the person once and to offer it at the end of the work; the AI does not read or forward it. A `file:///` link was tried first and is not clickable in Claude Desktop, so a tool with a report has `<name>_open`: the server starts Explorer with the report selected (about 25 lines; client independent, the path only from the run's `result.json`). Building it only on request was rejected: the RFC report is made from the in-memory data of the run (`run.json` has no rows), so a later build needs the worker to keep every run, and the GUI engine would need a second mechanism. GUI screenshots are `SCREENSHOTS: false | "on_request" | true`. They are switched off per call by a flag file in the capture folders, so the steps (which call the capture themselves) do not change. With `"on_request"` the person decides: `connect` tells the AI to ask in the same message as the system check, `confirm` carries the answer (optional boolean), the server keeps it for the session and writes `screenshots=true` into every run's input. The run tools have no such parameter, so the AI cannot switch pictures on by itself. A tool without screenshots says so to the AI.
- **Tray icon, no console.** The server shows a notification-area icon on its own thread (a runspace with a message loop), one per tool folder (a mutex; another server of the same folder takes it over). The menu opens the activity log on demand and stops the tool (a flag file that every older server obeys). If the icon fails it is logged and the tool goes on.
- **Environment.** An MCP client starts a server with a reduced environment, so the SAP single sign-on settings (`SNC_LIB`, `SNC_LIB_64`, `SECUDIR`, `SAPLOGON_INI_FILE`) are restored from the user and machine settings when the client did not pass them. Nothing is hard-coded.
- **No system-specific values by default.** A tool carries none and runs on every system in `SYSTEMS`; `-IncludeSystemParameters` is needed, after the user understood what travels. The manifest and `verify.ps1` find mistakes and record what was published; they are not a lock. File permissions are the lock.
- **Annotations.** Run, result and file tools are marked read-only; connect, confirm and close are not, so a client can allow the first group while the person still approves `confirm`.

## 6. Decisions and their reasons

| Decision | Reason |
|---|---|
| WSH JScript, no installation | A Basis team has Windows and SAP GUI and nothing else; no admin rights; nothing that antivirus dislikes. |
| Interactive logon, nothing stored | No secret to protect; SSO works as it does for the person; the person is present for every logon. |
| Read-only by declaration | SAP has no read or write flag on function modules. The flag lives in our metadata and is a safety aid; real enforcement is the logon user's authorization. An unclassified module counts as write. |
| No per-task `spec.md`, no scanning of generated code | Tried and dropped as over-engineering. Commented code and the skill's guidelines carry the meaning; the engine checks what it can see. |
| The AI has no shell; a local MCP server per tool | A shell would let the AI edit the engine. The movable folder with its own server is a real boundary against tampering. |
| Values only through a file, only paths on command lines | Windows PowerShell 5.1 mangles embedded double quotes in arguments to native programs. |
| Confirmation of the system, checked on every call | Prevents a run on the wrong system when a second SAP window is opened or another logon happens. |
| Session ends on close or idle | A SAP session under a person's credentials should not stay open unattended. |
| RFC worker, one logon per session | A logon needs the person and a tool is called many times. |
| Worker fed over standard input | The first version polled a queue folder and died of a file that vanished while it listed the folder; a pipe removes the folder, the polling, the temporary file and the process check, and a dead server closes it by itself. |
| 45 second budget, then `RUNNING` | Clients time out near a minute; an RFC run may wait for a person to log on. |
| One tool per item is optional (`AS_TOOLS`), decided when the tool is generated | Finer approval and a better fit for clients with short limits; a case-specific choice does not belong in the engine. Each item must pass the engine's "can run alone" check. |
| `NOT RUN` answers say: tell the person and wait | Observed: an AI that found a tool not runnable switched to a different tool with different checks on its own. |
| `SYSTEMS` is required, exact ids, no wildcard, no switch to turn it off | A tool made for one system must not read another by accident; `"DEV"` (every client) or `"DEV/100"` (one client) is enough. The builder says this when the list is decided and recommends listing every intended system at once. |
| A system may be added in the published folder, without publishing | The engine reads `SYSTEMS` from the tool folder's `content\scenario.js` (the RFC worker at its start, so close and connect again); rebuilding a tool just to add a system is out of proportion. The connect and run descriptions and the README say how, name no absolute path (a folder is moved or comes from a package; an earlier version named the project path, which was the staging path in packages), and remind that the project needs the same change and that `verify.ps1` then reports the file. The descriptions keep the list of publishing ("when the tool was published"). This is the only allowed hand edit of a tool folder. |
| Screenshots are the person's choice at confirm, not a parameter of the run tool | Pictures of SAP screens are data that may leave the machine and slow a run; the person already answers the system question at that moment. The report is always produced and only offered once: per-check reports listed after every run were noise, and passing it through the AI duplicates the result and fills its context. |
| MCP tools are read-only by design | An AI that changes a SAP system needs more control than a local tool gives. The builder refuses a write tool, both engines require `TOOL.MODE "read"` and the RFC engine refuses `ACCESS: "write"`. This is not a hard protection: read-only rests on what the task or step declares (RFC: the `ACCESS` of each function module, GUI: a declaration only), and nothing stops a function module or a recorded step from writing. So the declaration rests on the person: a task, step or tool is marked read-only only when the user clearly understands what it does on SAP and why; the coaching skills ask this during generation and need a clear confirmation (RFC: per function module, builder: per check). Write tools are not supported yet; they may come later as separate development, most probably switched on per tool by configuration; not now. |
| GUI changes are small recorded steps, no engine guard | A change step is guarded by its own pre-check (skip when already done) and post-check (verify), which the skill offers at build time; the double-click start shows the system. A run that fails in the middle ends with a non-zero exit code and a log of each step, and the person checks and fixes the system. Complex changes are out of scope: a script cannot control them, and a guard in the engine would cost the simplicity. |
| Exactly one SAP GUI session for GUI runs | The scripts drive the first session; with several open they could run on a system nobody meant. |
| Tests in the repository, working notes not | The tests prove the boundary code offline; notes contain history and real system data. |

## 7. Traps

Windows PowerShell 5.1:
- In an array literal or an argument list the comma binds tighter than `+`: `@("a" + "b", "c")` and `New-Object T($x, "n" + $y)` do not do what they look like. Parenthesize every concatenation.
- A function that returns one object returns the object, not an array: use `@(f).Count`.
- `ConvertTo-Json` pads output with long runs of spaces; write configuration text by hand. `ZipFile.CreateFromDirectory` writes backslashes in entry names, which other unzip tools mishandle; write the entries yourself.
- `Start-Process` cannot give a child a pipe; use `System.Diagnostics.Process` (with `cmd.exe /c` redirecting the child's console to files).
- `$input` is an automatic variable. Scripts started by `-File` obey the user's execution policy; files from a downloaded archive may need unblocking.
- stdout of the server is the MCP channel: raw UTF-8 stream, no BOM, nothing else may write to it.

JScript and WSH:
- A file object that is not closed stays locked until the process ends. Harmless in a one-shot run, a lock in a long-lived worker. Close what you read and write.
- COM dates arrive as `typeof "date"`, a time has the year 1899; normalize them.
- `WScript.Quit` inside a function that a loop calls ends the loop; return an exit code instead.

SAP:
- Table inputs are written with `AppendRow()` plus `Value(row, "FIELD") = x`; other forms are accepted silently and write nothing, so every input is read back.
- `Functions.Add(fm)` returns the same call object with the tables of the previous call: remove before adding, and an answer can be read only until the same module is called again.
- A run that reads the system log through `SXMI_XMB_SYSLOG_READ` leaves an audit entry; the examples use another route.
- The RFC engine checks no function module interface and no release. A task declares its function modules (`ACCESS` read), the interface is read once, at design time, on the sandbox (`describe`), and a tool is limited by system id, not by release. On another system the call simply runs: a missing module or input ends the task with `ERROR`, an absent output field reads as empty, so a task judges counts and says so when a result looks empty. The release is recorded in the run record and the trace.
- `RFC_SYSTEM_INFO`: `RFCSI_EXPORT-RFCHOST` is cut at 8 characters; the full host name is in `RFCHOST2` (32). The engine reads `RFCHOST2` and falls back to `RFCHOST`.
- The SAP RFC library writes `dev_rfc.log` into the current folder; the engine sets the current folder to the run folder.

## 8. What is verified

On a real SAP sandbox, by hand: RFC calls through the engine (dumps, system log, qRFC queues); a whole GUI health check; an MCP client calling an RFC tool and a GUI tool, including a long run that answers `RUNNING` and is polled; the confirmation flow; one RFC logon reused for several calls through the worker; Claude Desktop starting the servers (and the SNC settings it leaves out); the tray menu seen by a person; `close` and the idle close (the logon ends, and the client asks for a new logon and confirmation at the next request); a GUI tool moved to another machine; the full host name from `RFCHOST2`; a system added by hand to `SYSTEMS` in a published RFC tool folder.

Offline, by the tests in `tests\` (see its README): the engines' tool mode and real run path (a stand-in library replaces the RFC library), the builder scripts, the MCP server with a real and a fake engine, confirmation, close, idle, a lost worker, a changed system, stop from the tray, the tray icon starting and being removed, `SYSTEMS` with and without a client.

Not verified: SAP-side idle disconnects of a long-lived logon; an RFC tool moved to another machine; MCP clients other than Claude Code and Claude Desktop.

## 9. Conventions

- Files are ASCII; the repository uses CRLF in the working tree. Names in code are readable words (`engine`, `manifest`), not abbreviations such as `ctx`; a test checks it.
- Before staging anything: scan the changed files for real system ids, users, hosts, people and local paths. Examples and fixtures use neutral values (`DEV`).
- Run both suites after any change to an engine, the server or the builder: `maintainers\tests\run_tests.ps1` and `maintainers\tests\run_adapter_tests.ps1`. A new engine rule gets a case in `cases.json` (data), not new code.
- Do not update the engine inside an example project unless that example is the point of the change; each example's README states the engine it carries.
- A real call through MCP needs the person at the machine (a logon window opens). Do not start one unattended.

## 10. Ideas not built

- Tasks that change data: prerequisites and an explicit confirmation before a destructive step.
- Reading a SAP trace to find the function modules of a transaction.
- A hash check of the tool folder at server start; a tamper-evident ledger.
- Grouping several RFC tasks into one tool call that shares one logon, for engines run without the server.
- Measure the cost of a first tool. The yardstick is building time against the time saved. Time once, with a person new to it, from recording to the first green run and from a task to the first report; if the project skeleton is the slow part, look for a shorter path for a one-step job.
