# Scenarios and checks (reference)

Used in stage 4 of the coaching flow (see `SKILL.md`). The **scenario** (`content\scenario.js`) lists the steps in the order they run; each step can have a **pre-check** and a **post-check**. A **check** looks at the screen dump of a screen and writes PASS/FAIL (with the numbers it found) to the log. The assertions of a check are in `content\<step>\check.js`; what happens on pass or fail is set per step in `scenario.js`. Both are content: identical on every system, no system-specific values (see "Rules" in `SKILL.md`).

## Parameters

Priority, lowest first (the engine builds this; `lib\checks.js`):

1. `config.js` of the step - declaration and dev default
2. scenario `PARAMS`, then the step's `params` in `scenario.js` - **content**, scenario logic only (relative dates, constants of the procedure)
3. `system_parameters\<SID>\global.js`
4. `system_parameters\<SID>\<step>\config.js`
5. `system_parameters\<SID>\scenario.js`
6. command line `KEY=VALUE`

- **System parameters are optional.** A project with no value of kind `system-specific` has no `system_parameters\` folder, and the three system layers below are simply skipped; the step's `config.js`, the scenario `PARAMS` and `KEY=VALUE` are then all there is. The folder mirrors `content\`: same relative path, same file name; every file there defines `var PARAMS = {...};` and holds only the values that differ. A layer replaces only a parameter the step's `config.js` already has, same name; the value keeps the type of the `config.js` value (so `CONNECTION_INDEX=1` stays a number). The per-step files (4) should contain only declared parameters; the engine warns about others.
- Names that no `config.js` has stay available as `{PLACEHOLDER}` in check expectations (typical: a value in `global.js` or the scenario that only a check uses). A check has no parameters of its own: it uses the parameters of its step. The engine verifies before executing anything that every placeholder used in an expectation has a value: **built-in placeholders** (`{SYSTEM_ID}`, `{CLIENT}`, `{USER}`, `{LANGUAGE}`, `{SERVER}`) are filled from the `SESSION INFO` section (`SystemName`, `Client`, `User`, `Language`, `ApplicationServer`) of the dump being judged and need no parameter and no declaration (a value of the same name in `config.js`, scenario `PARAMS` or the system parameters overrides them); any other placeholder without a value anywhere is an **error before the run** in a project that has no `system_parameters` folders, and only a **warning** ("this check will FAIL") in a project that has system parameters but none for the logged-on system. There is no "not evaluated" result: a check passes or fails.
- The engine writes the merged result with the origin of every value (`// config.js`, `// scenario PARAMS`, `// system global.js`, `// command line` ...) to `effective_config.js` next to the evidence, and hands it to `run.js` as `/config:<file>` on its command line (no environment variables).
- **Dynamic dates**: a value may be `@today`, `@yesterday` or `@today-N` (N whole days back, 1-3 digits, e.g. `@today-7`; `@yesterday` takes no number). A look-back window for a date-range step is `DATE_FROM: "@today-N"`, `DATE_TO: "@today"` in the scenario `PARAMS`: ask the user for N, and let a system with another window override `DATE_FROM` in `system_parameters\<SID>\scenario.js`. Format and time zone come from `DATE_FORMAT` (tokens `dd` `mm` `yyyy`, default `dd.mm.yyyy`) and `UTC_OFFSET` (hours, e.g. `+3`; without it the clock of the PC is used). Ask the user whether the date format of the SAP users and the time zone of the SAP system differ between the systems the project runs on: if not, the defaults are enough and nothing is configured; if they do, define both as `system-specific` values in `global.js`. Explicit forms (`@today:yyyymmdd`, `@today-7:yyyymmdd`, `@today:dd.mm.yyyy@utc+3`) exist. A **format** is fine in content when a field needs a fixed one regardless of the user's setting (an F4 calendar picker typically takes `yyyymmdd`: `params: { DATE_FROM: "@today-7:yyyymmdd" }` in the step); an **`@utc` offset** hard-codes a system fact - avoid it. **Finding the values for `global.js`:** the date format is the one the SAP screens show (a date in a window title or list); the offset is the difference between the SAP time on a screen (for example in a title with a time stamp) and the `TimeUtc` line of the dump's `CAPTURE` section, rounded to whole hours. Confirm both with the user.
- Do not use passwords or other secrets anywhere.

