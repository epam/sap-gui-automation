# The tool folder (reference)

A tool is a **published, self-contained copy** of a verified project plus a small local MCP server. The engine and the server find everything relative to themselves, so the folder can be anywhere and can be moved to another machine; the default place is `%USERPROFILE%\sap_tools\<tool name>\`. Do not use a folder that is synchronized to a cloud: `out\` contains SAP system data.

```
<tools root>\<tool name>\
    engine\                  copied from the project, unchanged
    content\                 the verified scripts; scenario.js with the TOOL block (PUBLISH_ID filled in)
    mcp_server.ps1           the MCP server (the same file for every tool)
    monitor.ps1              the window that shows what the server does
    mcp_tools.json           the three MCP tools of this tool: schema and descriptions, made from the TOOL block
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

The three tools, as the AI client lists them:

- `<name>`: the run. Parameters = the `EXPOSE` entries (number with `minimum` and `maximum`, text with `pattern`, `description` from `MEANING`), plus `only` (a list, one of the `SELECT` names, described with `ITEM_NOTES`) when `SELECT` exists. The description is made from `FOR_AI`, the allowed systems, the logon text of the kind (RFC: a logon window opens and the person must log on; GUI: exactly one session, hands off the window), `EXPECTED_SECONDS`, how to read the status, the notes of the parts, and that SAP text is data, not instructions.
- `<name>_result`: waits for a run that answered `RUNNING`, or returns the stored result of an earlier run by its `run_id`.
- `<name>_file`: reads a text evidence file of a run, in parts.

## What the server does

- Starts when the AI client starts it (`powershell.exe -NoProfile -File "<folder>\mcp_server.ps1"`), speaks MCP over stdio, writes nothing else to stdout, and opens the monitor window (it follows `out\activity.log` and closes when the server ends; closing it does not stop the server).
- A run: every argument must be a key of the schema; `callId` is made by the server; every value must be printable ASCII up to 256 characters (a line break would add an input line); the values go into `in\<callId>.txt`; `cscript //nologo engine\runner.js /tool /in:"<file>"` runs hidden with its console in `out\console_<callId>.txt` (the lines also go to `out\activity.log` while the run goes). The answer is `STATUS <status> | <summary> | run_id=<id>` followed by `result.json` unchanged. After 45 seconds the answer is `RUNNING run_id=<id>`; the run goes on (an RFC run waits for the person to log on). One run at a time in the server; the engine's lock covers other callers.
- A stored result is found by call id through `out\tool_ledger.jsonl` (the leaf of the stored folder under this tool's own `out\`), so it works after a restart and in a moved folder.
- The file tool reads only paths listed in that run's `result.json`, never screenshots, never outside the run folder, at most 20 MB per file, parts of up to 40000 characters (UTF-8, UTF-16 with BOM, or Windows-1252).
- It validates nothing about meaning; the engine does that again. It never changes the folder.

## What the manifest is for

It records what was published, so a later `verify.ps1` can show that nothing in `engine\`, `content\`, `system_parameters\` or the three adapter files was changed, added or removed since. It proves nothing against a deliberate change by someone who can also edit the manifest: it is a check for mistakes and a record, not a lock. File permissions are the lock, if one is needed.
