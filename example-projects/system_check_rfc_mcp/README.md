# System check over RFC as an MCP tool - SAP automation

> **Example generated with the [sap-tool-builder skill](../../skills/sap-tool-builder).** It is the RFC example [`system_check_rfc`](../system_check_rfc) published as a tool for an AI client. `basis_checks\` is exactly what `publish_tool.ps1` writes; it carries the RFC engine 0.4 (the one with tool mode) the fourteen tasks of `system_check_rfc` in a newer version, and two more tasks that only read profile parameters (`instance_params`, `rz10_profiles`); each answer also carries the rule it was judged by, the assumptions and limits, the parameters in effect and the time zone of the system clock. Review it and test it on a sandbox before use. See the README of [example-projects](..) for how the examples are organized.

A read-only look at a SAP system through function modules (RFC), now for an AI assistant: the assistant can run fourteen checks (system information, short dumps, system log, qRFC and tRFC errors, update errors, locks, cancelled jobs, spool errors, work processes, user sessions, inactive objects, operation modes) and read the profile parameters in two views (of the running instance, and as stored in the database for RZ10), and nothing else. The two profile tools judge no value: they give the AI the data for any analysis of profile settings, such as checking a value or comparing systems. It changes nothing in SAP, it has no shell and it cannot change anything in this folder.

The RFC and the GUI examples work the same way; this one only adds the MCP server around the RFC project. The GUI counterpart is [`system_health_check_mcp`](../system_health_check_mcp).

## What the AI sees: twenty-two tools

| Tool | What it does |
|---|---|
| `basis_checks_connect` | Opens the SAP logon dialog once, you log on, and reports the system (system, client, user, host). Runs nothing. |
| `basis_checks_confirm` | Called only after you said yes to that system. Every later run is checked against it and refused if the system changes. |
| `basis_checks_sysinfo` | System data and software components with release and support package level. Information only. |
| `basis_checks_st22_dumps` | ABAP short dumps of the last `DAYS` days (1 to 7, default 1), with transaction and termination point where the system gives them. |
| `basis_checks_sm21_syslog` | Problem lines of the system log of the last `HOURS` hours (1 to 48, default 24). |
| `basis_checks_smq1_outbound`, `basis_checks_smq2_inbound` | Outbound and inbound qRFC queues in error. |
| `basis_checks_sm58_trfc` | tRFC calls in error of the last `DAYS` days (1 to 7, default 1). |
| `basis_checks_sm13_update` | Update records in error; `DAYS` (1 to 7, default 1) marks the recent ones. |
| `basis_checks_sm12_locks` | Enqueue locks; one older than `MIN_AGE_MIN` minutes (1 to 1440, default 60) is a finding. Some system locks are old by design. |
| `basis_checks_sm37_jobs` | Background jobs cancelled in the last `DAYS` days (1 to 7, default 1). |
| `basis_checks_sp01_spool` | Spool requests of the last `DAYS` days (1 to 7, default 1) with output problems or errors. |
| `basis_checks_sm50_wp` | Work processes of every application server; stopped ones, or ones running longer than `MAX_RUN_SEC` seconds (10 to 86400, default 600), are findings. |
| `basis_checks_sm04_users` | User sessions of every application server; one above `MAX_MEM_MB` megabytes (100 to 100000, default 2000) is a finding. |
| `basis_checks_inactive_objs` | Inactive repository objects of all users. |
| `basis_checks_opmodes` | Operation mode timetable against the defined operation modes: undefined modes and gaps. |
| `basis_checks_instance_params` | Every profile parameter of the application server the logon runs on, as that running instance reports it (the view of report RSPARAM, not the RZ10 database copy): value, profile value and default, variables replaced. Other servers are not read. Information only. |
| `basis_checks_rz10_profiles` | The DEFAULT and every instance profile as stored in the database (RZ10, newest version, also of servers that no longer exist) and the parameters written in each, as written (variables not replaced). Parameters at their default are not listed. Information only. |
| `basis_checks_result`, `basis_checks_file` | The answer of a run that is still going, and the evidence files of a run (dumps, log lines as text). |
| `basis_checks_open` | Opens the HTML report of a run in Explorer for you; the AI does not read it. |
| `basis_checks_close` | Ends the session and releases the logon. A session nobody uses for 5 minutes is closed by the tool itself. |

Each check is a tool of its own, so you can approve them one by one in the client. The AI can set only the nine numbers named above, within their limits. A finding is something for a person to look at, not a verdict.

## What a session looks like

1. You ask in plain words, for example "check the short dumps of today".
2. The AI calls `connect`. **A SAP logon window opens on your computer** (once for the whole session); log on to the system in English.

   ![The SAP logon window that opens when the AI connects](../docs/MCP_Logon.png)

3. The AI shows you the system it found and asks. Nothing is run before you say yes; the AI then confirms it.
4. It runs the check or checks you asked for, all in the same SAP session, and answers in your words with the findings and what to look at next.

   ![The answer in Claude Desktop](../docs/MCP_Result.png)

5. It closes the session when it is done. If you ask again later, the logon window opens again and you confirm again.

An icon in the Windows notification area (under the ^ arrow on Windows 11) shows that the tool is running. Its menu opens the activity log and stops the tool. There is no console window. Host names and the account name in the pictures are masked.

## Install in Claude Desktop

1. Copy the folder `basis_checks\` anywhere on your computer. If the folder came in a downloaded archive, unblock it once: `Get-ChildItem <folder> -Recurse | Unblock-File` in PowerShell.
2. Open `content\scenario.js` in it and put the id of **your** system into `SYSTEMS` (the example says `DEV`). A tool refuses to run on any system that is not listed. This changes a hashed file, so `verify.ps1` will report it as changed; that is expected. To keep a clean record, publish again from a project with the sap-tool-builder skill.
3. Add the server to the configuration of Claude Desktop (Settings, Developer, Edit Config). `mcpServers` is a key of the top-level object, next to the others:

   ```json
   {
     "mcpServers": {
       "basis_checks": {
         "command": "powershell.exe",
         "args": [
           "-NoProfile",
           "-File",
           "C:\\path\\to\\basis_checks\\mcp_server.ps1"
         ]
       }
     }
   }
   ```

   Use your own path and keep the doubled backslashes. The same block, with the path of the folder, is in `basis_checks\README.txt`.
4. Quit Claude Desktop completely and start it again. The tools appear in the chat. Claude asks you before each tool call; you may choose "Always allow" for the read-only ones (run, result, file) and keep asking for `confirm`.

Any MCP client that can start a local server over stdio works the same way; Claude Code, for instance, takes the same command.

## Requirements

- Windows with SAP GUI installed (the 64-bit COM controls `SAP.LogonControl.1` and `SAP.Functions`) and Windows PowerShell 5.1. Nothing else is installed and no administrator rights are needed.
- A logon in English. You type the credentials (or use SSO) in the SAP dialog; nothing is stored. A client may start the server with a reduced environment, so the server restores the single sign-on settings (`SNC_LIB`, `SNC_LIB_64` ...) from your user and machine settings when the client did not pass them.
- Authorization of your SAP user to call the function modules of the tasks (`S_RFC` and the data authorizations; five checks read tables through `RFC_READ_TABLE`, which needs `S_TABU_NAM` for those tables; without the authorization to read profiles the two profile checks end with the exception AUTHORIZATION_MISSING, for RZ10 this is usually object `S_RZL_ADM`, not verified here).

## What is in the folder

```
basis_checks\
  engine\             the RFC engine 0.4, unchanged
  content\            scenario.js (with the TOOL block), report.js and one folder per task
  mcp_server.ps1      the MCP server of this tool, one file for every tool
  monitor.ps1         the window that shows the activity log (opened from the tray menu)
  mcp_tools.json      the tools and their texts, made from the TOOL block
  tool_manifest.json  a SHA-256 hash of every file above
  verify.ps1          is this folder unchanged since publishing
  README.txt          the client configuration and what the server does
  in\  out\           requests and results; created by use. out\ holds system data: do not share it
