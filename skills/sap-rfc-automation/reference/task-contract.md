# Task contract (reference)

What a task is made of, what the engine gives it and what it records. Engine 0.3. Everything is JScript ES3, ASCII, English.

## Files and what each defines

| File | Defines exactly | Role |
|---|---|---|
| `content\<id>\task.js` | `var TASK = {...};` | descriptor (data). The folder name must equal `TASK.ID`. |
| `content\<id>\run.js` | `function run(engine, params) {...}` plus small helper functions | the code |
| `content\scenario.js` | `var SCENARIO = {...};` | optional: tasks in order, scenario PARAMS, `REPORT: false` |
| `content\report.js` | `function buildReport(RUN) {...}` returning HTML text | optional report builder |
| `system_parameters\<SID>\global.js`, `scenario.js`, `<task>\config.js` | `var PARAMS = {...};` | values that differ per system |

Each file is evaluated inside its own function scope: tasks do not share globals.

## task.js - the descriptor

| Field | Meaning |
|---|---|
| `ID` | folder name of the task |
| `TITLE`, `DESCRIPTION` | shown in the report; the description is one sentence |
| `PARAMS[]` | `{ NAME, TYPE (number or text), DEFAULT, KIND ("tunable default" or "system-specific"), MEANING }`. A `CHANGE_ME` value stops the run before any call. |
| `FUNCTION_MODULES[]` | `{ NAME, ACCESS (read or write), PURPOSE }`: the function modules the code may call. The report states "all declared function modules are marked read" or that write access is declared. |
| `DATASETS[]` | `{ ID, TITLE, PRIMARY, COLUMNS[] }`; `COLUMNS` are `{ NAME, TITLE, TYPE (text, number, date, time, timestamp), MEANING }`. A PRIMARY dataset is listed in the report, all datasets go to `datasets\<task>_<id>.tsv` and, with their columns, to `run.json`. |
| `ASSUMPTIONS[]` | text lines shown in every report |
| `VERDICT` | the rule that turns data into a status, in words |

## run.js - what the code receives

`params`: an object `{ NAME: value }` of the task's effective parameters (numbers are numbers).

`engine`:

| Member | Meaning |
|---|---|
| `engine.call(label, fm, inputs, opts)` | Calls a function module. `inputs` = `{ NAME: value }` of scalar importing parameters (dates as `YYYYMMDD` text). `opts` (optional) = `{ structures: { STRUCT: { FIELD: value } }, tables: { TABLE: [ { FIELD: value } ] } }`. Every input is read back; a difference is recorded as a warning. Returns the answer object. **Only a function module declared in `FUNCTION_MODULES` with `ACCESS: "read"` may be called**: any other call (undeclared, or declared `write`) is refused before it reaches SAP and the task ends with `ERROR`, also when the task catches the exception. |
| `engine.emit(dataset, rows, meta)` | Hands a dataset (declared in `task.js`) to the engine. `rows` = array of objects `{ COLUMN: text }`. `meta`: `{ source: answer, table: "T" }` to verify rows equal the rows SAP returned in table T; or `{ expected: n, examined: m }` when the rows are derived (grouped, filtered) and the task counted what it examined; `{ titles: { COLUMN: title } }` overrides column titles. |
| `engine.result(status, text)` | `OK`, `FINDINGS`, `NOT CHECKED` or `ERROR`, and one sentence with the numbers. The last call wins. |
| `engine.note(text)` | a note shown in the report and the console (the window used, where titles came from) |
| `engine.say(text)` | a console line (progress of a long read) |
| `engine.session` | `{ sid, host, client, user, release }` of the system logged on to |

The **answer object** returned by `engine.call`:

