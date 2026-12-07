# The design session (reference)

A long-running session for the **sandbox**: the user logs on once, then you can search, describe and call function modules as often as you need without a new logon. It replaces one-off scripts that each opened the logon dialog. It is a development tool, not part of a run.

## Files (`design\`)

| File | Use |
|---|---|
| `start_session.cmd` | opens the session in its own console window (title, taskbar entry). Closing the window ends the process and the SAP connection. |
| `session.js` | the session: logon dialog, a confirmation popup (system, client, user), then it serves requests until `quit` (or 6 hours idle) |
| `ask.js` | sends one request and prints the answer |
| `allowlist.txt` | created on first start; lines `FM_NAME read` or `FM_NAME write   # note` |
| `exchange\requests`, `exchange\responses`, `exchange\alive.txt` | the file exchange between `ask.js` and the session (created at start) |
| `trace\session_<time>.log` | every request that was served |
| `catalogue\<FM>.txt` | what `describe` returned for each function module (system, time, interface) |

A first-time start works in a project that has a copy of `design\`; start it yourself (`Start-Process design\start_session.cmd`), wait until `exchange\alive.txt` appears, and tell the user to log on and confirm the popup.

## Commands

```
cscript //nologo design\ask.js status
cscript //nologo design\ask.js search <pattern> [opt.max=N]          e.g.  search *ST22*
cscript //nologo design\ask.js describe <FUNCTION_MODULE>
cscript //nologo design\ask.js call <FM> [in.NAME=value] [in.STRUCT.FIELD=value] ["table.NAME=FIELD=v;FIELD=v"] [opt.max=N] [opt.group=COLUMN] [opt.show=COLUMN] [opt.table=TABLE]
cscript //nologo design\ask.js quit
```
- `search` lists only **RFC-enabled** function modules (name, function group, short text). Patterns use `*`.
- `describe` shows, for one function module: `RFC-enabled=yes/NO`, every parameter (`class` I import, E export, C changing, T table, X exception; type; `exid` = kind of type; length; optional; default; text), and the field names of table columns as the COM control sees them. It writes the result to `catalogue\`.
- `call` runs the function module and prints the scalar results, the structures (field names are often not readable: the output says so) and the first rows of every table (`opt.max`, default 20). Dates are given as `YYYYMMDD`. Each input is echoed with how it reads back. `opt.group=COL` counts the distinct values of a column over all rows of a result table (with one example of `opt.show=COL` each): use it to understand a large result without printing it.
- Exit codes of `ask.js`: 0 answer OK, 1 other status (ERROR, EXCEPTION, DENIED), 2 usage, 3 no session running, 4 no answer in 180 s (a popup is probably waiting for the user).

## Allowlist and popups

Only `RFC_FUNCTION_SEARCH`, `RFC_GET_FUNCTION_INTERFACE` and `RFC_SYSTEM_INFO` are built in (they only return metadata). Any other `call` is allowed when the function module is on `allowlist.txt`; otherwise a popup on the user's machine asks whether to allow it and remember it as read (declining or no answer for 120 s denies). A module marked `write` asks every time. A request file cannot answer the popup, so you cannot approve for the user. SAP does not say whether a function module changes data: when the name suggests it (`CREATE`, `CHANGE`, `DELETE`, `UPDATE`, `SET`, `WRITE`, `COMMIT`), say so before asking the user to approve, and see "side effects" in `sap-functions-facts.md`.

## Discovery recipe

1. `search` with two or three patterns around the topic (`*DUMP*`, `*SYSLOG*`, `*QRFC*`). The list is only a start.
2. `describe` each plausible candidate. Reject it when `RFC-enabled=NO`, when the data comes back in a parameter of table type that is an import/export parameter (marked in the output), or when it needs a selection structure whose field names the control cannot read. Prefer a candidate with a TABLES parameter.
3. Read the exceptions: they tell what an empty result and a bad input look like.
4. `call` the best candidate once with realistic inputs. Check: the number of rows, the columns, one row read in full, an empty case (a window without data), the date and time formats, whether the row cap or a time zone can cut the result.
5. If a function module needs another call first (a list of servers, a session), describe and call that one too; that is "logic between calls" and belongs in the same task.
6. Write what you learned into the task: why this function module (a comment before the call), the assumptions (`ASSUMPTIONS`), the column meanings (`DATASETS`).
7. `ask.js quit` when finished.

## Troubleshooting

- `NO SESSION`: the session is not running or the heartbeat is older than 15 seconds; start it again.
- No answer for 180 s: a popup (approval) is waiting for the user.
- `FU_NOT_FOUND` on `describe`: the function module does not exist on this system or release.
- `DENIED`: the user declined or did not answer the popup; do not retry the same call without asking.
- A tool permission denied by Claude Code for these calls: tell the user, do not work around it.
- The session keeps its connection: SAP may end it after a long idle time; start a new session.
- SAP's RFC library writes `dev_rfc.log` into the folder of the session; harmless.
