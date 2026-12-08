# SAP tool builder

A Claude Code skill (`SKILL.md`) that turns a **verified SAP automation project** into a **tool** an AI assistant can call. The project is one built with the `sap-gui-automation` or the `sap-rfc-automation` skill; the engines of both have a tool mode (`/tool`, see `reference\tool-mode.md` in each skill).

Script first, tool after: the skill does not build scripts. It coaches the decisions (what the assistant may set, with which limits, on which systems), writes the `TOOL` block into the scenario, publishes the project into a self-contained tool folder, and writes the assistant's instructions.

## What a tool gives you

- the assistant writes an input file; the engine checks every value against the `TOOL` block **before SAP is touched**;
- the run happens on a system from a fixed list, with no pop-ups;
- a short `result.json` (a status and a sentence per step or task, the evidence as files), a ledger line per call, a manifest of the published files;
- the whole tool runs without any AI; the assistant is only the caller.

A tool is a narrow lane, not a wall: an assistant with a general shell on the same machine can bypass any local tool. The real protection is the SAP authorization of the logon user and the permission settings of the assistant's client. The skill says so, and generates a permission snippet as a safety net.

## What is in it

| Path | Content |
|---|---|
| `SKILL.md` | the skill: limits, rules, the coaching flow in six stages |
| `scripts\` | `publish_tool.ps1` (validate, copy, manifest, log, readme), `verify_tool.ps1` (is a tool folder unchanged) |
| `templates\` | `TOOL.template.md` (assistant-neutral instructions), `SKILL.template.md` (a thin Claude Code skill), `permissions.template.md` |
| `reference\` | what a tool folder contains and what publishing does |

## Requirements

Windows, Windows PowerShell 5.1, a project with the engine of the current automation skill (RFC engine 0.4 or GUI engine 2.13, or newer). Read-only tools only.

## Install

Copy this folder to `.claude\skills\sap-tool-builder\` and start Claude Code. Ask it, for example, to make a tool of an existing health check scenario that Claude can call.
