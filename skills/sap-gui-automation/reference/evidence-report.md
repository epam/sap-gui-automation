# Optional: a human-friendly evidence report for the scenario (reference)

Not part of the engine's evidence and never a default. Ask the user while the steps are built whether they want an overview that a person can read or hand over (results of a checklist, the parameters a run used, before and after values of a change). The engine's own evidence (log, screenshots, dumps, `effective_config.js`) stays exactly as it is; the report is built **from** it and replaces nothing.

**One command for the end user.** You generate one small builder script into the content folder, `report.js` (it contains no system-specific values, so it is identical on every system), and switch it on in the scenario: `REPORT: true`. After the run the runner starts it by itself with `/out` and `/run`, so a double-click on `runner.js` does the job, saves the evidence and writes the report. A failing builder only adds a warning to the log (`[report report] WARN ...`); it never changes the result or the exit code of the run. The builder's console output goes to `report_output.txt` in the run folder. A scenario without `REPORT: true` builds nothing. The builder is not part of the engine. Start from `examples\content\report.js` (generic: one list with one card per step of the log - result chip, what was checked and found, the final screenshot visible, links to the dump and the parameters used; copy it to `content\report.js`; an optional `MANUAL` list adds checklist lines no step covers) instead of writing one from zero, and adapt only what the user wants. **Tell the user it is only one format** and that it can be rewritten for what they need (Word, Excel/CSV, a mail text ...): keep the log/dump parsing, replace the output part at the end. Do not spend tokens polishing the HTML unless asked.

## Ask the user first - do not guess the format

The example builders are two possible layouts, not the answer. Before generating or adapting `content\report.js`, ask **once, in one message** (and recommend an option, the user decides):

1. **Who reads it and for what**: the team itself, a hand-over to a customer, an audit trail.
2. **What the reader needs first**: the result of each check (one list, a card per step: `examples\content\report.js`), or the result per object when a step changes or lists several objects (one table row per object: `examples\content\report_exports.js`).
3. **The screens**: visible in the report, collapsed, or only as links.
4. **The format**: HTML (what the examples write) or another one (Word, Excel/CSV, a mail text).
5. **Extras**: parameters used (a link or a table), lines no step covers (the `MANUAL` list), title and wording.

If the user does not know, offer to generate the example layout from an existing log and look at it together; never silently pick one. After the first report, change only what the user says.

## Rules for the builder

- Plain JScript for `cscript` like everything else (ASCII, ES3, see `SKILL.md`), no AI and no other software. It is started by the runner; for an older run the user can start it by hand: `cscript //nologo content\report.js /out:<out folder> [/run:<run id>]`. `/out` is required (the folder given to `runner.js`); `/run` defaults to the newest log of a scenario run.
- Reads only `<out>\log\<run id>.log` and the files that log names. Writes only `<out>\output\<run id>\report.html`. No environment variables, no temp files, no network, no external fonts or scripts: one self-contained page (inline CSS) that also opens offline.
- Link the evidence with **relative** paths (screenshots, dumps, `effective_config.js`) and keep `report.html` in the run folder so the links work. Do not embed screenshots (a screenshot can be large); use links and `loading="lazy"` images inside collapsed `<details>`.
- Escape everything that comes from the log or a dump (`&`, `<`, `>`, `"`). Write the file as UTF-8 and put `<meta charset="UTF-8">` in it.
- Content is system-independent: system, client, user, server come from the `SESSION INFO` section of a dump; nothing is typed into the builder. Then the same builder serves every system.

## What the log offers (engine 2.6; verify against a real log before relying on it)

Every line starts with `yyyy-mm-dd hh:mm:ss  ` (two spaces). Scenario runs contain (`<scn>` = `SCENARIO.NAME`, default `scenario`):

