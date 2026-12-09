# {{PROJECT}} - SAP GUI automation

{{PURPOSE: one or two sentences, what these scripts do and on which systems}}

Runs with plain Windows Script Host. No other software and no AI is needed to run it. Prerequisite: SAP GUI is open and logged on to the system you want to run against, with scripting enabled.

## Run it

1. Log on to the system in SAP GUI.
2. Double-click `engine\runner.js` (it always works: the project has exactly one scenario, `content\scenario.js`).
3. A window shows which system, client and user it will use{{IF THE PROJECT HAS system_parameters: " and which system parameters"}}; answer Yes.
4. Wait. At the end a window summarizes the result and offers to open the report. {{REPORT_LINE: if the scenario has REPORT: true, add: "The report is out\output\run<time>\report.html, a readable overview of the run."}}

{{CHOOSE ONE and delete the other:
(A) PROJECT WITHOUT system_parameters: "It runs the scenario with the values in each step's `config.js`. Nothing is system-specific, so nothing is adjusted per system and there is no warning; the same project runs on every system."
(B) PROJECT WITH system_parameters: "It runs the scenario with the values in `system_parameters\<SID>\`, where `<SID>` is the system id of the system you are logged on to; every other value has its default in the steps' `config.js`. If there is no folder for your system it shows a warning (also in the pop-up before the run) and goes on with the defaults only: a check whose value is missing will FAIL, and the warning says how to create the folder (copy `system_parameters\TEMPLATE` or another system's folder). It never uses the values of another system."}} Details of every run are in `out\log\run<time>.log`; the screenshots and dumps are under `out\output\run<time>\`.

## Folders

| Folder | What it is | Edit it? |
|---|---|---|
| `engine\` | The runner. Same copy for every system. | No |
| `content\scenario.js` | The one scenario: the steps in the order they run, and what is judged after or before them. {{SCENARIO_SUMMARY}} | Only when the procedure changes |
| `content\<tcode>\` | One folder per step: `run.js` (the recorded actions), `config.js` (the parameters with their dev defaults), optional `check.js` (the assertions of its pre-/post-check). | Only when a step is wrong on every system |
| `content\report.js` | Builds the readable report after a run (optional). | Only to change the report |
| `recordings\` | The files saved by the SAP GUI script recorder, the input the steps were built from. See its `README.md`. | Only to add a new recording |
| `system_parameters\<SID>\` {{ONLY IF THE PROJECT HAS ANY; otherwise delete this row}} | The system-specific values of ONE system, named after its system id: `global.js` (for every step), `scenario.js` and `<step>\config.js` (only where one value differs). `global.js` is the file you edit for another system. | Yes |
| `out\` | Results: `out\log\...` and `out\output\run<time>\...` (screenshots, screen dumps, effective parameters). Contains system data, do not share it. | No |

## Use it for another system

{{CHOOSE ONE and delete the other:
(A) PROJECT WITHOUT system_parameters: "Nothing is adjusted per system: log on to the other system and double-click `engine\runner.js`. Decisions that are not SAP values (a look-back window, per-user prerequisites, items that stay manual): {{DECISIONS, one line each}}. A different value for one run is passed with `KEY=VALUE` on the command line."
(B) PROJECT WITH system_parameters: the numbered steps below.}}

1. Copy `system_parameters\{{DEV_SID}}` to `system_parameters\<SID of the new system>`.
2. Edit `system_parameters\<SID>\global.js`: every value is documented there (what it is, how to find it on the new system, which checks use it, whether it differs per system). Change nothing else in `content\` or `engine\`.
3. Decide what is not a SAP value and not in `global.js`: {{DECISIONS: look-back windows and where to override them, per-user prerequisites, items that stay manual; one line each}}.
4. Run `/validate /strict` (below): every `CHANGE_ME`, placeholder or default still present is reported.
5. Log on to the new system and double-click `engine\runner.js`.

In `content\<step>\config.js` a comment `default in this config.js, same on every system` (ending in `@fixed`) or `language default: ...` means the value needs nothing on another system (a language default is an English text; the skill assumes an English logon, so log on to SAP GUI in English); a comment saying "scenario.js overrides it" means the value there is only the recording. Only `system-specific` values are adjusted.

To check the values first without touching SAP, run `cscript //nologo engine\runner.js /validate /strict` in a command window: exit code 0 = every value of the system is set, otherwise the log says which one is missing.
## Command line (optional)

`cscript //nologo engine\runner.js [/system:<dir>] [<step> ...] [KEY=VALUE ...] [/validate] [/strict]` — the same run without questions and with a console log. Without a step name it runs the scenario. Exit code 0 = everything passed, 1 = a step or check failed, 2 = could not start. To run one step alone (without its checks) give its name, for example `sm12`. `KEY=VALUE` replaces one parameter for one run.

## Parameters

- A parameter in a step's `config.js` is the default from the dev system. {{ONLY IF THE PROJECT HAS system_parameters: "A value in `system_parameters\<SID>\...` replaces it for that system."}}
- {{ONLY IF THE PROJECT HAS system_parameters: "`/strict` reports every system-specific parameter that still has its dev default."}} A parameter whose comment ends with `@fixed` is the same on every system (for example `*` = all users) and is never reported.
- Dates: `@today`, `@yesterday`, `@today-7` (seven days ago) are resolved with `DATE_FORMAT` and `UTC_OFFSET` (default `dd.mm.yyyy` and the clock of the PC; {{ONLY IF THE PROJECT HAS system_parameters: "set per system in `global.js` when they differ"}}).
- Never put passwords into any file.

## Prerequisites per user

{{PREREQUISITES: settings that belong to the user who runs the scripts and that the scripts do not change (a transaction option, a GUI setting), one line each: what to switch on, where, and what happens without it. Remove this section if there are none.}}

## What it does not do

{{LIMITS: copy the relevant lines from "Purpose and limits" of the skill, for example: SAP GUI in English only, no comparison with other systems, no scheduling, no web screens}}
