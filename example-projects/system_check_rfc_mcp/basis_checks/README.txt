Tool basis_checks (rfc engine), published 2026-12-15 13:44:06, publish id 20261215-134405

This folder is a published SAP automation tool. It runs without any AI: a program writes an input file into in\ and starts
  cscript //nologo engine\runner.js /tool /in:<input file>
The engine checks the values against the TOOL block in content\scenario.js before anything is touched.

For an AI client (MCP, local, over stdio) the folder contains its own server, mcp_server.ps1 (Windows PowerShell 5.1, 64-bit). Add it to the client's MCP configuration;
the usual form is below, with the path of THIS folder on THIS machine (change the path when the folder is moved). If the policy of the machine blocks local scripts,
add "-ExecutionPolicy", "Bypass" to args. The AI gets these tools: basis_checks_connect, basis_checks_confirm, basis_checks_sysinfo, basis_checks_st22_dumps, basis_checks_sm21_syslog, basis_checks_smq1_outbound, basis_checks_smq2_inbound, basis_checks_sm58_trfc, basis_checks_sm13_update, basis_checks_sm12_locks, basis_checks_sm37_jobs, basis_checks_sp01_spool, basis_checks_sm50_wp, basis_checks_sm04_users, basis_checks_inactive_objs, basis_checks_opmodes, basis_checks_instance_params, basis_checks_rz10_profiles, basis_checks_result, basis_checks_file, basis_checks_open, basis_checks_close; it cannot change anything in this folder.
A session (the confirmed system and, for RFC, the one SAP logon) ends when the AI calls basis_checks_close or after 5 minutes without a call (TOOL.SESSION_MINUTES); then connect and the person's confirmation are needed again.
Nothing is run before the person has confirmed the SAP system: connect reports it, the AI shows it, the person says yes, confirm pins it. Every run is checked against the pinned system and refused if it changed.
A program without an AI does the same with the input lines identify=true (report the system) and confirm=SID/CLIENT/USER (a real run).
While the server runs, an icon in the Windows notification area shows that the tool is running (Windows 11 may keep it under the ^ arrow). Its menu opens the activity log (out\activity.log) in a window on demand and stops the tool: Stop tool ends the server and the MCP connection, and the client must be restarted to get the tools back. There is no console window.
  {
    "mcpServers": {
      "basis_checks": {
        "command": "powershell.exe",
        "args": [
          "-NoProfile",
          "-File",
          "<this folder>\\mcp_server.ps1"
        ]
      }
    }
  }

What happened, without any assistant:
  out\tool_ledger.jsonl   one line per call: time, call id, status, system, the values asked for, the run folder
  out\<run folder>\      result.json, input.txt and the evidence of that call
  out\activity.log       what the server did, with the console lines of every run (out\console_<call id>.txt)
  publish_log.jsonl      one line per publishing

This tool carries no system-specific values: it runs on every system listed in TOOL.SYSTEMS (DEV).
Allowed systems: DEV. There is no wildcard and no way to switch this off; on any other system the tool answers NOT RUN and runs nothing.
To allow another system: add its id ("QAS" = every client, "QAS/100" = that client only) to SYSTEMS in the TOOL block of content\scenario.js in this folder; the next session uses it (after the AI calls close, or the idle time), no restart is needed.
Make the same change in the development project, or the next publishing removes it. verify.ps1 then reports content\scenario.js as changed, and the tool descriptions still name the systems of publishing.

Is this folder unchanged since publishing:  powershell -File verify.ps1
Do not edit engine\, content\ (except SYSTEMS, above), mcp_*.ps1 or system_parameters\ here: change the development project and publish again.

out\ contains SAP system data. Do not share it. Delete old run folders and console files from time to time, but keep out\tool_ledger.jsonl.