| Line (after the time stamp) | Meaning |
|---|---|
| `Run <id> started; engine <v>; scenario: <name>` | run id, engine version, scenario |
| `System parameters: <path>` | system parameters folder |
| `[<scn>] scenario started: <description> (<n> steps)` | scenario description |
| `[<scn> #<n> <step>] run.js finished in <s>s, exit code <c>` | step result |
| `[<scn> #<n> <step>] final screenshot saved: <path>` / `final screen dump saved: <path> (<n> lines)` | the final evidence of the step |
| `[<scn> #<n> <step>] step captures saved in <dir> (<n>)` | the step folder (also holds `effective_config.js`, `screens\`, `screen_dumps\`) |
| `[<scn> #<n> <step>] PRE\|POST "<label>"` + 7 spaces + `PASS\|FAIL  <assertion>: <detail>` | one assertion |
| the same prefix + 7 spaces + `evidence: <path>` | dump the check judged |
| `[<scn> #<n> <step>] PRE\|POST "<label>" PASS\|FAIL (<values>)` | result of the check (one space, optional values such as the row count) |
| `[<scn>]   step <n> <step> \| pre: .. \| run: OK\|FAILED\|SKIPPED \| post: ..` | summary line of the step |
| `[<scn>] scenario OK\|FAILED`, `Run <id> finished, exit code <c>` | overall result; the runner writes this last line **before** it starts the report builder, so the builder sees the final exit code |

`effective_config.js` lists `NAME: value,   // source` per parameter (`config.js`, `scenario PARAMS`, `system global.js`, `command line` ...). A screen dump is a text file with sections (`SESSION INFO`, `SCREEN CONTEXT`, `CONTENT`, `SHELLS`, ... see `reference/recording-to-scripts.md`).

**A report per value of a loop.** When a step processes a list and exports its results (`reference/scenarios-and-checks.md`, "Values between steps"), the builder also reads the `export_<NAME>.txt` files of that step (folder = the log line `step captures saved in <dir>`) and shows one row per value: what happened, the value read back, SAP's confirmation text, the version, and the screen (a `captureScreen("final state <value>")` per value gives the screenshot and dump to link). Example: `examples\content\report_exports.js` (RZ10 profiles). A run in which nothing was changed must say so in the report, not show an empty confirmation.

## What to show (pick what the user needs)

- **One list, nothing twice.** A reader wants each item once: its result, the value found and the evidence screen together. Do not build an overview table and then repeat every item in a collapsed "details" section; the answer and the screenshot of an item belong in the same place, and the screenshot is visible, not behind a click. The example builder does this: counts and the scenario result at the top, then one card per step (result chip, what was checked, value found, the assertions in small type, the final screenshot, links to the dump and the parameters). Parameters are a link, not a table. Sections that would be empty (manual lines) are not printed.
- **Shape the report around what the reader decides.** When the subject is a result per object (profiles changed, queues cleaned), a table with one row per object (object, what happened, value read back, SAP's confirmation) answers more than a list of steps, and the screenshots can then be collapsed because the table already holds the answer. `examples\content\report_exports.js` is that shape. Which of the two shapes (or another) fits is the user's decision: see "Ask the user first".
- **Counts and wording**: counts (passed, failed, evidence only, script errors) and the scenario result in one line each. Say that a FAIL is a finding, not a defect.
- **A note when the run had no system parameters**: when the runner could not find `system_parameters\<SID>` for the logged-on system it logs a line starting `WARN: there is no folder system_parameters` (or `several system_parameters folders`) and goes on with the `config.js` defaults. The report must say so at the top, in the words of that line, and add that the results used only recorded defaults and that checks needing a system value fail for that reason (not findings). The example builder does this; keep it when you adapt or rewrite the builder.
- **Parameters**: a link per step to its `effective_config.js` (every parameter with its source: `config.js`, scenario, system parameters, command line). Show a parameter table in the report only when the user asks for it or the report is about the values a run used.
- **Before and after** (scenarios that change something): the step needs a pre-check and a post-check on screens that show the value; the builder opens the two dumps named in the `evidence:` lines and shows the field values side by side (the `CONTENT` section lists input fields by Name and Text).
- A step without a check is evidence only: show it as such and link the final screen.
- **A summary table at the top.** One line per step (number, step, what is checked, result chip, what was found in plain words), each linked to its card below. A reader who only wants the verdict of 15 checks should not scroll through 15 screenshots. The example builder writes it; `FAIL_TEXT` and `EVIDENCE_LABEL` hold the plain wording per step (without them it falls back to the assertion text).
- **A warning that is not a failure.** The engine knows only PASS and FAIL, and a failed check makes the run FAILED (exit code 1). For a list that is "just look at it" (locks on a system in use, a queue that is rarely empty) leave the step without a check and add a `WARN_RULES` entry in the builder: it counts the rows of the grid whose column title is given in the step's final dump and shows PASS when there are none and an amber **Warning** with the count when there are. The run result and the exit code are not affected. A real engine-side warning status would be an engine feature: say so to the user instead of faking it in the log.
- **A step that judges the screen itself** (`RUN_JUDGED`). When a check needs a value read on the same screen (see the "compare rows with the first row" pattern in `scenarios-and-checks.md`), `run.js` can do the comparison, print `FINDING: <message>` and exit with 1 on a bad result; with `onError: "continue"` the scenario goes on. The builder shows that step as FAIL with the message (not as "Script error") and a normal exit as PASS. Any other non-zero exit code is a script error.
- **Long evidence in collapsed blocks.** `STEP_DETAILS` per step: a small table of input-field values from a capture, tables from a grid of a capture (a long list can be collapsed, "click to show"), and all screens the step captured in one collapsed block (a long list captured page by page, see `recording-to-scripts.md`, "Controls that need special handling"). The table is read from the dump (it has every row); do not repeat it for every page screenshot.
- **Manual items**: the builder's `MANUAL` list holds the checklist lines no step covers (item, expected result, reason); they are printed at the end.

## How to generate it for a new scenario

1. Read `scenario.js` (step order, labels) and a real log of a run of it.
2. Start from a builder you already wrote for another project if the user has one; otherwise write one with the rules above.
3. Run it on that log and open the result in a browser; confirm every link resolves to a file. A headless browser screenshot is enough to look at the layout.
4. The builder depends on the log format. After an engine update, run it again on a fresh log and compare the counts with the summary lines of the log.
