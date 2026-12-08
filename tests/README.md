# Tests

**For maintainers of the engines; not needed to use the skills.** These are offline tests of three things only: the engines' **tool mode** (contract 1, see `reference\tool-mode.md` in each skill), the part that decides whether a call from an AI assistant or another program is accepted, the **publish and verify scripts** of the `sap-tool-builder` skill, and its **MCP server** (`adapter\mcp_server.ps1`). They need no SAP system and no logon: they check what the engines and the server do with a call before anything is run in SAP.

They do not test the steps or tasks that the skills help to build. Those depend on a real SAP system and are verified by their authors on a sandbox, as the skills describe.

Run them after any change to an engine (`skills\*\engine\`):

```
powershell -File tests\run_tests.ps1                 both engines, the lock, static checks
powershell -File tests\run_tests.ps1 -Engine gui     one engine
powershell -File tests\run_adapter_tests.ps1         the MCP server of a published tool (about 3 minutes)
```

Windows PowerShell 5.1 and `cscript` are enough. The runner copies each engine from `skills\` into a temporary folder together with a tiny fixture project, runs the cases, prints `PASS` or `FAIL` per case and exits with 1 if any case failed. Nothing is written outside the temporary folder (`-KeepScratch` keeps it for a look).

## What is where

| File | Content |
|---|---|
| `cases.json` | the cases as data: input files, bad options, bad `TOOL` blocks, real runs that must be rejected; with the expected exit code and message |
| `fixtures\rfc\`, `fixtures\gui\` | one tiny project per engine (a scenario with a `TOOL` block and one task or step); no real system, user or host appears in them |
| `lock_probe.js` | helper for the lock test |
| `run_tests.ps1` | the runner |
| `run_adapter_tests.ps1`, `fake_engine_runner.js` | the MCP server test: publishes the RFC fixture as a tool and talks to its server like an MCP client; a stand-in engine (no SAP) makes long runs, run folders and evidence files |

## What is covered

- the input file: valid, defaults only, comments, unknown or locked keys, ranges, patterns, a missing or bad `callId`, repeated keys, bad lines, long values;
- the command line in tool mode: no `KEY=VALUE`, no task or step names, no options that tool mode does not accept, `/in` only with `/tool`;
- choosing single tasks or steps (`only=` and `TOOL.SELECT`): one or several, the scenario order is kept, names that are not allowed, a continuation step or a step with `input` in `SELECT`, `only` without `SELECT`, repeated or malformed `only` lines;
- the `TOOL` block: reserved or wrong `LOGON`, `MODE`, `SYSTEMS`, `CONTRACT`, exposing a locked, system-specific, list or unknown parameter, a text parameter without `PATTERN`, an invalid pattern;
- a real run that is rejected: `result.json`, one ledger line per call, a folder of its own, no lock left behind;
- the lock: refused while a run is alive, taken over when the run was killed;
- the builder scripts, for both engines: publishing a project (folder parts including the server files, `mcp_tools.json` with the three tools, a new publish id in the copy only, a manifest that covers the server files, a log, a README with its lines and the client configuration), no system parameters unless `-IncludeSystemParameters` is given (refused without it for an allowed system, a folder of another system never copied), `verify.ps1` on a fresh, a changed and a republished folder, publishing again keeps `out\`, refusals (the engine rejects the `TOOL` block, a tools root that overlaps the project), no temp file left;
- the MCP server (`run_adapter_tests.ps1`): the three tools listed; values the server refuses before writing an input file (unknown key, `callId`, a line break, non-ASCII, a list for a number); values the engine rejects (above the maximum, pattern) with the reason in the answer; the input file written exactly; a stored result and an evidence file found again after a restart, in a runs folder one level deeper (the GUI layout) and in a moved tool folder; only files listed in `result.json`, no screenshots, no path tricks; with the stand-in engine: a short run, `RUNNING` after the budget, a second run refused while one goes, waiting again, a file read in parts, the console lines in the activity log; nothing on stderr;
- static checks: `lib\tool.js` is the same file in both skills, the engine files and the builder skill are ASCII.

A normal run without `/tool` is checked with `/validate` only.

## What needs SAP and a person (not automated)

Run these by hand on a sandbox after a change that touches them. Use a tool project whose `SYSTEMS` you control.

1. **Tool call, RFC**: a call with values; the values reach the tasks (`requested` in `result.json`, parameters in `run.json`), status and exit code 0 or 1, the ledger line, the lock is gone.
2. **Tool call, GUI**: the same on a scenario with several steps; no screenshot is taken, every step has an item with its dump files.
3. **System check**: a tool whose `SYSTEMS` does not contain the system you log on to ends with `NOT RUN` and runs nothing.
4. **Declared function modules (RFC)**: a task that calls an undeclared function module, one declared `write`, and one that catches the refusal all end with `ERROR`, while a normal task in the same run stays `OK`.
5. **One SAP GUI session (GUI)**: with no SAP GUI, and with two sessions open, a normal run and a tool call both stop before running anything; with one session they run.
6. **Without tool mode**: a normal run of each engine gives the same results as before and writes no `result.json` or ledger line.
7. **Through MCP, RFC**: publish a tool, add it to an MCP client, ask for a call. The SAP logon dialog opens, the person logs on, the answer carries the status and `result.json`, an evidence file can be read through the file tool, `out\activity.log` shows the engine console.
8. **Through MCP, GUI**: the same with exactly one SAP GUI session open: a long run answers `RUNNING` after the budget and the result tool delivers the final answer; with no session open the answer is `NOT RUN`.
