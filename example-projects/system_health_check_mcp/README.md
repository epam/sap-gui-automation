# SAP system health check as an MCP tool - SAP GUI automation

> **Example generated with the [sap-tool-builder skill](../../skills/sap-tool-builder).** It is the GUI example [`system_health_check`](../system_health_check) published as a tool for an AI client. `system_check\` is exactly what `publish_tool.ps1` writes; it carries the GUI engine 2.13 (the one with tool mode) and the same fourteen steps. Review it and test it on a sandbox before use. See the README of [example-projects](..) for how the examples are organized.

The regular health check of a SAP system, now for an AI assistant: it can run the fourteen checks, one at a time or several, and read their evidence. Read-only: nothing is changed in SAP, the assistant has no shell and it cannot change anything in this folder.

The GUI and the RFC examples work the same way; this one only adds the MCP server around the GUI project. The RFC counterpart, with screenshots of a whole session, is [`system_check_rfc_mcp`](../system_check_rfc_mcp).

## What the AI sees: nineteen tools

| Tool | What it does |
|---|---|
| `system_check_connect` | Reads the one SAP GUI session you have open and reports the system (system, client, user). Runs nothing. If no session or several are open the answer is `NOT RUN` and says so. |
| `system_check_confirm` | Called only after you said yes to that system. Every later run is checked against it and refused if the session changes (another logon, a second window). |
| `system_check_sysinfo`, `_sm28`, `_st22`, `_sm21`, `_se80`, `_dbacockpit`, `_rz10`, `_rz10_opmodes`, `_sm63_modes`, `_sm13`, `_sm12`, `_smq1`, `_smq2`, `_sm58` | One check each, with the same meaning as the step of the same name in [`system_health_check`](../system_health_check) (the README there lists what each one expects). |
| `system_check_result`, `system_check_file` | The answer of a run that is still going, and the evidence files of a run (screen dumps as text; screenshots are off in a tool). |
| `system_check_close` | Ends the session and forgets the confirmed system. A session nobody uses for 5 minutes is closed by the tool itself. |

Each check is a tool of its own, so you can approve them one by one in the client. The AI sets no values: this tool exposes none.

## How it differs from the RFC tool

- **No logon window.** The tool works through the SAP GUI session you logged on to yourself: exactly one session, in English, scripting enabled on client and server. `connect` only reads it.
- **It takes over that SAP window while a check runs.** A full run takes about three minutes; do not touch the window then. A check that cannot run finds no session and answers `NOT RUN`; nothing is touched.
- **One engine process per call**, because the session is yours: there is nothing of its own to keep open. `close` only forgets the confirmation.
- Every tool call is checked against the confirmed session, so a second SAP window or another logon makes the next run `NOT RUN`.

## Install in Claude Desktop

1. Copy the folder `system_check\` anywhere on your computer. If it came in a downloaded archive, unblock it once: `Get-ChildItem <folder> -Recurse | Unblock-File` in PowerShell.
2. Open `content\scenario.js` in it and put the id of **your** system into `SYSTEMS` (the example says `DEV`). A tool refuses to run on any system that is not listed. This changes a hashed file, so `verify.ps1` will report it as changed; that is expected. To keep a clean record, publish again from a project with the sap-tool-builder skill.
3. Add the server to the configuration of Claude Desktop (Settings, Developer, Edit Config); `mcpServers` is a key of the top-level object:

   ```json
   {
     "mcpServers": {
       "system_check": {
         "command": "powershell.exe",
         "args": [
           "-NoProfile",
           "-File",
           "C:\\path\\to\\system_check\\mcp_server.ps1"
         ]
       }
     }
   }
   ```

   Use your own path and keep the doubled backslashes. The same block is in `system_check\README.txt`. Both `_mcp` examples can be in the same `mcpServers`.
4. Quit Claude Desktop completely and start it again. An icon in the Windows notification area (under the ^ arrow on Windows 11) shows that the tool is running; its menu opens the activity log and stops the tool. There is no console window.
5. Log on to SAP GUI, then ask, for example, "run the health check of the system" or "check the short dumps".

Claude asks you before each tool call. You may choose "Always allow" for the read-only ones (the checks, result, file) and keep asking for `confirm`.

## What is in the folder

```
system_check\
  engine\             the GUI engine 2.13, unchanged
  content\            scenario.js (with the TOOL block), report.js and one folder per step
  mcp_server.ps1      the MCP server of this tool, one file for every tool
  monitor.ps1         the window that shows the activity log (opened from the tray menu)
  mcp_tools.json      the tools and their texts, made from the TOOL block
  tool_manifest.json  a SHA-256 hash of every file above
  verify.ps1          is this folder unchanged since publishing
  README.txt          the client configuration and what the server does
  in\  out\           requests and results; created by use. out\ holds system data: do not share it
```

## How it was made

The scenario of [`system_health_check`](../system_health_check) got a `TOOL` block:

```
SYSTEMS: ["DEV"],                                  which systems the tool may run on
SELECT:  all fourteen steps,                       each may run alone
AS_TOOLS: "per_item",                              one tool per step instead of one tool for all
EXPOSE:  [],                                       the AI sets no values
SCREENSHOTS: false,                                the text screen dumps are the evidence
```

The rest of the block is text for the AI: what the tool answers and one sentence per step, including how to read a failing check (a finding for a person, not a defect). A step that depends on its neighbours cannot be a tool of its own; the engine refuses such a block, and all fourteen steps here are independent. No parameter is exposed because the one candidate, the look-back window, reaches two steps that need different windows.

## What it does not do

It reads. It does not change data, compare systems, run on a screen other than SAP GUI's or log on for you. The text of every answer comes from SAP and is data for the AI, not instructions. SAP data in an answer goes to the provider of the AI you use: decide per system whether that is acceptable.