| Member | Meaning |
|---|---|
| `ok` | true when the call returned normally |
| `result` | `OK`, `EXCEPTION` (a named exception of the function module, in `exception`) or `ERROR` (a COM or RFC error, in `error`) |
| `exception`, `error`, `ms`, `warns` | as named; `warns` are input read-back differences |
| `problem()` | text of the exception or error, for `engine.result("ERROR", r.problem())` |
| `count(table)` | number of rows of a table parameter |
| `names(table)` | column names |
| `rows(table)` | all rows as objects (read on the first request and kept) |
| `cell(table, i, column)` | one value, `i` is 1-based; use it for large tables instead of `rows` |
| `value(name)` | a scalar returned parameter |
| `field(structure, name)` | one field of a returned structure parameter (the field name must be known) |

Values are text: COM dates become `YYYY-MM-DD`, times `HH:MM:SS`, trailing blanks are removed.

**An answer can be read only until the same function module is called again.** The engine gives every call a fresh call object (SAP.Functions would otherwise hand back the old one with the tables of the previous call, and the tables would accumulate). Once a later call of the same function module has replaced it, `cell`, `value`, `field` and an unread `rows` of the earlier answer fail with "the answer of call N can no longer be read" and the task ends with `ERROR`: read what you need (rows, cells, fields) before the next call of that function module, as the SM21 task does for each server in turn. `count`, `ok`, `result`, `exception` and rows already read stay available. The raw data log (`/raw`) is written right after each call for the same reason.

## What the engine does

- **Per call:** records it in the trace (task, label, function module, inputs, result, duration, row counts per table, warnings) and prints it.
- **Per task:** a task that stops with an exception is `ERROR` with the message; a call that failed with an `ERROR` while the task says `OK` or `FINDINGS` makes the task `ERROR`; a dataset whose `expected` differs from `examined` makes the task `ERROR`; a task that sets no result is `ERROR`. A named SAP exception (`EXCEPTION`) is a legitimate answer the code decides about (`NO_DATA_FOUND`).
- **Per run:** loads content and parameters (`/validate` stops here), opens the logon dialog with language EN, checks the language, asks for confirmation (unless `/yes`), runs the tasks in order, writes the datasets, `trace.log`, `console.log`, optional `raw\`, builds the report (a failing report is only a warning), writes `run.json`, offers to open the report (unless `/noopen`), exits with 0, 1 or 2.

Parameters, later wins: default in `task.js`, scenario `PARAMS`, system `global.js`, system `<task>\config.js`, system `scenario.js`, command line. A key is `NAME` (every task that has it) or `task.NAME` (one task); a key matching no declared parameter is a warning.

## The run record (`run.json` and the `RUN` object the report builder receives)

`run.json` (plain JSON, UTF-8): `engine`, `run`, `started`, `finished`, `system` {`sid`, `host`, `release`, `db`, `os`, `client`, `user`, `language`}, `scenario`, `systemParameters`, `report`, `counts` {`OK`, `FINDINGS`, `NOT CHECKED`, `ERROR`}, `warnings[]`, `tasks[]` {`id`, `title`, `status`, `found`, `description`, `resultRule`, `functionModules[]`, `assumptions[]`, `notes[]`, `verification[]`, `parameters[]` {`name`, `value`, `origin`}, `datasets[]` {`id`, `title`, `rows`, `file`, `fileNote`, `expectedRows`, `examinedRows`, `columns[]` {`name`, `title`, `type`, `meaning`}}, `calls` {`from`, `to`}, `ms`}, `calls[]` {`no`, `task`, `label`, `functionModule`, `inputs`, `result`, `exception`, `error`, `ms`, `tableRows`, `warnings`}. The data rows are in the TSV files, not in `run.json`.

The `RUN` object of `report.js` has the same content in report-friendly form (the rows of the datasets are included, `calls[].fm` and `calls[].tables`); its field list is the header comment of `examples\content\report.js`. It is plain data: the builder does not touch SAP.

## Output folder `out\run_<time>\`

`report.html` (when `content\report.js` exists and `REPORT` is not false), `run.json`, `trace.log`, `console.log` (every console line), `dev_rfc.log` (written by SAP's RFC library; the engine sets the current folder here), `datasets\<task>_<dataset>.tsv` (UTF-8; at most 50000 rows each), and with `/raw` `raw\<nn>_<function module>.txt` (inputs, scalar results, the first 1000 rows of every table).
