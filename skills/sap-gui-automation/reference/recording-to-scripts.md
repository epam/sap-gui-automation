# Recording -> parametrized scripts (reference)

Used in stage 2 of the coaching flow (see `SKILL.md`). Input: the user's recorded script. Output: `content\<name>\run.js` + `config.js` in the **content** folder (one folder per step, named after the transaction). The skeletons, the engine and the folder layout are fixed - never redesign them, never add result analysis, wrappers or extra features.

## Fixed parts (do not change)

| File in this skill | Purpose | What you do with it |
|---|---|---|
| `templates/run.template.js` | Skeleton of every `run.js`: load config (the runner passes the effective config as `/config:<file>`), connect, the `SCREEN-CAPTURE` block (loads `lib\screen_capture.js` from `/lib:<dir>`, writes into `/capture:<dir>`, defines `captureScreen(label)`), maximize, open the transaction (skipped when `CONFIG.TRANSACTION` is empty: a continuation step). | Fill `{{TCODE}}`, `{{NAME}}`, `{{RECORDED_STEPS}}` only. Copy the `SCREEN-CAPTURE` block verbatim (see "Step captures"). |
| `templates/config.template.js` | Skeleton of every `config.js` (the declaration of the parameters of one step, with the recorded values as defaults). | Fill placeholders, add one commented entry per parameter. |
| `examples/recording_sample.js` | Example input (recording with ST22, SM50, SICK). | Reference only. |
| `examples/content/*` | Example output for that recording and the steps built from scratch. | Reference only - match its style. |

