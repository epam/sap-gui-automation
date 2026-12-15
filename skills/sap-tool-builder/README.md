# SAP tool builder

A Claude Code skill (`SKILL.md`) that turns a **verified SAP automation project** into a **tool** that an AI can call over MCP. The project is one built with the `sap-gui-automation` or the `sap-rfc-automation` skill; the engines of both have a tool mode (`/tool`, see `reference\tool-mode.md` in each skill).

Script first, tool after: the skill does not build scripts. Scripts are built and verified where a shell exists (the sandbox). The skill coaches the decisions (what the AI may set, within which limits, on which systems, and that the tool carries no system-specific values unless really needed), writes the `TOOL` block into the scenario, and publishes a self-contained, movable tool folder with its own small local MCP server.

Everything stays local and needs nothing installed: the AI client starts `mcp_server.ps1` from the folder over stdio (Windows PowerShell 5.1), and the client configuration gets a few lines that point to it.

## What a tool gives you

- an AI client (any MCP client that starts a local stdio server) gets a short list of tools and nothing else:
  - `<name>_connect` reports the SAP system the tool would use (for RFC a SAP logon window opens once, for GUI it reads the one open session) and runs nothing;
  - `<name>_confirm` is called after the person said yes to that system; every later run is checked against it. The same question also settles whether the person wants screenshots (GUI tools that take them: off by default, switched on only by the person's answer);
  - when the project builds an HTML report, the engine writes it into the run folder as usual; the AI only reminds the person once and offers it at the end, and `<name>_open` shows the person the run folder with the report selected in Windows Explorer (the report is not passed through the AI);
  - the run tool: one for the whole scenario, or one per check when the tool is built with `AS_TOOLS "per_item"`;
  - `<name>_result` waits for a run that is still going or fetches an earlier result, `<name>_file` reads an evidence file;
  - `<name>_close` ends the session; a session nobody uses for 5 minutes is closed by the tool itself.
  The tool itself gives the AI no shell and no way to change the folder;
- the engine checks every value against the `TOOL` block **before SAP is touched**; the run happens on a system from a fixed list, with no pop-ups, and the system must be confirmed by the person first;
- a short `result.json` (a status and a sentence per step or task, the evidence as files), a ledger line per call, an activity log, a manifest of the published files;
- a tray icon in the Windows notification area shows that the tool is running; its menu opens the activity log and stops the tool;
- every tool carries MCP read-only hints (the checks are declared read-only), so a client can offer "always allow" for them while `confirm` stays a decision of the person;
- the folder also runs without any AI, started by a person, and can be moved to another machine.

The tool is a real boundary only as far as the AI's reach: a client that also gives the AI a shell on the same machine lets it bypass any local tool. The real protection is the SAP authorization of the logon user and the person at the machine.

Finished tools to read and to copy the pattern from are in [`example-projects`](../../example-projects) of the repository (`system_check_rfc_mcp` and `system_health_check_mcp`), with the client configuration and screenshots of a session.

## What is in it

| Path | Content |
|---|---|
| `SKILL.md` | the skill: limits, rules, the coaching flow in six stages |
| `adapter\` | `mcp_server.ps1` (the MCP server, copied into every tool folder) and `monitor.ps1` (the activity log window, opened from the tray icon menu) |
| `scripts\` | `publish_tool.ps1` (validate, copy, write the tool definitions, manifest, log, readme), `export_tool_block.js` (a helper of it), `verify_tool.ps1` (is a tool folder unchanged) |
| `reference\` | what a tool folder contains, what the server does and what publishing does |

## Requirements

Windows, 64-bit, Windows PowerShell 5.1, a project with the engine of the current automation skill (RFC engine 0.4 or GUI engine 2.13, or newer), an MCP client that can start a local stdio server. Read-only tools only: both engines refuse a tool whose `TOOL` block is not declared `MODE: "read"`; the RFC engine also refuses function modules declared `"write"`. These checks cover the declaration, not what a step or function module really does on SAP.

## Install

Copy this folder to `.claude\skills\sap-tool-builder\` and start Claude Code. Ask it, for example, to make a tool of an existing health check scenario that an AI client can call.
