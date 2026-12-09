# SAP tool builder

A Claude Code skill (`SKILL.md`) that turns a **verified SAP automation project** into a **tool** that an AI can call over MCP. The project is one built with the `sap-gui-automation` or the `sap-rfc-automation` skill; the engines of both have a tool mode (`/tool`, see `reference\tool-mode.md` in each skill).

Script first, tool after: the skill does not build scripts. Scripts are built and verified where a shell exists (the sandbox). The skill coaches the decisions (what the AI may set, within which limits, on which systems, and that the tool carries no system-specific values unless really needed), writes the `TOOL` block into the scenario, and publishes a self-contained, movable tool folder with its own small local MCP server.

## What a tool gives you

- an AI client (any MCP client, local, stdio) gets **run tools and two more** and nothing else: the run tool (one, or one per check when the tool is built with `AS_TOOLS "per_item"`), one to wait for or fetch a result, one to read an evidence file. It has no shell and cannot change the folder;
- the engine checks every value against the `TOOL` block **before SAP is touched**; the run happens on a system from a fixed list, with no pop-ups;
- a short `result.json` (a status and a sentence per step or task, the evidence as files), a ledger line per call, an activity log, a manifest of the published files;
- a window that shows what the tool does while it runs;
- the folder also runs without any AI, started by a person, and can be moved to another machine.

The tool is a real boundary only as far as the AI's reach: a client that also gives the AI a shell on the same machine lets it bypass any local tool. The real protection is the SAP authorization of the logon user and the person at the machine.

## What is in it

| Path | Content |
|---|---|
| `SKILL.md` | the skill: limits, rules, the coaching flow in six stages |
| `adapter\` | `mcp_server.ps1` (the MCP server, copied into every tool folder) and `monitor.ps1` (the activity log window, opened from the tray icon menu) |
| `scripts\` | `publish_tool.ps1` (validate, copy, write the tool definitions, manifest, log, readme), `export_tool_block.js` (a helper of it), `verify_tool.ps1` (is a tool folder unchanged) |
| `reference\` | what a tool folder contains, what the server does and what publishing does |

## Requirements

Windows, 64-bit, Windows PowerShell 5.1, a project with the engine of the current automation skill (RFC engine 0.4 or GUI engine 2.13, or newer), an MCP client that can start a local stdio server. Read-only tools only.

## Install

Copy this folder to `.claude\skills\sap-tool-builder\` and start Claude Code. Ask it, for example, to make a tool of an existing health check scenario that an AI client can call.