The engine (`runner.js`, `lib\`) is described in `SKILL.md`; scripts never contain engine code.

## Content layout

```
<name>\run.js                  <- one folder per step, directly under content\
<name>\config.js               <- parameter declaration + defaults recorded on the dev system
<name>\check.js                <- optional: assertions of the step (see reference\scenarios-and-checks.md)
```

Evidence is written by the engine under the output folder (`/out`, not into the content folder):

```
output\run<timestamp>\<name>\screens\<name>_<yyyymmdd_hhmmss>_NN_<label>.png        <- created by run.js (one per captureScreen call, see "Step captures")
output\run<timestamp>\<name>\screen_dumps\<name>_<yyyymmdd_hhmmss>_NN_<label>.txt   <- same base name as the screenshot
output\run<timestamp>\<name>\screens\<name>_<yyyymmdd_hhmmss>_final.png             <- created by the runner: screen the script ended on
output\run<timestamp>\<name>\screen_dumps\<name>_<yyyymmdd_hhmmss>_final.txt        <- (also when run.js failed)
output\run<timestamp>\<name>\effective_config.js                                    <- the parameters actually used, with the origin of every value
log\run<timestamp>.log
```

Inside the scenario the same files are written under `output\run<timestamp>\<scenario>\` (`<scenario>` = `SCENARIO.NAME`, default `scenario`): `sNN_script_<step>\` for the step (NN = its position in `STEPS`) and `sNN_pre1_screen\` for the screen a pre-check judged (dumped before the step runs); a post-check judges the step's own final dump, so it has no folder of its own.

`<name>` = transaction code in lower case (`st22`). If the same transaction occurs more than once, use `st22`, `st22_2`, ...

## Workflow

1. **Read the recording.** It is usually UTF-16 (the Read tool shows it fine; if spaced-out text appears, it is still readable). Recordings live in `recordings\` (see `SKILL.md`, "Three locations"): look there first, and if the user gives a path elsewhere, copy the file there and add it to `recordings\README.md`; keep the original untouched. If the user gave no path and `recordings\` is empty, look for `.js` files in the working directory. If the recording is missing, incomplete, or contains something unclear (a logon, `/o` new session, a transaction that changes data), coach the user: say what is missing and ask for a new recording.
1b. **Confirm the capture policy** (see "Step captures"). If the user did not state one, tell them the default in one sentence and offer the alternatives; use AskUserQuestion when available, otherwise proceed with the default and say so in the report.
2. **Split by transaction.** A transaction starts at an assignment to `wnd[0]/tbar[0]/okcd` whose text contains a transaction code (`/nst22`, `/nsm50`, `st22`, `/o...`). Lines up to the next such assignment belong to it. An okcd value with no transaction code (`/n`, `/nex`, `/nend`) ends the previous transaction and starts nothing. Warn if `/o` (new session) is used - the runner works on one session.
3. **Build each `run.js`** from `templates/run.template.js`. `{{RECORDED_STEPS}}` = the recorded lines after the transaction was opened, with these edits only:
   - Replace literal input values with `CONFIG.<PARAMETER>` (see below).
   - Drop recorder noise: `caretPosition = ...` lines, `setFocus()` calls that are immediately followed by a `.text =` on the same field (keep `setFocus()` that precede `sendVKey(4)` / F4 popups), `WScript.ConnectObject`, the `typeof application === "undefined"` header, and the recorded `maximize()` / okcd / first Enter (the template has them).
   - Drop **trailing navigation** at the end of the transaction (Back/Exit/Cancel: `tbar[0]/btn[3]`, `btn[12]`, `btn[15]`, or `sendVKey(3|12|15)`) so the runner captures the result screen. Keep navigation in the middle.
   - If the same action is executed twice and the first result was clearly discarded (e.g. execute, change a filter, execute again), keep only the final one. Tell the user.
   - **A repeated press of the same button is not noise until its effect is proven.** A recording with trial and error often repeats a Copy / Apply / Back press, and the repeat may be the one that takes a change over (for example a Copy on a list that makes a later Back stop asking "Save changes?"). Keep the press in the first test run, with a capture before it, compare the screens before and after in the dumps, and drop it only when they are the same and the result is unchanged. When a recording holds several attempts (different objects, an aborted one), build from the cleanest complete attempt and ask what the aborted one meant: an attempt that stops right after opening an object often marks an object the transaction cannot handle.
   - Insert `captureScreen(...)` calls according to "Step captures" below.
   - Keep everything else in recorded order and form. Do not add waits, error handling or logging (the `captureScreen` calls are the only addition).
4. **Build each `config.js`** from `templates/config.template.js`. First three entries are always `CONNECTION_INDEX`, `SESSION_INDEX`, `TRANSACTION` (value as recorded, but always with the `/n` prefix: if the recorded code has none, e.g. `se80`, write `/nse80` and mention it in the report). Reason: trailing Back/Exit navigation is dropped from every script, so a script starts on the previous script's result screen, and a code without `/n` is only accepted on the Easy Access screen. (The one exception is a continuation step, whose `TRANSACTION` is the empty string: see `reference/scenarios-and-checks.md`, "Checks (pre and post)".) Then one entry per parameter.
5. **Review the parameters with the user** (this is what makes the script reusable on other systems): for each parameter (and each expected text of a check) ask or propose which of the four kinds it is (`SKILL.md`, "Where does each value live?"), in one message to the user: `built-in from the live session`, `default in this config.js, same on every system`, `language default`, or `system-specific`. Apply the test "would a person who runs this on a second system have to change it?". Only `system-specific` values (user, client, object names in the customer namespace, hosts, paths, variants that really differ) go to the system parameters, which a project may not need at all; if there are some, offer to write them for the dev system from the recorded values. Selection-screen fields the recording left untouched (user, client, status filters) keep whatever SAP pre-filled, and that can differ per user: read the pre-press capture (or a dump of the screen) for their real values instead of assuming them, and when the result depends on them, make them explicit parameters (the field ids are in the dump's `CONTENT` section; mark constants `@fixed`).
6. **Do not execute anything against SAP** unless the user asks - recordings may change data. Execution and verification are stage 3 of the coaching flow in `SKILL.md`.
7. **Report briefly**: transactions found and folders created, the parameters of each (name = value, system-specific or fixed), steps you dropped or merged, the capture policy applied and how many `captureScreen` calls each script got, and what you propose next.

## Step captures

Goal: document what each script does - a screenshot (`.png`, in `screens\`) and a dump of the screen (`.txt`, sectioned format below, in `screen_dumps\`) taken **right before** each committing action, so the saved state includes values typed but not yet sent. Both files of a capture share the base name `<name>_<yyyymmdd_hhmmss>_NN_<label>` (script name, capture time, step number, label), so a file stays identifiable when copied out of its folder; the final capture is `<name>_<yyyymmdd_hhmmss>_final`.

**Dump format** (one UTF-8 file; implemented only in `lib\screen_capture.js`). Sections start with `=== NAME [source] ===`, the bracket says where the data comes from, tables are tab-separated:
- `CAPTURE [lib]`: the base name of the capture, local time with UTC offset (`2026-11-04T09:32:53+01:00`), UTC time and the active window id.
- `SESSION INFO [session.Info]`: system, system number, client, user, language, application server, transaction, program, screen number, session number. Not part of the object tree.
- `SCREEN CONTEXT [object props]`: the title of every window (`WINDOW`) and the status bar (`STATUSBAR`: text, message type S/W/E/A/I, message id and number), so the result of the last action is visible.
- `EXTRACTION ERRORS [lib]`: every read that failed - control Id, method (with row/column or node key) and the exact error text; `(none)` when all reads worked. Capped at `SC.MAX_ERRORS` (50) lines, the total is still stated. A failed screenshot is listed here too (the dump is still written).
- `SHELLS [control APIs]`: **the actual data of controls the object tree cannot show** - every ALV grid (`[GRID]`, all rows x all columns, technical names + titles, `dataType` row where the API offers it; rows scrolled out of view included), tree (`[TREE]`, all **loaded** nodes: key, parent, text, the column values of a column tree and, last, the node **tooltip**, which is where a tree shows the meaning of a status icon, for example "OK" or "missing"; `n/a` when the tree does not offer it. The children of a collapsed folder are not loaded, so a step that must show or judge them expands the folders first, as `examples\content\strust\run.js` does), text editor (`[TEXT]`), classic table control (`[TABLE]`: the reader scrolls through all rows in steps of the visible rows and restores the position; `rows` total, `capturedRows`, `emptyRows` = blank filler lines of the control, `complete=yes|no`), classic list (`[LIST]`: a user area with a vertical scrollbar and `lbl[col,row]` labels, read page by page; the header lines that repeat on every page are written once; `lines`, `capturedLines`, `complete`; a long list makes a long dump, so filter in SAP first). Rows are capped at `SC.MAX_ROWS` (1000) per grid/tree with a "truncated" line. Controls without a reader (e.g. HTML viewer, content not exposed by SAP) are listed as `[HTML]`/`[SHELL]`, so a missing reader is visible instead of silent. A grid is scrolled through once before it is read (SAP sends the rows of a large ALV grid in blocks; rows never scrolled into view read as blank) and put back to its first visible row afterwards. Every header carries completeness and GUI state: `rows`/`nodes` (total), `capturedRows`/`capturedNodes`, `visibleRows`, `errors=N`, `complete=yes|no` (for a grid, column titles that could not be read are counted separately as `titleErrors=N` and do not make it incomplete: the row data is exact), plus current cell, first visible row/column, selected rows (grid), selected/top node (tree), current row/column and scroll position (table). Sort order, filters and layout are not exposed by the SAP GUI scripting API and are not captured; cell values are the displayed text (no separate technical value exists).
- `CONTENT`, `TOOLBARS`, `MENUS` `[derived from OBJECT TREE]`: the same objects as in the tree, regrouped (menus as paths); `CONTENT` adds an `Extra` column (Selected, Key, Required...). No new facts, only a readable view.
- `OBJECT TREE [raw]`: every object except menus as read from the session, `Id Type SubType Name Text Tooltip Changeable`.

**Value legend** (written at the top of every dump): an empty cell = SAP returned an empty value; `<ERR>` = the read failed (see `EXTRACTION ERRORS`); `n/a` = the control does not offer that property. In the raw `OBJECT TREE` a property a type does not have stays empty.

If a dump misses data of a control type that is not read yet, add a reader to `lib\screen_capture.js` (function `SC.readShell`), not to the scripts.

**Who captures what.** Step captures are made inside `run.js` (only the script knows which action is next and can label it). The `final` capture is made by the runner, not the script: it must exist even when `run.js` crashed halfway, and it is the evidence of where and how it stopped. Do not move either part to the other side.

**Default policy.** Insert a call immediately before each of:
- `.press()` on any button or toolbar button (including mid-script Back/Cancel; trailing ones were already dropped),
- menu item `.select()`, `pressToolbarButton`, `selectContextMenuItem`, tree/grid `doubleClick*` / `clickCurrentCell`,
- `sendVKey(n)` where n is not 0 and not 4.

**Never** capture before: the template's own okcd Enter, `sendVKey(0)` (Enter), `sendVKey(4)` (F4 value help), and calendar/value-help popup selections (`focusDate`, `selectionInterval`, selecting a row in an F4 popup).

**Alternatives to offer the user** (they may also give a custom list):
1. *Default* (above).
2. *Every server round trip*: additionally before `sendVKey(0)` (except the okcd Enter) and `sendVKey(4)`.
3. *None*: no block, no calls.

**Call format** - exactly one line, ASCII, ending with the marker:

```js
captureScreen("before press btnSTARTSEL"); // [CAPTURE]
```

Label = `before <action> <component name>`, where action is `press`, `select`, `sendVKey <n>`, `doubleClick`... and the component name is the last segment of the id without type prefix noise (`btnSTARTSEL`, `btn[8]`, `menu[0]`). Labels become part of file names (`st22_20261104_084007_01_before_press_btnSTARTSEL.png/.txt`), so keep them short and unique per script.

**Block.** Copy the `SCREEN-CAPTURE BEGIN ... END` block (a short loader for `lib\screen_capture.js` plus `captureScreen`) from `templates/run.template.js` unchanged into every `run.js` that has at least one call; omit the block from scripts with no calls (and from all scripts under policy 3).

**Cleanup** (what a script owner does to remove captures): delete the block between `SCREEN-CAPTURE BEGIN` and `SCREEN-CAPTURE END` and every line ending with `// [CAPTURE]`. Nothing else in the script depends on them (the lib stays, the runner needs it).

**Output**: the runner passes `/capture:<dir>` (= `output\run<ts>\<name>`); `captureScreen` writes `<dir>\screens\<base>.png` and `<dir>\screen_dumps\<base>.txt` (NN in the base name = call order). Run by hand, `run.js` uses its own `config.js` and captures only when started with `/lib:<engine lib folder> /capture:<folder>` (`cscript //nologo run.js /lib:<dir> /capture:<dir>`); otherwise `captureScreen` prints a message and the script goes on. The screenshot is `session.ActiveWindow.HardCopy(...)` (SAP GUI always writes BMP, so the engine converts it to PNG with WIA and keeps the BMP if WIA is not available - a WARN in the log for the final screenshot, a `WIA PNG conversion` line in EXTRACTION ERRORS of the dump for a step capture; a popup, if open, is what gets photographed - the dump covers all windows). A failing capture prints a message and never stops the script.

## Building a read-only script from scratch (no recording)

For transactions that only **display** data, the user does not need to record. Get the go-ahead to open them on the sandbox (nothing is changed), then:

**Budget (keep it cheap).**
- Only triage classes A (result on screen on open) and B (one selection screen + Execute), see `SKILL.md` stage 1. Class C: the user decides (read-only attempt, recording, evidence only, manual); never built blindly.
- Open all class A/B scripts in **one** runner call (`runner.js name1 name2 ...`): one dump each, one command. Do not open transactions one by one.
- **Read dumps selectively**, never whole: search them (Grep) for the `=== SCREEN CONTEXT`, `CONTENT` input-field lines, `TOOLBARS` Execute button and the `SHELLS` header lines (`rows=`, `complete=`). Open a whole dump only when those do not answer the question. Cheat sheet (all dumps of one run in one search, with a result limit):
  - title, status bar and open popups: pattern `^(WINDOW|STATUSBAR)\b` (a second `WINDOW ... wnd[1]` line = a popup is open);
  - which data a screen offers: pattern `^\[(GRID|TREE|TABLE|TEXT|HTML|SHELL)\]` (`nodes=<ERR>`, `complete=no` or `no reader` = not readable, the screenshot is the evidence);
  - system time and language: lines `Time`, `TimeUtc`, `Client`, `User`, `Language` of the first sections;
  - a menu path: search for **one keyword** of the menu text you look for (for example `Check`) in the dump of that transaction only, with `head_limit`; never search generic words such as `Display` or `Status` (every menu bar matches).
  - A long loop of open-run-read-edit over many scripts is a good job for a subagent: it keeps the raw dump output out of the main conversation; ask it for a short per-script result.
- **Two runs per script by default**: the open pass, then one run with the added steps. If the second run does not show the wanted result (wrong screen, popup, error in the status bar, field not found), **stop and tell the user**, offering a recording, evidence-only capture of the screen reached, or a manual step; the user may allow more attempts. Do not try variants of field ids on your own.
- A popup, a tab, a menu path or a tree is not a reason to give up. Read-only ones (an information popup to confirm, a display menu path found in the dump) may be added; a popup left open blocks the next script. Stop and ask when the action is not obviously read-only (anything that saves, activates, deletes, releases or "performs actions").

**Triage classes** (screens differ by release and customizing, so verify on the sandbox, do not assume; `examples/triage_experience.md` is a per-transaction experience log from one checklist, a hint for the first guess and never a verdict):

| Class | What it looks like | Example in `examples\content` |
|---|---|---|
| A: result on screen on open, no steps | the transaction shows its result as soon as it is opened | `sm28`, `sm50`, `sick` |
| B: one selection screen + Execute | filter fields, then Execute (a function key or the toolbar button) | `sm12`, `sm13`, `smq1`, `st22` |
| Read-only menu action | works, but needs the menu path from a dump or recording | `sp12` |
| C: harder, the user decides (read-only attempt, recording, evidence only, manual) | one of the traits below | `strust` |

The classes are a first guess, not a rule: classes differ by release and customizing, and the user may know an item is easier than it looks. Typical traits that make an item class C: the result is a picture, a tree or an icon (the `SHELLS` header of the dump says what is readable; the screenshot is then the evidence); a popup or an information message must be confirmed first (a popup left open blocks the next script); a tab, a menu path or several screens are needed; or the start screen carries a button that changes data (post-installation or activation style actions). **Reach such a transaction's display via its menu path and never press the data-changing button, not even to see what happens.** Items nobody has tried yet are offered to the user as a read-only attempt.

Class A needs only the open pass; keep one example of it, do not copy it per transaction.

1. **Open.** Create `content\<name>\run.js` + `config.js` from the templates with no recorded steps (`{{RECORDED_STEPS}}` empty; remove the `SCREEN-CAPTURE` block while the script has no `captureScreen` calls). Run it with the runner. The final dump shows the screen.
2. **Read the dump** (`CONTENT`: field ids, defaults, checkboxes; `TOOLBARS`: buttons such as Execute `tbar[1]/btn[8]`; `SHELLS`: grids and their row counts; `SCREEN CONTEXT`: title and status bar). Three cases:
   - the result is already on screen (class A): the script is finished, no steps, no parameters;
   - a selection screen: add one `.text =` / `.selected =` line per field you need, with the ids from `CONTENT`, then the execute step (`sendVKey(8)` or the toolbar button) preceded by a `captureScreen` call (default capture policy); parametrize like a recording (see below), `@fixed` for wildcards;
   - something else (a popup, a tab, a menu path): add that step only if it is read-only; if it is not obvious, tell the user and offer a recording, an evidence-only capture or a manual step.
3. **Test.** Run the script, read the capture taken before the execute step (are the fields set as intended?) and the final dump (right screen, result visible). Prove a parameter really reaches its field once by overriding it on the command line (`KEY=VALUE`) and reading the capture again.
4. **Do not assume.** Read defaults and field names from the dump: a selection screen is often pre-filled per user (user and client already set), and similar transactions differ (an outbound and an inbound queue list have different selection fields). **List every selectable criterion of the screen** (input fields, checkboxes, radio buttons, with their pre-filled state) and decide each one on purpose: a filter on a person is `*` (all users) unless the user wants one person; status or type checkboxes are set to what the check is about (a list that pre-ticks every status needs the others unticked when the check is about one status); a criterion you cannot decide goes to the user in one question. SAP's defaults are not a decision: a screen can pre-fill the logon user ("my objects" views) and silently narrow the result. Keep such criteria as parameters with a comment saying what they filter, mark purpose constants `@fixed`, and show the user the capture taken before the execute step.
5. **Never press** a button that changes anything (post-installation actions, reorganize, delete, release), even to see what happens. Such flows are recorded and tested on the sandbox, not built from scratch.

## Starting from an example script

The steps in `examples\content` were recorded on a dev system: their `config.js` defaults (absolute dates, times, user filters, object names) belong to that system. After copying one into a project: read its `config.js`, replace absolute dates with relative ones in the scenario, mark real constants (`*`, a fixed end-of-day time) `@fixed`, move system-specific values to the system parameters, run `/validate /strict`, and run it once on the sandbox before trusting it.

## Controls that need special handling

Verified on a real system; screens and settings differ by release, so check the dump first.

- **Scrollbars.** Set the position through a fresh path every time: `session.findById(id).verticalScrollbar.position = n`. Holding the control in a variable after its scrollbar was read makes the set fail with "Object doesn't support this action". Step by the visible row count (`PageSize`) and stay within `Maximum`. A recording that scrolls in many equal steps is noise: the dump reader already scrolls table controls and classic lists, so drop those steps (keep one only if the script must end on a scrolled position).
- **Classic list paging.** `sendVKey(82)` pages down in a classic list (it is not enabled on table controls); setting the user area's scrollbar position pages too and can be restored. The end is reached when the position stops changing or reaches `Maximum`.
- **Browser-based input fields** (search-style entry fields of the object navigator and similar tools). They are a shell that takes events, not text: `shell.sapEvent("", "<parameters recorded>", "SAPEVENT:<name>")`. The control exists only when a user setting is on; without it the script stops with "The control could not be found by id" and the dump still shows the classic input layout. Do not change a user's setting silently from a script: tell the user and let them decide. Either they switch it on themselves (a documented per-user prerequisite in the project README, "Prerequisites per user"), or they ask for a step that changes it (pre-check skip, recorded change, post-check, placed before the step that needs it; see `reference/scenarios-and-checks.md`, "Change with skip and verify"). The setting usually takes effect when the transaction is opened again, so the next script that opens it sees it; only if it still does not, a fresh logon may be needed (the user does that). Keep from such a recording only the event that sets the values (drop suggest events, popup trials and expand/collapse trials).
- **Address controls by id; never walk all the children of a busy screen.** Every property read of a scripting object is one slow call. Looping over `usr.Children` of a classic list screen with several hundred labels took 95 s; reading the 24 labels needed by id (`findById("wnd[0]/usr/lbl[25," + row + "]")`, stop at the first row that does not exist) took 1 s. Read only the controls the step needs; the dump is read by the engine anyway.
- **Type values instead of using popup pickers.** An F4 calendar or other picker popup may not exist on another release, theme or user setting (the script then fails with "The control could not be found by id"). Type the value into the input field in the user's format (`ctxtFIELD.text = "<date>"`), and prefer a button or counter the screen offers (for example "Today" / "Yesterday" counters) over a picker. A date typed this way depends on the user date format: use the `DATE_FORMAT` parameter of the engine when it differs from `dd.mm.yyyy`.
- **A screenshot shows only the visible rows of a long grid or list; the dump reads all of them.** When the screenshots are the evidence a person reads (a list of installed components, a long log), scroll page by page and call `captureScreen` for each page: `grid.firstVisibleRow = n` with `n` stepping by `grid.VisibleRowCount` up to `grid.RowCount`. Take the table in a report from one dump, not from every page.
- **Search-help popups opened by an entry** in a trial recording are noise or a sign the field is the wrong control: close nothing blindly, read the dump and ask.
- **Choosing an object from an F4 hit list by name.** A hit list that is a classic list shows its rows as `wnd[1]/usr/lbl[<col>,<row>]`. To pick an object by a parameter value, loop over the rows (a bounded `for`), compare the label text (trim trailing blanks), `setFocus()` the match and `sendVKey(2)`; throw an error when nothing matched. Typing the name into the field instead can leave dependent fields empty (an error about a missing version or key), because the F4 selection fills them; check this in the first test run. The popup title usually states the number of entries; read all rows up to it, and let a missing label stop the script rather than export a partial list.
- **An object the transaction cannot open must not be driven on.** After a button that should leave the start screen, check that the screen really changed (a control that exists only on the start screen is gone) before the next action; otherwise the next press lands on the start screen's own toolbar, where the same button id can mean something else (and may start creating an object). Decide with the user what an object that cannot be opened means: it can be a normal case (leftovers of a system copy), then the object is skipped, written to an export (for example `NOT_OPENED`) so the log and report show it, and the step fails only when nothing at all could be processed; or it can be an error. What happens to the rest of the list after an unexpected error (stop, or record the object and go on) is the user's decision: ask it once, see "Failure policy" in `reference/scenarios-and-checks.md`, and never stop or continue silently.
- **Make a change step repeatable and verified.** Read the object read-only first and change it only when it does not have the wanted state yet (a rerun after a failure skips what is done); stop without changing when it has another value; after the change read it again through a fresh screen and require the value. Read confirmation texts of popups into the result (and require the object name in them) instead of trusting a later screen. A classic parameter list longer than a page is read page by page with `VerticalScrollbar.Position` set through a fresh path each time, stepping by `PageSize` up to `Maximum` (a worked case is `parameterValue` in `examples\content\rz10\run.js`; the label columns and ids there belong to that screen, read them from the dump of yours).

## What is a parameter

Parameters are values the user typed or selected that a person would reasonably change between runs:
- `.text = "..."` on input fields (`txt`, `ctxt`, `cmb`, `pwd` excluded - see below), checkbox/radio `.selected`, combo `.key`.
- Calendar popup values: `focusDate` / `selectionInterval` -> one `yyyymmdd` parameter (use it for both).
- Selected/ double-clicked row or node keys, search strings, variant names.

Not parameters: okcd commands, `sendVKey`, `press()`, `setFocus()`, menu selections, window ids, scroll positions.

Rules for parameters:
- Name: `UPPER_SNAKE_CASE` by meaning, not by field id (`S_DATUM-LOW` -> `DATE_FROM`, `S_UNAME-LOW` -> `USER_NAME`). `-LOW`/`-HIGH` pairs become `*_FROM`/`*_TO`.
- Value: exactly what was recorded (keep recorded dates; an empty string stays an empty string and its comment says what empty means). It is only the **default of the dev system**. Most values are fine as they are on every system; only a value of kind `system-specific` (no default) is supplied by the system parameters.
- Every entry has a comment line above it: what it is, format, and the SAP field id. The comment also names its kind **in these exact words**, so a later reader (a person or another Claude session) knows whether it must be adjusted for another system and can grep for it: `default in this config.js, same on every system` (with `@fixed`), `language default: English text recorded on the sandbox, same on every system (the skill assumes an English logon)`, or `system-specific: no default, set in system_parameters\<SID>\global.js (say how to find it)`; the fourth kind, `built-in from the live session` (`{SYSTEM_ID}`, `{CLIENT}`, `{USER}`, `{LANGUAGE}`, `{SERVER}`), is never declared. A recorded dev value that a scenario overrides (an absolute date) also says "scenario.js overrides it". An entry that looks like it needs adjusting but does not must say so.
- **Texts a check looks for (English)** (the text of an empty list, a status tooltip, a marker word a check looks for) are not system parameters. Read the text from the dev dump, declare the `{PLACEHOLDER}` of the check in the step's `config.js` with that text as the default (kind `language default`, comment ending in `@fixed` so `/strict` does not ask for it). The skill assumes an English logon, so there is no per-language entry; log on in English. The check works with no system parameters at all.
- A value that is the same on every system because of what the script does (`*` = all users, all clients) ends its comment with `@fixed`, for example `// User name filter (field S_UNAME-LOW). * = all users. @fixed`. The runner then does not report it as "default used" and `/strict` does not demand a system parameter value (`/strict` only matters in a project that has system parameters). The marker is read from the comment line(s) directly above the entry; the system parameters may still override the value.
- Strings only for text/dates; numbers/booleans only if the field is clearly numeric/boolean. No trailing commas.
- **Never write passwords or other secrets into `config.js`.** If the recording contains `pwd` fields or a logon, leave that part out and tell the user.
- A transaction with no input fields is fine: its config has only the three base entries.

## Script constraints (JScript / WSH, ES3)

`run.js`, `config.js` and the engine files run under `cscript`: no `let`/`const`, arrow functions, `JSON`, `Array.indexOf`, `String.trim`, or trailing commas. Files must be ASCII (use `\\` for backslashes in strings). `config.js` must define exactly `var CONFIG = {...};`.

## Example

Recording lines (from `examples/recording_sample.js`):

```js
session.findById("wnd[0]/tbar[0]/okcd").text = "/nst22";
session.findById("wnd[0]").sendVKey(0);
session.findById("wnd[0]/usr/ctxtS_DATUM-LOW").setFocus();
session.findById("wnd[0]/usr/ctxtS_DATUM-LOW").caretPosition = 10;
session.findById("wnd[0]").sendVKey(4);
session.findById("wnd[1]/usr/cntlCONTAINER/shellcont/shell").focusDate = "20261101";
session.findById("wnd[1]/usr/cntlCONTAINER/shellcont/shell").selectionInterval = "20261101,20261101";
```

becomes in `st22\run.js`:

```js
session.findById("wnd[0]/usr/ctxtS_DATUM-LOW").setFocus();
session.findById("wnd[0]").sendVKey(4);
session.findById("wnd[1]/usr/cntlCONTAINER/shellcont/shell").focusDate = CONFIG.DATE_FROM;
session.findById("wnd[1]/usr/cntlCONTAINER/shellcont/shell").selectionInterval = CONFIG.DATE_FROM + "," + CONFIG.DATE_FROM;
```

and in `st22\config.js`:

```js
    // Start of the dump date range, format yyyymmdd (field S_DATUM-LOW, picked in the F4 calendar).
    DATE_FROM: "20261101",
```

See `examples/content/st22`, `sm50`, `sick` for complete outputs of the sample recording.
