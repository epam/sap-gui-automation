# What the SAP GUI COM control can and cannot do (reference)

Observed with `SAP.LogonControl.1` and `SAP.Functions` (SAP GUI 8, 64-bit) from JScript. These are facts of the control, not of SAP: a different runtime (NW RFC SDK, NCo, PyRFC) behaves differently. Verify on your system before relying on a detail.

## Environment

- The controls are registered in the **64-bit** registry view only: use `%windir%\System32\cscript.exe`. The 32-bit `cscript` cannot create them.
- Found by ProgID: `new ActiveXObject("SAP.LogonControl.1")` for the logon dialog, `new ActiveXObject("SAP.Functions")` for calls. No path is needed.
- `NewConnection()` returns the connection; `Language` can be preset (`"EN"`), `Logon(0, false)` opens the SAP dialog, afterwards `Client`, `User` and `Language` can be read. `Functions.Connection = connection` then `Functions.Add("FM_NAME")` creates a call object; `Call()` returns false when the function module raised an exception (name in `Exception`).
- `RFC_SYSTEM_INFO` gives system id, host, release, database and OS; the structure is `RFCSI_EXPORT` (`RFCSYSID`, `RFCHOST`, `RFCSAPRL`, `RFCDBSYS`, `RFCOPSYS`). `RFCHOST` is cut at 8 characters; the full host name is in `RFCHOST2` (32).
- SAP's RFC library writes `dev_rfc.log` into the current folder.

## Reading results

- Naming is from the ABAP side: values you **send** go through `Exports(name)`, values that **come back** through `Imports(name)`, tables through `Tables(name)`. A scalar is read with `.Value`; a field of a returned structure with `.Value("FIELD")` when the field name is known.
- Collections (`Exports`, `Imports`, `Tables`) have `Count` and `Item(i)` with a **1-based** index; each item has `Name`.
- A table has `RowCount`, `ColumnCount`, `Columns.Item(i).Name` and `Value(row, "COLUMN")` (row 1-based).
- **Import/export parameters of a table type** (`exid` `h`) come back empty: they cannot be read. A parameter of the **TABLES** class whose type is a table type is exposed with its columns and works. Function modules that return their data only in a table-type export parameter cannot be used with this control.
- **The field names of structure parameters are not readable** (the COM names come back unreadable); the values can still be read with `Value("NAME")` when the name is known from another source (a second metadata call, documentation). Table columns are readable.
- **Dates and times come back as COM date values** (`typeof` is `"date"`, text like `Mon Dec 7 00:00:00 UTC+0100 2026`; a time has the year 1899). Convert them to text before storing or comparing; the engine's `norm` does it.
- Reading a large table cell by cell is slow (about 15 s for 36000 rows of one column); reading every column of every row takes minutes. Read only what is needed.
- A result can be capped by the function module (for example 200000 lines per call): treat a result of exactly that size as truncated.

- **`Functions.Add("FM")` returns the same call object when the function module is already in the collection**, with the tables of the previous call: a function module that appends to its tables (`TH_SERVER_LIST` does) then returns 1, 2, 3 ... rows on repeated calls. Call `Functions.Remove("FM")` before `Add` to get a fresh object; the older object can then no longer be read. (The engine does this in every call.)

## Writing inputs

- Scalars: `fn.Exports("NAME").Value = "text"`; dates as `YYYYMMDD` text work. Read the value back: a date reads back as a COM date.
- Structure field: `fn.Exports("STRUCT").Value("FIELD") = x`.
- **Table row: `tbl.AppendRow()` and then `tbl.Value(row, "FIELD") = x`** with `row = tbl.RowCount`. Other forms (`rowObject.Value(...)`, `Rows.Item(i).Value(...)`, `Rows.Add()`) are accepted silently and **write nothing**: the function module then complains about an empty option or ignores the input. Always read table inputs back.

## Metadata function modules (read-only, safe)

- `RFC_FUNCTION_SEARCH` (input `FUNCNAME` pattern, table `FUNCTIONS`): lists **only RFC-enabled** modules; exception `NO_FUNCTION_FOUND`.
- `RFC_GET_FUNCTION_INTERFACE` (input `FUNCNAME`): also answers for modules that are not RFC-enabled; returns the table `PARAMS` (`PARAMCLASS`, `PARAMETER`, `TABNAME`, `FIELDNAME`, `EXID`, `INTLENGTH`, `DEFAULT`, `PARAMTEXT`, `OPTIONAL`), the table `RESUMABLE_EXCEPTIONS` and the scalars `REMOTE_CALL` (`R` = RFC-enabled), `UPDATE_TASK`. Exception names are the `PARAMS` rows of class `X`. Field-level definitions of structure types need another metadata call (not covered here). A missing module gives `FU_NOT_FOUND`.
- `RFC_READ_TABLE` reads transparent tables but is restricted or blocked on many systems (`TABLE_NOT_AVAILABLE`), limited in row width, and can read any table: ask the user before using it.

## Side effects and read/write

SAP has no read/write attribute for function modules. A function that is read-only by name can have side effects: one syslog reader in the tried system needs an XMI logon and its exception `CANT_LOG_ACTION` indicates an audit record is written on use. When a module needs a prior logon/session call, or its interface mentions logging, treat it as not read-only and ask the user. `ACCESS` in `task.js` is our own marking; enforcement is the authorization of the logon user (`S_RFC` and the data authorizations).

## Findings of the example tasks (a system and release to start from, not facts about yours)

Names that worked on the system the examples were built on; run `search` and `describe` again on yours.

- Short dumps: `/SDF/GET_DUMP_LOG` (TABLES result, one row per dump, the system returns titles for its generic columns `FIELD1..FIELD12`). Other dump readers tried returned table types or were not RFC-enabled.
- System log: `TH_SERVER_LIST` (the servers) and `RSLG_READ_SLG` (per server, TABLES result, filter `IM_FILTER_DATETIME_FROM` as `YYYYMMDDHHMMSS` plus two digits, at most 200000 lines). A line type is one problem-class character plus a three-character message ID; a blank class is information, a letter is a problem (inferred, to verify against SM21). Timestamps are in system time; the system clock was two hours ahead of the PC.
- qRFC queues in error: `TRFC_QOUT_GET_ERROR_QUEUES` (outbound) and `TRFC_QIN_GET_ERROR_QUEUES` (inbound), table `QTABLE`.
