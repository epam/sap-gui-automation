Tool system_check (gui engine), published 2026-12-09 17:51:25, publish id 20261209-175124

This folder is a published SAP automation tool. It runs without any AI: a program writes an input file into in\ and starts
  cscript //nologo engine\runner.js /tool /in:<input file>
The engine checks the values against the TOOL block in content\scenario.js before anything is touched.

For an AI client (MCP, local, over stdio) the folder contains its own server, mcp_server.ps1 (Windows PowerShell 5.1, 64-bit). Add it to the client's MCP configuration;
the usual form is below, with the path of THIS folder on THIS machine (change the path when the folder is moved). If the policy of the machine blocks local scripts,
add "-ExecutionPolicy", "Bypass" to args. The AI gets these tools: system_check_connect, system_check_confirm, system_check_sysinfo, system_check_sm28, system_check_st22, system_check_sm21, system_check_se80, system_check_dbacockpit, system_check_rz10, system_check_rz10_opmodes, system_check_sm63_modes, system_check_sm13, system_check_sm12, system_check_smq1, system_check_smq2, system_check_sm58, system_check_result, system_check_file, system_check_close; it cannot change anything in this folder.
A session (the confirmed system and, for RFC, the one SAP logon) ends when the AI calls system_check_close or after 5 minutes without a call (TOOL.SESSION_MINUTES); then connect and the person's confirmation are needed again.
Nothing is run before the person has confirmed the SAP system: connect reports it, the AI shows it, the person says yes, confirm pins it. Every run is checked against the pinned system and refused if it changed.
A program without an AI does the same with the input lines identify=true (report the system) and confirm=SID/CLIENT/USER (a real run).
While the server runs, an icon in the Windows notification area shows that the tool is running (Windows 11 may keep it under the ^ arrow). Its menu opens the activity log (out\activity.log) in a window on demand and stops the tool: Stop tool ends the server and the MCP connection, and the client must be restarted to get the tools back. There is no console window.
  {
    "mcpServers": {
      "system_check": {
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

Is this folder unchanged since publishing:  powershell -File verify.ps1
Do not edit engine\, content\, mcp_*.ps1 or system_parameters\ here: change the development project and publish again.

out\ contains SAP system data. Do not share it. Delete old run folders and console files from time to time, but keep out\tool_ledger.jsonl.