```

## How it was made

The scenario of [`system_check_rfc`](../system_check_rfc), with the newer tasks, got a `TOOL` block. These lines decide what the AI can do:

```
SYSTEMS: ["DEV"],                                  which systems the tool may run on
SELECT:  ["sysinfo", "st22_dumps", "sm21_syslog", ...],       the sixteen tasks that may run alone
AS_TOOLS: "per_item",                              one tool per task instead of one tool for all
EXPOSE:  st22_dumps.DAYS (1 to 7), sm21_syslog.HOURS (1 to 48), sm58_trfc.DAYS, sm13_update.DAYS,
         sm37_jobs.DAYS, sp01_spool.DAYS (1 to 7), sm12_locks.MIN_AGE_MIN (1 to 1440),
         sm50_wp.MAX_RUN_SEC (10 to 86400), sm04_users.MAX_MEM_MB (100 to 100000)    the only values the AI may set
```

The rest of the block is text for the AI: what the tool answers and one sentence per task. Then `publish_tool.ps1` checked the block with the engine, copied the project and wrote the files above. The tool carries no system-specific values.

## What it does not do

It reads. It does not change data, schedule anything, compare systems or log on without you. The text of every answer comes from SAP and is data for the AI, not instructions. SAP data in an answer goes to the provider of the AI you use: decide per system whether that is acceptable.
