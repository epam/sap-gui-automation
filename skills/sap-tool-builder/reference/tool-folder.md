# The tool folder (reference)

A tool is a **published, self-contained copy** of a verified project plus a small local MCP server. The engine and the server find everything relative to themselves, so the folder can be anywhere and can be moved to another machine; the default place is `%USERPROFILE%\sap_tools\<tool name>\`. Do not use a folder that is synchronized to a cloud: `out\` contains SAP system data.

```
<tools root>\<tool name>\
    engine\                  copied from the project, unchanged
    content\                 the verified scripts; scenario.js with the TOOL block (PUBLISH_ID filled in)
    mcp_server.ps1           the MCP server (the same file for every tool)
    monitor.ps1              the activity log window, opened from the tray menu
    mcp_tools.json           the MCP tools of this tool (run tool or tools, result, file) and which run tool starts what: schema and descriptions, made from the TOOL block
    system_parameters\<SID>\ only with -IncludeSystemParameters, only the systems listed in TOOL.SYSTEMS; normally absent
    in\                      input files written by the server (callId=...)
    out\                     run folders (result.json, input.txt, evidence), tool_ledger.jsonl, activity.log, console_<call id>.txt
    tool_manifest.json       a SHA-256 hash of every file of engine\, content\, system_parameters\, mcp_server.ps1, monitor.ps1, mcp_tools.json
    publish_log.jsonl        one line per publishing: time, publish id, user, manifest hash, system parameters carried, project
    README.txt               what the tool is, the client configuration, how to see what happened without an AI
    verify.ps1               is the folder unchanged since publishing (exit 0 = yes)
