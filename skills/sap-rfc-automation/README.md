# SAP RFC automation

A Claude Code skill (`SKILL.md`) and a small tool for building simple, reusable SAP automations that call function modules over RFC. Everything is plain JScript for the Windows Script Host on top of the SAP GUI COM controls: no Python, no installation, no stored credentials.

Typical uses: read-only checks and extractions (short dumps, system log, qRFC queues, other logs) with a trace of every call, an HTML report and a machine-readable run record for later analysis. A task is built once on a sandbox, parametrized, and then runs unchanged on other systems with only per-system parameters adjusted.

## Requirements

- Windows with SAP GUI installed (the 64-bit COM controls `SAP.LogonControl.1` and `SAP.Functions`) and the 64-bit `cscript`.
- An interactive SAP logon (you type the credentials in the SAP dialog) in English. Other logon languages are not supported.
- Authorization to call the function modules a task uses (`S_RFC` and the data authorizations).

## What is in it

| Folder | Content |
|---|---|
| `SKILL.md` | the skill: purpose and limits, rules, contracts, the coaching flow for building tasks |
| `engine\` | the runner (`runner.js`, `lib\`): logon, parameters, traced calls, verification, run record, and tool mode for an AI caller (`lib\tool.js`). Copied unchanged into a project |
| `design\` | a design-time session for a sandbox: log on once, then search, describe and try function modules |
| `templates\` | task, run, scenario, system parameters, `run.cmd`, `gitignore` |
| `reference\` | task contract, code guidelines, design session, facts about the SAP COM control, tool mode |
| `examples\` | a working scenario, report and four example tasks (short dumps, system log, qRFC queues) |

## Quick start

1. Use it as a skill: copy this folder (`skills\sap-rfc-automation` of the repository) to `.claude\skills\sap-rfc-automation` and ask Claude Code for a task ("check short dumps and the system log on my sandbox"). Claude finds the function modules with the design session, writes the task and runs it with you.
2. Use it as a tool without Claude: create a project folder, copy `engine\` and `templates\run.cmd` into it, put tasks in `content\<task>\` (`task.js` and `run.js`, see `examples\content\`), then
   - `cscript //nologo engine\runner.js /validate` checks content and parameters without touching SAP,
   - `run.cmd` runs everything in a console window with live progress (`/raw` also saves the raw answers of every call).

Results go to `out\run_<time>\`: `report.html`, `run.json`, `trace.log`, `console.log`, `datasets\*.tsv`.

A task may call only the function modules it declares in `FUNCTION_MODULES` with `ACCESS: "read"`; the engine refuses any other call.

**Tool mode** (`runner.js /tool /in:<file>`, engine 0.4) lets an AI assistant or another program run a project as a tool: the values come from an input file and are checked against a `TOOL` block in `scenario.js` before anything is touched, there are no pop-ups, and a short `result.json` and a ledger line are written next to the usual evidence. See `reference\tool-mode.md`. Building a tool from a verified project (the `TOOL` block, publishing it as a folder with its own small local MCP server) is the job of the `sap-tool-builder` skill.

## Limits

Function modules only; read-only (every function module is confirmed as read-only by the user when the task is built; tasks that change data are not supported yet); no orchestration or scheduling; every run works on one system (separate runs can still be compared). The function modules named in the examples are discovery results of one system: describe them again on yours.

## Status

Initial version, under development.