## Checks (pre and post)

A check judges **a screen**; it never navigates. There are no separate check scripts. The assertions live in `content\<step>\check.js`:

```js
var CHECK = {
    PRE:  { label: "...", expect: [ ... ] },   // optional
    POST: { label: "...", expect: [ ... ] }    // optional
};
```

(template: `templates\check.template.js`). Which screen is judged:

- **POST** - the screen the step itself ended on (its final screen; the trailing Back/Exit of the script is dropped, so the result screen stays open).
- **PRE** - the screen the **previous step** left, dumped just before this step runs. A pre-check therefore depends on the step before it: if it needs a particular screen, put a **read-only open step** (the transaction, nothing else) in front of the step.
- To judge a screen no step ends on, add a read-only step that ends on it. A check needed **in the middle** of a script means: split the script into two steps at that point; the first step's post-check judges the middle screen. If the transaction cannot be reopened without losing its state, the second step is a **continuation step**: its `TRANSACTION` is empty (`""`), so its `run.js` opens nothing and starts on the screen the previous step left.
- A step has at most one pre-check and one post-check, each with as many assertions as needed (all must hold). A check that two steps both need is **copied** into both step folders (it is a few lines); there is no sharing.
- A check without a `PRE`/`POST` part that `scenario.js` names (or the reverse) is reported before the run: an error for a name without a matching part, a warning for a part that nothing refers to.
- Expected values are `{PLACEHOLDERS}` (a parameter of the step's `config.js` or a system parameter), never a literal that belongs to one system.
- Run steps alone (`runner.js <step>`) have no checks: checks run only inside the scenario.

## Scenario file (`content\scenario.js`)

Use `templates\scenario.template.js`. `var SCENARIO = { NAME?, REPORT?, DESCRIPTION, PARAMS, STEPS: [...] };` `NAME` (optional) is used in the log and the output folders (default `scenario`). `REPORT: true` (optional) makes the runner start `content\report.js` after the run to build a readable report (`reference/evidence-report.md`).

Step: `{ step: "<folder>", pre?: "skip|stop|continue", post?: "continue|stop", params?, onError? }`, or just `"<folder>"`. `step` is the folder name under `content\`. `pre` / `post` mean: this step has that check (its assertions are in `<step>\check.js`) and this is what happens:

| | pre-check | post-check |
|---|---|---|
| Runs | before the step | after the step, only if the step's script ran without error |
| Judges | the screen the previous step left (dumped now) | the final screen of the step |
| Values | `skip`: the step (script and post-check) is skipped when the check **passes**; `stop`: the scenario stops when the check **fails**; `continue`: only logged | `continue`: a FAIL is logged and the scenario goes on; `stop`: a FAIL stops the scenario |
| Exit code | a failed pre-check does not make the run fail by itself (unless `stop`) | a failed post-check always makes the run fail (the exit code is 1 at the end even with `continue`) |

- `skip` (pre only): "already in the wanted state". Later steps still run.
- `stop`: the scenario ends after logging; remaining steps are not run.
- Script error: post-check is not run; the scenario stops unless the step has `onError: "continue"`.
- The engine validates the whole scenario (step folders exist, `check.js` parts match, expect lists and actions well-formed, parameters resolvable) **before** executing anything and logs every problem. `scenario:<name>` does not exist: there is one scenario per project.

## How a scenario runs (step order)

- **The order of `STEPS` is the order of execution**, top to bottom, one step after the other in the same SAP session. Steps are named only by their folder; there is no other dependency mechanism. A step that needs the result of an earlier one (for example a step that uses a setting changed before) is simply placed after it.
- **Each step is a cycle:** pre-check -> the script -> post-check. The next step starts only when the cycle has ended.
- **Every script opens its own transaction** (`/n<tcode>` from any screen) and the trailing Back/Exit is dropped, so a step starts from whatever screen the previous step left and needs no "exit" step between them. Typing `/n<tcode>` also **restarts the same transaction**, so a change that takes effect "when the transaction is opened again" is in effect for the next step that opens it. A step whose screen must be closed first (a dialog) closes it itself.
- **What carries over from step to step is only SAP's own state** (a setting that was saved, an object that was changed) and, for a pre-check, the screen the previous step left. The engine passes values between steps only through a declared **export / input** (next section); a value that two steps share but that is known beforehand is a scenario `PARAMS` entry or a system parameter.
- **Control flow is limited to:** `pre: "skip"` (this step's script and post-check are not run; later steps still run), `stop` (the scenario ends, later steps are not run), `onError: "continue"` (a failing script does not stop the scenario). A script error without `onError` stops the scenario; a failed post-check set to `stop` stops it. There is no branching, no looping in the engine and no "run step X only if step Y did Z" beyond these.
- **A checklist of independent read-only steps: put `onError: "continue"` on every step.** Without it a script error (a control that does not exist on that system, a screen that opens differently) stops the scenario and hides every later step and the report. With it the step shows as "Script error" in the report and the rest runs. Leave it off only for a step that later steps depend on.
- **Number the steps with a comment, in tens.** The engine numbers steps by position (`#12` in the log and the report), and that number changes when a step is inserted. To keep the sequence readable and to give people a stable name for a step, write a number comment above each step in `scenario.js`: `// 10 - <what it does>`, `// 20 - ...`. Leave gaps of ten so a new step goes in between without renumbering (`// 25`). The comment is only for people; the position in the file is what runs. When a step is added, put it in the right place in the file and give it a number between its neighbours; renumbering during development is fine.
- **One working folder is one scenario, small and linear.** A project holds exactly one `scenario.js`: one sequence of steps, no includes, no nesting, no branching, and no second scenario next to it (the runner then could not start itself on a double-click, and people would lose track of what a run covers). Logic beyond skip/stop and the export / input of values (decisions, retries, conditions between steps) is outside this skill: do it in a separate tool that starts the runner. Work that must run separately (for example a one-off preparation nobody wants inside the normal run) goes into **another working folder** with its own engine copy, content and system parameters, not into a second scenario.
- **Build the sequence from the dependencies, not from the checklist order:** list what each step needs from SAP (a setting, a created object, a finished job, a screen to judge), put a step after the step that provides it, and write the reason as a comment above the step.

## Values between steps (export / input)

For "find the objects, then change each of them" when the objects are not known beforehand (the profiles of a system, jobs, users matching a rule). The engine only carries the list; finding and filtering it, and repeating the actions, are in the steps' own `run.js`. A worked case is in `examples\content\rz10_list` and `rz10`; the names below are placeholders.

```js
// scenario.js
{ step: "list_objects", post: "stop" },                                   // 10 - read-only: reads the objects, exports the filtered ones
{ step: "change_objects", input: { OBJECTS: "list_objects.OBJECTS" } },   // 20 - changes each object of the list
```
- **Producer** (`list_objects\run.js`): reads the screen (a grid, a list), applies its filters, calls `exportValues("OBJECTS", [..])` (helper block of `run.template.js`). The file `export_OBJECTS.txt` (one value per line, ASCII) lands in the step's output folder and its content is written to the log (`export OBJECTS: 3 value(s): ...`). The filters (include / exclude patterns) are parameters in the producer's `config.js`, marked `@fixed` or `system-specific` like any other; prefer filtering in SAP with the step's own selection fields where possible. A post-check on the producer (for example "at least one row") is the place to stop before anything is changed.
- **Consumer** (`change_objects\config.js` declares `OBJECTS: []`; `change_objects\run.js` loops `for (var i = 0; i < CONFIG.OBJECTS.length; i++)` over it): `input` is `{ KEY: "<earlier step>.<NAME>" }`; if the earlier step appears several times, the nearest one before the consumer counts. The list arrives in `effective_config.js` as an array; in a check, `{OBJECTS}` is the values joined by commas (so in a `contains`, `row` or `field` it is that text); inside a `regex` it is an "any of" group `(?:a|b|c)` with each value escaped, and an empty list matches nothing (engine 2.9 and later).
- **Where the file is, and who reads it.** `exportValues` writes into the `/capture:` folder the runner passes, which is the step's output folder: `out\output\run<id>\<scenario>\s<nn>_script_<step>\export_<NAME>.txt` (verified on a real run). The runner reads it from the **current run** when the consumer starts: an export of an earlier run is never used, and a producer that was skipped (`pre: "skip"`) or failed leaves none, so the consumer stops with an error. Values are trimmed and empty lines dropped.
- **A consumer need not loop.** The list may be used only by the consumer's check: `config.js` declares `KEY: []` and `check.js` uses `{KEY}`, with nothing in `run.js` (example: `examples\content\sm51` exports the instances of the system, `examples\content\rz12` judges its list against them). Use this for knowledge a check lacks and another screen has.
- **Checked before the run (`/validate`):** the referenced step comes earlier, its `run.js` calls `exportValues("<NAME>", ...)`, the consumer declares `KEY: []`. The values are not known without SAP: `/validate` shows `OBJECTS = []  [scenario input ... (filled at run time)]`.
- **Checked at run time:** a missing export (the producer was skipped or failed) or an empty one stops the scenario with an error; nothing is run for an empty list. `KEY=a,b` on the command line replaces the input (to try one value: `runner.js change_objects OBJECTS=a`).
- **The loop is a bounded `for` over a finite list**, never `while`, and never a list that changes inside the loop. What a failing value does to the rest of the list is a decision to take with the user (next bullet); write the recorded change so it can be repeated (for example skip a value that already has the wanted state), because a failed run is started again.
- **Failure policy (ask the user before building the loop; do not choose silently).** With one value a script error can mean: nothing was touched, an unsaved edit was left behind, or the change was committed but not verified. Say that in one message and ask what happens to the rest of the list: (a) *stop at the first error* (simple and safe; the rest is not processed), (b) *record it, return to a known state and go on*, the run is reported failed at the end (recommended when the values are independent, such as profiles, jobs or users), (c) *a known harmless class is ignored* (for example objects left over from a system copy that cannot be opened: exported as an ignored list, not a failure) and everything else follows (a) or (b). Implement (b) as in `examples\content\rz10\run.js`: one function per value that records how far it got (for example `read`, `change`, `saved`); a `try/catch` in the loop that stores value, phase and error text in an export (`FAILED`) and captures the failing screen; a recovery routine (answer popups with No or Cancel so unsaved edits are discarded, reopen the transaction, verify that the start screen is really there); an immediate stop when the start screen cannot be reached again, because going on blindly can press buttons on the wrong screen; at the end the exports are written, the screen is left on a real result, and the step fails if any value failed. A value that failed after its commit step is marked "check manually" in the report. Write the decision and the meaning of each phase in the project `README.md`.
- **A check judges the whole step, not each value of the loop.** Per-value logic (skip when already done, stop when another value is found, read back and require the result) is in the step's `run.js`; the scenario's pre-/post-check guards the start (the right screen, no popup, no error message) and judges the final screen, which the script leaves on a real result (for example the last verified object, shown again if the last one in the list was skipped).
- **Results for the report:** a step may export more than the list it hands on, for example `RESULT` (one line per processed value: name, `CHANGED` or `ALREADY_SET`, value read back, confirmation text; tab separated) and `NOT_OPENED` (what was ignored). The engine logs every export (`export RESULT: ...`) and the report builder reads the files `export_<NAME>.txt` from the step's output folder (named by the log line `step captures saved in <dir>`); see `examples\content\report_exports.js` (a report builder for one such step) and the worked case `examples\content\rz10`, `rz10_list`. The file names and column order are a convention of the step and its builder, not of the engine.
- A change on many objects is a data change on all of them: the producer step is read-only and is run alone first (`runner.js <producer>` prints the list) so the person sees what would be changed, before the scenario runs.

## Assertions (`expect`)

All assertions of a check must hold. They search the text of the screen dump (`lib\screen_capture.js` format). Default search area: sections `CONTENT`, `SHELLS`, `SCREEN CONTEXT` (not the raw object tree, toolbars or menus; set `section: "..."` to search another one).

| Assertion | Meaning |
|---|---|
| `{ field: "NAME", equals: "10" }` / `contains` | The input field / checkbox / combo whose object **Name** or last Id segment equals NAME has this text. Labels are ignored. Best choice for single values on a screen. |
| `{ row: ["<name>", "<value>"] }` | One line (grid row, field row...) has a tab-separated **cell equal** to each listed value. Best choice for ALV rows and lists. Use `partial: true` for substring match. |
| `{ status: "S", text: "saved" }` | Status bar message type (`S` `W` `E` `A` `I`, `"*"` = any) and optional text. |
| `{ gridRows: { COLUMN: "{VALUE}" }, equals: 0, ifNoGrid: "zero", label: "..." }` | Number of ALV grid rows (`{}` = all rows, otherwise only rows whose columns equal the values) compared with `equals` / `min` / `max`. Counts are exact: the dump reader scrolls a large grid completely before reading, and unreadable column titles do not make a grid incomplete (only unreadable rows do). **The count is always written to the log** (also on PASS) and to the end-of-run summary. `ifNoGrid: "zero"` = a screen without a grid counts as 0 (the transaction shows only a status message when the result is empty); without it a missing grid FAILS. Pair it with a sanity assertion on the window title so a wrong screen cannot pass as "0 rows". |
| `{ contains: "text" }` / `{ regex: "...", flags: "i" }` | Some line contains the text / matches. Weakest form - last resort. For a classic list (no grid) that shows only a message when it is empty (SM58: "Nothing was selected."), the text is English (the skill assumes an English logon): use a placeholder, `{ contains: "{EMPTY_LIST_TEXT}", ignoreCase: true }`, and declare it in the step's `config.js` with the text recorded on the sandbox (kind `language default`), so it is visible in one place. |

Options on any assertion: `not: true` (must NOT be found), `ignoreCase: true`, `section`, `label`. Text values may contain `{PARAMETER}` placeholders (replaced from the effective parameters of the step: its `config.js`, the scenario, the system parameters; regex values are escaped; a list value, for example a step's input list, is its values joined by commas, and inside a `regex` an "any of" group `(?:a|b|c)`); an unknown placeholder is reported before the run and makes the assertion FAIL if it still happens.

## Assertion patterns

Proven on real screens. Take the simplest one that fits; test it offline against the saved dump in both directions (a case that must PASS, a case that must FAIL).

| Intent | Pattern |
|---|---|
| "No entries" in an ALV grid | Filter in SAP with the step's parameters, then `{ gridRows: {}, equals: 0, ifNoGrid: "zero" }`. Without `ifNoGrid`, a missing grid fails (good when the grid always exists, e.g. SM13). |
| "No entries" in a classic list | The list shows a text such as "Nothing was selected.": `{ contains: "{EMPTY_LIST_TEXT}", ignoreCase: true }`, the text declared in the step's `config.js` as a language default. |
| "Everything listed belongs to this system" (a list that names instances, hosts or objects of the system; typical after a system copy) | Do not ask the user for the value of the old system: it is not needed and not in SAP of the new one. Read what belongs to this system from the system: an earlier read-only step exports the valid values as a list (the instances of a system are in SM51), the check step takes it as input (`input: { KEY: "<step>.<NAME>" }`, `KEY: []` in its `config.js`) and a negative regex over the column of the list asserts that no entry is outside it: `(?!{KEY})` after the prefix that selects the rows of the column (example 3 below). Inside a regex a list placeholder is an "any of the values" group (engine 2.9 and later). Add one assertion that proves the right screen, or a wrong screen passes. **Limit:** the screen the list comes from may show only part of the valid values (SM51 lists only the active instances), so a valid entry outside it is reported too (restrictive on purpose): say it in the check header and the README and let the user decide. A worked case with the concrete prefix: `examples\content\sm51` and `rz12`. |
| "All rows are in state X" | `{ gridRows: {}, min: 1 }` plus a negative regex on the status column of the grid line (example 1 below). Placeholders inside a regex are escaped. |
| "No error messages" in a log grid | The message type is an icon column; icon codes are language independent: `@5B` information, `@5D` warning, `@5C` error (example 2 below). |
| "Value is X" in a field | `{ field: "NAME", equals: "{PARAM}" }` (see above). |
| A status shown as an icon or colour | Look in the dump for the same fact as text before giving up: the control's **Tooltip** column (only in the raw `OBJECT TREE` section: `{ row: ["<control name>", "{OK_TEXT}"], section: "OBJECT TREE" }`), the **text of a tree node** (`SHELLS`, `[TREE]`; a node whose text carries a marker word) or the **tooltip of a tree node** (last column of the `[TREE]` rows, engine 2.10 and later: the meaning of a status icon). Assert on that text with `row` or `contains` (`not: true` for a bad marker); the wording is English (the skill assumes an English logon), so it is a `{PLACEHOLDER}` declared in the step's `config.js` as a language default. Only the **loaded** nodes are in the dump: a step that must judge the children of folders expands them first (a bounded loop over the node keys). **Restrictive form (allow-list):** list the status texts that are fine and report every other tooltip with a negative regex over the tree rows, so a wording nobody has seen yet is a finding too; choose the pattern of the key so that rows of other controls in the same dump are not taken for tree rows. A worked case with its regex: `examples\content\strust`. Not every icon has a text; then the screenshot is the evidence. |
| "No entries" on a system that is in use | A zero count can be a wrong expectation: a running system always has some locks, queue entries, log lines. Before writing `equals: 0`, look at the first dump with the user and filter in SAP by what really identifies leftovers (user, date, destination) or report the count as evidence and let a person judge. A FAIL with a large number is a question for the user, not a defect. |
| "Every row has the same value as the first row" (for example the same operation mode in all time slots, the same status on every line) | A check line sees one line of the dump and its placeholders come from earlier steps, so a value read on the same screen cannot be compared inside the check. Two ways, the user chooses: **(a) two steps:** step A opens the screen and exports the first row's value (`exportValues("FIRST", [value])`, address the labels directly by id), step B is a continuation step (empty `TRANSACTION`, a `run.js` that only loads its config) with `input: { FIRST: "<A>.FIRST" }` and a negative regex `(?!\s*{FIRST}\s*\tfalse)` over the rows; the report shows two cards for one screen. **(b) one step:** `run.js` reads the rows, compares them and prints `FINDING: <what differs>` with exit code 1 (and exits normally when all are equal); give the step `onError: "continue"`; the report builder maps `FINDING:` to FAIL (`RUN_JUDGED` in `examples\content\report.js`). (b) is simpler to read, (a) keeps the result a real check in the engine log. Add an assertion or a count that proves all rows were read (the last row is on the screen), or a partly read screen passes. A direct engine feature (a check using its own step's export) does not exist: offer it to the user, do not build it. |
| A result that needs judgement but is not a failure (locks on a system in use, a list that is rarely empty) | The engine has only PASS and FAIL. Leave the step without a check (evidence) and let the report builder show a **Warning** with the count (`WARN_RULES` in `examples\content\report.js`, see `evidence-report.md`); the run result and exit code stay as they are. |
| A person must judge | A step with no `post` in `scenario.js`: the final screenshot and dump are the evidence. Do not invent an assertion. |

```js
// 1. No grid row whose 4th column is not the active text (columns: row number, then the grid columns in dump order):
{ regex: "^\\d+\\t[^\\t]*\\t[^\\t]*\\t[^\\t]*\\t(?!{STATE_ACTIVE_TEXT}(\\t|$))", not: true, section: "SHELLS", label: "no instance in another state" }
// 2. No error message (red icon @5C) in a log grid whose first column is the icon:
{ regex: "^\\d+\\t@5C\\\\Q", not: true, section: "SHELLS", label: "no error messages" }
// 3. No list row whose value in one column is outside a list that another step exported (KEY, declared KEY: [] in the step's config.js).
//    In a regex the list is an "any of its values" group, (?:a|b|c), each value escaped; an empty list matches nothing. The prefix selects the rows of
//    the column on the screen at hand; a concrete one is in examples\content\rz12\check.js:
{ regex: "<prefix of the rows of the column>(?!{KEY})", flags: "i", not: true, section: "CONTENT", label: "no entry outside the exported list" }
```

A word such as "Active" is also inside "Not active": use `row` (cell-exact), not `contains`, when one value contains the other.

## Restrictive checks and their assumptions

A check can only judge what its screen and the session tell it. Before writing one, list what it takes for granted, show that list to the user **once, in one message with the other open questions**, and let the user decide. Typical assumptions:

| The check assumes | Where it stops being true | What a restrictive check does then |
|---|---|---|
| the session is "this system" (`{SERVER}`, `{SYSTEM_ID}`, `{CLIENT}`, `{USER}`) | several instances, clients or users belong to the system; the session knows only the one it is logged on to | reports the others as findings (a FAIL a person looks at) |
| the list is complete | long list, paging (`complete=` in the `SHELLS` header), a filter that hides rows | the check fails or is evidence only; never "no rows found" from an incomplete read |
| "no entries" is the right result | a system in use always has some | filter in SAP by what identifies leftovers, or evidence only (see the pattern above) |
| texts are English (the skill assumes an English logon) | the system is logged on in another language | the text is not found and the check FAILS: log on in English; no per-language overrides are built |
| "right screen" | a wrong or empty screen passes a "not found" check | always add one assertion that proves the right screen (a technical column or field name) |
| an allow-list of known log lines is complete | long values wrap onto a line of their own on another platform (a profile path on a Windows share wraps under "Physical profile name :"), or another platform prints other prefixes | the harmless continuation line is reported as a finding (a false FAIL). Allow a line that consists only of a path (starts with `\\`, a drive letter and `:\`, or `/`, no spaces) and nothing else, and test an allow-list against one dump from the target platform before delivering it |

**Restrictive over permissive.** If the check is unsure, it FAILS or the step is evidence only; it never passes because it could not find a reason to fail. A false FAIL costs a person one look; a false PASS hides a finding. Do not widen a check to get a green run (an alternative that accepts more, a pattern that matches anything, a typed value that proves nothing).

**Options to offer for each assumption that can break, with a recommendation (the user chooses):**
1. keep it restrictive and let a person judge what it reports (usually recommended);
2. supply the missing knowledge as a `system-specific` value in `system_parameters` (for example the other instances of a multi-instance system), documented with Find / Used by / Per system;
3. make the step evidence only (remove `post:` from `scenario.js`).

**Prefer a value the check reads itself** to a typed one: the built-in placeholders from the live session, or knowledge another screen has (the instances of a system are in SM51, the clients in SCC4, the logon groups in SMLG), read by an earlier read-only step and passed on with export / input (see "Values between steps"). Nothing to configure, nothing to get wrong, and the project needs no `system_parameters` folder for it. **Do this analysis for every check:** what does it need to know, can the system tell it, can the engine use what the system tells (the assertion forms are in "Assertions"; a list is "any of" only inside a `regex`, and as comma-joined text elsewhere)? Say the answer to the user in one message and offer: read it from the system, extend the skill or engine for the missing form (the user decides), a `system-specific` placeholder, a restrictive check, or evidence only. Write the assumption in the `check.js` header (`ASSUMES:` / `LIMIT:` lines, see `templates\check.template.js`) and in the project `README.md`, so a person who runs the project on another system knows what the green or red result means.

## Change with skip and verify (pattern for anything that changes a state)

For a step that changes something (a setting, a parameter, a group assignment) the scenario has three steps in a row, and the checks are in the step folders:

```js
// 10 - read-only open step: shows the screen the pre-check judges (evidence only)
{ step: "<open step>" },
// 20 - the change: skipped when the pre-check finds the state already as wanted
{ step: "<change step>", pre: "skip" },
// 30 - the step that needs the change; its post-check proves the change is in effect
{ step: "<dependent step>", post: "stop" }
```

`<change step>\check.js` has `PRE: { label, expect: [ <state is as wanted> ] }`; `<dependent step>\check.js` has `POST: { label, expect: [ <state is in effect> ] }`. If the change step's own final screen already shows the new state, give the change step a `post` too and the dependent step needs none.

- The pre-check is **not** a precondition for running: a failed pre-check (state not as wanted) lets the step run. If a pre-check must *prevent* a run, use `pre: "stop"` instead.
- The expected state is a `{PLACEHOLDER}` or a constant of the procedure, never a value of one system. Derive the expectation from two real dumps, one with the state off and one on, and test it offline in both directions (see "Building checks from dumps"); a state shown as a checkbox or radio button is in the dump's `CONTENT` section as `Selected=true|false`, so anchor on the control's technical name.
- The change step is recorded and tested on the sandbox first (SKILL.md rules). A pre-check runs only inside the scenario, so test it in a **scratch project** (a copy of the few step folders and a short `scenario.js`, started with `/content:<dir> /system:<dir>`), not by running the real scenario: the first run shows pre FAIL, change, post PASS; a second run shows pre PASS and the change skipped. Show the user both before using it elsewhere.
- **Check the effect, not the dialog.** A check that has to open a settings dialog to read a radio button or checkbox leaves a modal window open, which blocks the next step; and what later steps need is the effect. Prefer a check on something that exists only when the change is in effect (a control the next step drives, a menu entry, a field), judged on the screen of a step that opens the transaction again. The "before" dump is available at once, the "after" one only after the first run, so the first run is also the proof of the expectation.
- **When does the change take effect?** Often when the transaction is opened again: then the next step that opens it (its own `/n<tcode>`) already sees it, so put that step directly after the change step; verify this on the sandbox once. Some changes need more (a fresh logon, a restart): a logon cannot be scripted, so a check can only verify the stored state, not the effective behaviour; say so in the scenario comment and in the README and let the user do the logon.
- A step that changes something is an ordinary step of the project's one scenario, placed right before the step that needs the result. Say so plainly: a comment above the step ("the only step that changes anything: ..."), the scenario `DESCRIPTION`, and the README (what changes, for which user, and how to run without it by removing the step). If the user wants a strictly read-only run, the change goes into another working folder instead.

**Show the user both paths before using the pattern elsewhere.** Run a small scratch scenario (the open step, the change step, the step that uses the result) twice on the sandbox: first with the state off (pre-check FAIL, the change runs, the post-check PASSES), then again (pre-check PASS, the change is skipped). Switching the state off for the test is itself a change: the user does it, or asks for it.

## Building checks from dumps (the "generalize" step)

Input: the steps, and the dumps of at least one real run of the screen to be judged (`output\run*\...\screen_dumps\*.txt`). If there is none, ask the user to run the step once (`runner.js <step>`), or to record the display sequence.

1. **Understand the intent** with the user: which state must be true before (skip condition) and after (verification). Ask if it is unclear.
2. **Read the dump** and pick the most specific, language-independent anchor, in this order: `field` by technical Name -> `row` with cell values -> `gridRows` -> `status` type -> `contains` on text. Do not anchor on translated labels or positions when a technical name exists. Prefer cell-exact values (`10` must not match `100`).
3. **Parametrize**: expected values are `{PARAM}` with the same names as the step parameters, so one value drives the action and both checks. The value itself goes to the system parameters.
4. **Write `check.js`** from `templates\check.template.js`, and the `pre:` / `post:` of the step in `scenario.js`.
5. **Test the expectations offline** against the saved dump (never by re-running the scenario in SAP) before anything runs against SAP, in a scratch `.js` run with `cscript //nologo` (adjust the engine path):
   ```js
   var fso = new ActiveXObject("Scripting.FileSystemObject");
   eval(fso.OpenTextFile("<engine>\\lib\\checks.js", 1).ReadAll());
   var r = CK.evaluate(CK.readUtf8("<dump file>"),
       [ { row: ["{PARAM_NAME}", "{PARAM_VALUE}"] } ], { PARAM_NAME: "<name>", PARAM_VALUE: "<value>" });
   WScript.Echo(r.pass + " " + r.results[0].detail);
   ```
   Check both outcomes (expected value present -> PASS, a wrong value -> FAIL), then delete the scratch file. Make the failing case from a copy of the real dump with one value changed (`CK.readUtf8(path)` then a string replace before `CK.evaluate`), not from an invented dump, and write the scratch file with the Write tool (a shell heredoc halves backslashes) and run it from the PowerShell tool as a script file.

## Log and result

The engine writes the run summary (the `summary:` block, one line per step, and the final `scenario OK|FAILED` line) to the log in one file operation, and retries a log write that fails (engine 2.12). Reason: on a client machine the security software blocked the script on the 16th of 16 quick open/append/close writes of the same log file at the end of a run, so no result line and no report followed. The report builder only needs the step lines, so if a log still ends early, run it by hand: `cscript //nologo content\report.js /out:<out folder> /run:<run id>`.

Every check writes to the run log: `[<scenario> #n <step>] PRE|POST "label" PASS|FAIL`, one line per assertion (`PASS|FAIL <assertion>: <found line, count or reason>`), the evidence dump path, and `action: skip|stop` when not `continue`. The first lines of a run name the engine version, the scenario, the content folder and the system parameters folder (`System parameters: <path>`). At the end: a summary per step (`step 1 <step> | pre: FAIL | run: OK | post: "label" PASS (0 rows)`) and `scenario OK|FAILED`. Exit code 0 = OK, 1 = something failed, 2 = invalid arguments.