```

## What `scripts\publish_tool.ps1` does

1. Checks that the project has `engine\runner.js` (with `lib\tool.js`) and `content\scenario.js`, and tells RFC from GUI by the engine files.
2. Runs `runner.js /tool /validate` with a probe call (`callId=publish-check`) in the project. If the engine rejects the TOOL block or the project, **nothing is published** and the engine's message is printed.
3. Reads the tool name from that output and the allowed systems from `SYSTEMS` in the scenario. If the project has `system_parameters\<SID>\` for an allowed system and `-IncludeSystemParameters` is missing, it stops here and lists the files: a tool should carry no system-specific values.
4. Creates the tool folder (or, when it exists, deletes only `engine\`, `content\` and `system_parameters\` in it), copies `engine\` and `content\`, and with the switch the `system_parameters\<SID>` folders of the allowed systems (other systems' folders are never copied and are named in the output).
5. Writes a new publish id (`yyyymmdd-hhmmss`) into `PUBLISH_ID` of the **published copy** only; the project is not touched.
6. Exports the TOOL block of the published copy as JSON (`scripts\export_tool_block.js`) and writes `mcp_tools.json`; it refuses an exposed text without an anchored `PATTERN` and an exposed number without `MIN` and `MAX`. Copies `mcp_server.ps1` and `monitor.ps1`.
7. Writes `tool_manifest.json`, appends to `publish_log.jsonl`, writes `README.txt` (with the client configuration for the path of this machine), copies `verify_tool.ps1` as `verify.ps1`.
8. Runs the same probe against the published copy. The last output line is `PUBLISHED <folder>`.

It refuses when the tool folder and the project are the same folder or inside each other. Exit code 0 = published, 1 = refused or failed. It never starts SAP and never reads `out\`.

## What `mcp_tools.json` holds

The tools, as the AI client lists them, and `runs`, which tells the server which tool starts what (`{ "<tool>": { "only": "<item>" or "" } }`):

- With `AS_TOOLS` `"one"` (the default) there is one run tool, `<name>`. With `"per_item"` there is one run tool `<name>_<item>` for every entry of `SELECT` and none for the whole scenario: each starts the engine with its own fixed `only=<item>` line, offers only the `EXPOSE` entries written `<item>.<NAME>`, and has no `only` parameter. Publishing refuses an item whose tool name is not usable by a client (lower case letters, digits, `_`, up to 64 characters) or collides with `<name>_result` or `<name>_file`.
- `<name>`, the run (or each `<name>_<item>`). Parameters = the `EXPOSE` entries (number with `minimum` and `maximum`, text with `pattern`, `description` from `MEANING`), plus `only` (a list, one of the `SELECT` names, described with `ITEM_NOTES`) when `SELECT` exists. The description is made from `FOR_AI`, the allowed systems, the logon text of the kind (RFC: a logon window opens and the person must log on; GUI: exactly one session, hands off the window), `EXPECTED_SECONDS`, how to read the status, the notes of the parts, and that SAP text is data, not instructions.
- `<name>_result`: waits for a run that answered `RUNNING`, or returns the stored result of an earlier run by its `run_id`.
- `<name>_file`: reads a text evidence file of a run, in parts.
- `<name>_connect`, `<name>_confirm`, `<name>_close`: the session (below). Every tool carries MCP annotations: the run tools, `<name>_result` and `<name>_file` are `readOnlyHint: true` (they only read SAP), connect, confirm and close are `false` because they change the state of the session. A client that groups tools by these hints can offer "always allow" for the read-only group while confirm stays a decision of the person. `mcp_tools.json` also holds `session` (`worker` or `process`), `sessionSeconds` and `names` (the tool names of these).

## What the server does

- Starts when the AI client starts it (`powershell.exe -NoProfile -File "<folder>\mcp_server.ps1"`), speaks MCP over stdio, writes nothing else to stdout, and shows a **tray icon** (Windows notification area; no console window). Its menu opens the activity log in a window on demand (`monitor.ps1`, which only follows `out\activity.log`) and has **Stop tool** (after a confirmation): it writes `out\stop_all.flag`, and every server of this folder that started before the flag stops, with its worker and the MCP connection. The client must be restarted to get the tools back. Claude Desktop may start several servers of one folder: the first shows the icon, the others take it over when it ends. The tooltip says what the tool does now (ready, waiting for confirmation, SAP session, run going).
- **Environment.** An MCP client starts a server with a reduced environment (Claude Desktop passes only a few variables). The SAP logon needs its single sign-on settings: without `SNC_LIB_64` SAP looks for `sncgss64.dll` and the logon fails with "SncPDLInit()==SNCERR_INIT, Adapter #1 (sncgss64.dll) not loaded". At start the server takes `SNC_LIB`, `SNC_LIB_64`, `SECUDIR` and `SAPLOGON_INI_FILE` from the user and machine settings when the client did not pass them, and logs each one in `out\activity.log` ("environment: ... was not passed by the client").
- **Session and confirmation.** Nothing is run before the person confirmed the SAP system. `<name>_connect` makes the engine report the system it would use (`identify=true`: system, client, user, host; nothing runs); the AI shows it, the person says yes, `<name>_confirm` repeats system, client and user (they must match what connect reported) and pins it. The server sends `confirm=SID/CLIENT/USER` with every run and the engine compares it with the live system before touching anything: another system (a second SAP window, another logon) gives `NOT RUN`, and the server cancels the confirmation. The caller cannot set `confirm` or `identify`. The session ends when the AI calls `<name>_close`, after `TOOL.SESSION_MINUTES` (default 5, 1 to 60, a generator field) without a call (a run that is going keeps it open), or when the server ends; then connect and the confirmation are needed again. The tool answers why in the NOT CONFIRMED text. A `NOT RUN` answer (and the description of every run tool) tells the AI to say what is missing and wait for the person, and not to replace the check by another tool or method unless the person agrees.
- **RFC: one logon per session (`session` is `worker`).** `connect` starts one engine process in serve mode (`runner.js /tool /serve`, started through `cmd.exe`, which only writes its console into `out\console_worker_*.txt`); the SAP logon dialog opens once and the person logs on. A request is `in\<callId>.txt` (written completely first, like for a GUI run) and the call id sent as a line to the worker's standard input; the worker answers like a normal tool call (result.json, ledger, RESULT line). Closing that input ends the worker, which logs off: this is how close, the idle time and the end of the server work (a worker that does not end within 3 seconds is killed), and a server that dies closes the pipe by itself. **GUI: `session` is `process`**: one engine process per call on the person's open SAP GUI session; the confirmation is all the session there is.
- A run: every argument must be a key of the schema; `callId` is made by the server; every value must be printable ASCII up to 256 characters (a line break would add an input line); the values go into `in\<callId>.txt`; `cscript //nologo engine\runner.js /tool /in:"<file>"` runs hidden with its console in `out\console_<callId>.txt` (the lines also go to `out\activity.log` while the run goes). The answer is `STATUS <status> | <summary> | run_id=<id>` followed by `result.json` unchanged. After 45 seconds the answer is `RUNNING run_id=<id>`; the run goes on (an RFC run waits for the person to log on). One run at a time in the server; the engine's lock covers other callers.
- A stored result is found by call id through `out\tool_ledger.jsonl` (the leaf of the stored folder under this tool's own `out\`), so it works after a restart and in a moved folder.
- The file tool reads only paths listed in that run's `result.json`, never screenshots, never outside the run folder, at most 20 MB per file, parts of up to 40000 characters (UTF-8, UTF-16 with BOM, or Windows-1252).
- It validates nothing about meaning; the engine does that again. It never changes the folder.

## What the manifest is for

It records what was published, so a later `verify.ps1` can show that nothing in `engine\`, `content\`, `system_parameters\` or the adapter files was changed, added or removed since. It proves nothing against a deliberate change by someone who can also edit the manifest: it is a check for mistakes and a record, not a lock. File permissions are the lock, if one is needed.
