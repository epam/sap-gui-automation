// runner.js - engine of the RFC automation tool. Same on every system; it contains no task, scenario or report.
//
// English only: the logon language must be EN (preset in the logon dialog, checked after logon; otherwise the run stops). Texts and files are English.
//
// Layout (same idea as the SAP GUI automation skill):
//   engine\                         this runner and lib\ (util, rfc)
//   content\scenario.js             optional: the tasks in order, scenario PARAMS, REPORT: false to switch the report off
//   content\report.js               optional report builder (built by default when the file exists)
//   content\<task>\task.js          descriptor: parameters with defaults, function modules, datasets, assumptions, result rule
//   content\<task>\run.js           the code of the task
//   system_parameters\<SID>\        only values that differ per system: global.js, scenario.js, <task>\config.js (each defines var PARAMS = {...})
//   out\run_<time>\                 report.html, run.json, trace.log, console.log, datasets\*.tsv
//
// Run (64-bit cscript, run.cmd, or double-click):
//   cscript //nologo runner.js [/system:<dir>] [/validate] [/yes] [/noopen] [/raw] [task ...] [KEY=VALUE ...]
//   cscript //nologo runner.js /tool [/validate] /in:<file>        tool mode for an AI caller (reference\tool-mode.md): no popups, the values come from the input file
//   cscript //nologo runner.js /tool /serve                        serve mode, used only by the MCP server of a published tool: logs on ONCE (the person is at the logon
//                 dialog), then reads call ids from its standard input, one per line, and answers each one (the request is in\<callId>.txt) with the usual
//                 result.json and RESULT line, in the same session. It logs off and ends when the standard input is closed (the server ended or stopped it).
//                 Not for people: a normal run or tool call logs on and off by itself.
//
//   task ...     task folders to run alone (no scenario). Without names: the scenario; without a scenario: every task folder.
//   /raw         also write the raw answer of every call (inputs, scalar results, the first rows of every table) to out\run_<time>\raw\.
//   /system:<dir> system parameters of one system. Default: system_parameters\<SID> of the system you log on to.
//   /validate    read content and parameters, print them, do not touch SAP (no logon).
//   /yes         no confirmation popup after logon.     /noopen   no popup offering to open the report at the end.
//   KEY=VALUE    parameter for this run: NAME (every task that has it) or task.NAME (one task).
//
// Parameter order (later wins): default in task.js, scenario PARAMS, system global.js, system <task>\config.js, system scenario.js, command line.
// Exit code: 0 nothing found, 1 findings or errors, 2 bad arguments or no logon.

var ENGINE_VERSION = "0.4";
var MAX_FILE_ROWS = 50000;    // rows written to a dataset file
var RAW_MAX_ROWS = 1000;      // rows per table written to the raw data log (/raw)
var STATUSES = { "OK": 1, "FINDINGS": 1, "NOT CHECKED": 1, "ERROR": 1 };

var fso = new ActiveXObject("Scripting.FileSystemObject");
var shell = new ActiveXObject("WScript.Shell");
var ENGINE_DIR = fso.GetParentFolderName(WScript.ScriptFullName);
var ROOT = fso.GetParentFolderName(ENGINE_DIR);
var CONTENT_DIR = ROOT + "\\content";

// Started by double-click (wscript): reopen in a console window so the progress is visible, and keep it open at the end.
if (!/cscript\.exe$/i.test(WScript.FullName)) {
    var sysDir = fso.GetSpecialFolder(1).Path;
    shell.Run('"' + sysDir + '\\cmd.exe" /c ""' + sysDir + '\\cscript.exe" //nologo "' + WScript.ScriptFullName + '" & pause"', 1, false);
    WScript.Quit(0);
}

function readFileRaw(path) {
    var f = fso.OpenTextFile(path, 1), t = f.AtEndOfStream ? "" : f.ReadAll();
    f.Close();
    return t;
}
eval(readFileRaw(ENGINE_DIR + "\\lib\\util.js"));

// Every line goes to the console and, once the run folder exists, to console.log in it.
var CONSOLE_FILE = "";
var PRE_LINES = [];
function writeConsoleLine(line) {
    try {
        var f = fso.OpenTextFile(CONSOLE_FILE, 8, true, 0);
        f.WriteLine(String(line).replace(/[^\x09\x20-\x7E]/g, "?"));
        f.Close();
    } catch (e) { }
}
function say(s) {
    var line = stamp(new Date()).substring(11) + "  " + s;
    WScript.Echo(line);
    if (CONSOLE_FILE === "") { PRE_LINES.push(line); } else { writeConsoleLine(line); }
}
function startConsoleLog(file) {
    var i;
    CONSOLE_FILE = file;
    for (i = 0; i < PRE_LINES.length; i++) { writeConsoleLine(PRE_LINES[i]); }
    PRE_LINES = [];
}

eval(readText(ENGINE_DIR + "\\lib\\rfc.js"));

function stop(text) {
    if (CONSOLE_FILE !== "") { say("ERROR: " + text); } else { WScript.Echo("ERROR: " + text); }   // once the run folder exists the message is also kept in console.log
    if (typeof TM !== "undefined" && TM.active) { WScript.Quit(TM.finish("NOT RUN", { summary: text, problems: [text], system: toolSystem() })); }
    WScript.Quit(2);
}

// ---------- arguments ----------
var ARGS = (function () {
    var a = { system: "", names: [], cli: {}, validate: false, yes: false, noopen: false, raw: false, tool: false, serve: false, inFile: "", bad: [] };
    var named = WScript.Arguments.Named, unnamed = WScript.Arguments.Unnamed, i, s, m, e;
    for (i = 0; i < unnamed.length; i++) {
        s = unnamed.Item(i);
        m = /^([A-Za-z0-9_.]+)=(.*)$/.exec(s);
        if (m) { a.cli[m[1]] = m[2]; } else { a.names.push(s); }
    }
    for (e = new Enumerator(named); !e.atEnd(); e.moveNext()) {
        if (!/^(system|validate|yes|noopen|raw|tool|in|serve)$/.test(e.item())) { a.bad.push("/" + e.item()); }
    }
    a.raw = named.Exists("raw");
    a.system = named.Exists("system") ? String(named.Item("system")) : "";
    a.validate = named.Exists("validate");
    a.yes = named.Exists("yes");
    a.noopen = named.Exists("noopen");
    a.tool = named.Exists("tool");
    a.inFile = named.Exists("in") ? fso.GetAbsolutePathName(String(named.Item("in"))) : "";
    a.serve = named.Exists("serve");
    if (named.Exists("in") && !a.tool) { a.bad.push("/in (needs /tool)"); }
    if (a.serve && !a.tool) { a.bad.push("/serve (needs /tool)"); }
    if (a.serve && (named.Exists("in") || a.validate)) { a.bad.push("/serve takes its requests from the standard input: no /in and no /validate"); }
    if (a.tool) {   // strict: the only way to give values is the input file; no popups
        if (named.Exists("system") || named.Exists("yes") || named.Exists("noopen") || named.Exists("raw")) { a.bad.push("/system /yes /noopen /raw are not accepted in tool mode"); }
        if (a.names.length > 0) { a.bad.push("task names are not accepted in tool mode (the tool is the scenario)"); }
        a.yes = true;
        a.noopen = true;
    }
    return a;
})();
if (ARGS.bad.length > 0) { stop("unknown or not allowed option(s): " + ARGS.bad.join(", ") + " (known: /system /validate /yes /noopen /raw /tool /in /serve)"); }

// ---------- loading content ----------
// A file defines "var <name> = ..." or a function: evaluated inside a function so that tasks do not share globals.
function loadVar(path, name) {
    return (function () {
        var X;
        eval(readText(path) + "\n;X = " + name + ";");
        return X;
    })();
}

var SCENARIO = null;
var TASK_NAMES = [];
var PROBLEMS = [];

(function () {
    var file = CONTENT_DIR + "\\scenario.js", e, all = [];
    if (!fso.FolderExists(CONTENT_DIR)) { stop("content folder not found: " + CONTENT_DIR); }
    if (ARGS.names.length > 0) { TASK_NAMES = ARGS.names; return; }
    if (fso.FileExists(file)) {
        SCENARIO = loadVar(file, "SCENARIO");
        if (!SCENARIO.TASKS || SCENARIO.TASKS.length === 0) { stop(file + ": SCENARIO.TASKS is empty"); }
        TASK_NAMES = SCENARIO.TASKS;
        return;
    }
    for (e = new Enumerator(fso.GetFolder(CONTENT_DIR).SubFolders); !e.atEnd(); e.moveNext()) { if (fso.FileExists(e.item().Path + "\\task.js")) { all.push(e.item().Name); } }
    all.sort();
    if (all.length === 0) { stop("no task folders (task.js + run.js) in " + CONTENT_DIR); }
    TASK_NAMES = all;
})();

var TASKS = [];
(function () {
    var i, name, dir, task;
    for (i = 0; i < TASK_NAMES.length; i++) {
        name = TASK_NAMES[i];
        dir = CONTENT_DIR + "\\" + name;
        if (!fso.FileExists(dir + "\\task.js") || !fso.FileExists(dir + "\\run.js")) { PROBLEMS.push("task " + name + ": task.js and run.js must exist in " + dir); continue; }
        try { task = loadVar(dir + "\\task.js", "TASK"); } catch (e) { PROBLEMS.push("task " + name + ": task.js: " + msg(e)); continue; }
        task.DIR = dir;
        if (task.ID !== name) { PROBLEMS.push("task " + name + ": TASK.ID is \"" + task.ID + "\", it must equal the folder name"); }
        TASKS.push(task);
    }
})();
if (PROBLEMS.length > 0) { stop(PROBLEMS.join("\n       ")); }

var ALL_TASKS = TASKS.slice(0), ALL_TASK_NAMES = TASK_NAMES.slice(0);   // serve mode: every request starts from the whole scenario
var REPORT_FILE = CONTENT_DIR + "\\report.js";
var REPORT_ON = fso.FileExists(REPORT_FILE) && !(SCENARIO && SCENARIO.REPORT === false);

// ---------- tool mode: contract 1 (lib\tool.js, reference\tool-mode.md) ----------
// The caller's values come from the input file, are checked against TOOL.EXPOSE (before any logon) and become the top parameter layer, "tool call".
var TOOL_BLOCK = null, TOOL_IN = null, TOOL_ENV = null, TOOL_PROBLEMS = [], TOOL_WARNINGS = [], TOOL_ALL_COUNT = 0;

// The caller asked for some tasks only (input line only=a,b): the others are dropped; the order and the parameters of the scenario stay.
function selectTasks(only) {
    var keep = [], names = [], i, j;
    if (only.length === 0) { return; }
    for (i = 0; i < TASKS.length; i++) {
        for (j = 0; j < only.length; j++) { if (TASKS[i].ID === only[j]) { keep.push(TASKS[i]); names.push(TASKS[i].ID); break; } }
    }
    TASKS = keep;
    TASK_NAMES = names;
}

// What the engine knows about a key of the caller: NAME (every task that has it) or task.NAME.
function toolParamInfo(key) {
    var r = { found: false, ambiguous: false, type: "", systemSpecific: false }, m = /^(.*)\.([^.]+)$/.exec(key), tid = m ? m[1] : "", name = m ? m[2] : key, t, q, p, type;
    for (t = 0; t < TASKS.length; t++) {
        if (tid !== "" && TASKS[t].ID !== tid) { continue; }
        for (q = 0; q < TASKS[t].PARAMS.length; q++) {
            p = TASKS[t].PARAMS[q];
            if (p.NAME !== name) { continue; }
            type = p.TYPE === "number" ? "number" : "text";
            if (r.found && r.type !== type) { r.ambiguous = true; }
            r.found = true;
            r.type = type;
            if (p.KIND === "system-specific") { r.systemSpecific = true; }
        }
    }
    return r;
}

function toolSystem() {
    var i = RFC.info;
    return i.sid === "?" ? { sid: "", client: "", user: "", host: "" } : { sid: i.sid, client: i.client, user: i.user, host: i.host };
}

if (ARGS.tool) {
    eval(readText(ENGINE_DIR + "\\lib\\tool.js"));
    TOOL_BLOCK = SCENARIO && SCENARIO.TOOL ? SCENARIO.TOOL : null;
    TOOL_ALL_COUNT = TASKS.length;
    TOOL_ENV = { kind: "rfc", locked: [], paramInfo: toolParamInfo, names: TASK_NAMES, selectable: function (name) { return ""; } };   // tasks are independent by design: any task can run alone
    if (!ARGS.serve) { toolReadCall(); }
}

// The input file of ONE tool call (ARGS.inFile) against the TOOL block, before any logon: fills TOOL_IN and TOOL_PROBLEMS, and when all is well
// makes the caller's values the top parameter layer and keeps only the tasks the caller selected. A normal tool call does this once at the start;
// serve mode once per request, so it first puts back what the previous request changed.
function toolReadCall() {
    var k, list, i;
    TOOL_PROBLEMS = [];
    TOOL_WARNINGS = [];
    if (ARGS.serve) { ARGS.cli = {}; TASKS = ALL_TASKS.slice(0); TASK_NAMES = ALL_TASK_NAMES.slice(0); }
    for (k in ARGS.cli) { if (has(ARGS.cli, k)) { TOOL_PROBLEMS.push("KEY=VALUE arguments are not accepted in tool mode: put the values into the input file"); break; } }
    if (!SCENARIO) { TOOL_PROBLEMS.push("tool mode needs content\\scenario.js with a TOOL block"); }
    TOOL_IN = TM.readInput(ARGS.inFile);
    for (i = 0; i < TOOL_IN.problems.length; i++) { TOOL_PROBLEMS.push(TOOL_IN.problems[i]); }
    list = TM.checkBlock(TOOL_BLOCK, TOOL_ENV);
    for (i = 0; i < list.length; i++) { TOOL_PROBLEMS.push(list[i]); }
    if (list.length === 0) {
        list = TM.checkValues(TOOL_BLOCK, TOOL_IN.values, TOOL_ENV);
        for (i = 0; i < list.length; i++) { TOOL_PROBLEMS.push(list[i]); }
        list = TM.checkOnly(TOOL_BLOCK, TOOL_IN.only, TOOL_ENV);
        for (i = 0; i < list.length; i++) { TOOL_PROBLEMS.push(list[i]); }
        list = TM.checkScreenshots(TOOL_BLOCK, TOOL_IN.screenshots);
        for (i = 0; i < list.length; i++) { TOOL_PROBLEMS.push(list[i]); }
    }
    if (TOOL_PROBLEMS.length === 0) { ARGS.cli = TOOL_IN.values; selectTasks(TOOL_IN.only); }
}

// The result of a finished run: one item per task, the files that matter, a preview of the datasets (the first 20 rows).
function toolFinishOk() {
    var items = [], files = [], preview = {}, st = [], i, j, T, d, rows, row, cols, cc, rr, text;
    for (i = 0; i < RUN_TASKS.length; i++) {
        T = RUN_TASKS[i];
        st.push(T.status);
        items.push({ id: T.id, title: T.title, status: T.status, text: T.found, files: [] });
        for (j = 0; j < T.datasets.length; j++) {
            d = T.datasets[j];
            if (d.file !== "") { items[i].files.push({ path: RUN_DIR + "\\datasets\\" + d.file, kind: "dataset", rows: d.count }); }
            cols = [];   // the declared columns; without a declaration the keys of the first row
            for (cc = 0; cc < d.columns.length; cc++) { cols.push(d.columns[cc].NAME); }
            if (cols.length === 0 && d.rows.length > 0) { for (cc in d.rows[0]) { if (has(d.rows[0], cc)) { cols.push(cc); } } }
            rows = [];
            for (rr = 0; rr < d.rows.length && rr < 20; rr++) {
                row = [];
                for (cc = 0; cc < cols.length; cc++) { row.push(has(d.rows[rr], cols[cc]) ? d.rows[rr][cols[cc]] : ""); }
                rows.push(row);
            }
            preview[T.id + "." + d.id] = { columns: cols, totalRows: d.count, rows: rows };
        }
    }
    files.push({ path: RUN_DIR + "\\run.json", kind: "record" });
    files.push({ path: RUN_DIR + "\\trace.log", kind: "log" });
    files.push({ path: RUN_DIR + "\\console.log", kind: "log" });
    if (REPORT_BUILT) { files.push({ path: RUN_DIR + "\\report.html", kind: "report" }); }
    text = COUNTS.OK + " OK, " + COUNTS.FINDINGS + " with findings, " + COUNTS["NOT CHECKED"] + " not checked, " + COUNTS.ERROR + " errors in " + RUN_TASKS.length + " task(s)" + (TOOL_IN.only.length > 0 ? " (selected: " + TOOL_IN.only.join(", ") + "; " + TOOL_ALL_COUNT + " in the scenario)" : "");
    return TM.finish(TM.runStatus(st), { summary: text, system: toolSystem(), items: items, files: files, preview: preview, warnings: WARNINGS.concat(TOOL_WARNINGS) });
}

// ---------- parameters ----------
// System parameters of one system: global.js, scenario.js and <task>\config.js, each "var PARAMS = {...}".
function loadSystem(sid) {
    var root = ROOT + "\\system_parameters", dir = "", note = "none", e, folders = [], i, s, file;
    if (ARGS.system !== "") {
        dir = fso.GetAbsolutePathName(ARGS.system);
        if (!fso.FolderExists(dir)) { stop("system parameters folder not found: " + dir); }
        note = "given with /system";
    } else if (fso.FolderExists(root)) {
        if (sid !== "" && fso.FolderExists(root + "\\" + sid)) { dir = root + "\\" + sid; note = "chosen for system " + sid; }
        else if (sid === "") {
            for (e = new Enumerator(fso.GetFolder(root).SubFolders); !e.atEnd(); e.moveNext()) { folders.push(e.item().Path); }
            if (folders.length === 1) { dir = folders[0]; note = "the only folder (offline)"; }
        }
    }
    s = { dir: dir, note: note, global: {}, scenario: {}, tasks: {} };
    if (dir === "") { return s; }
    if (fso.FileExists(dir + "\\global.js")) { s.global = loadVar(dir + "\\global.js", "PARAMS"); }
    if (fso.FileExists(dir + "\\scenario.js")) { s.scenario = loadVar(dir + "\\scenario.js", "PARAMS"); }
    for (i = 0; i < TASKS.length; i++) {
        file = dir + "\\" + TASKS[i].ID + "\\config.js";
        if (fso.FileExists(file)) { s.tasks[TASKS[i].ID] = loadVar(file, "PARAMS"); }
    }
    return s;
}

// The layers after the default, lowest priority first: [origin, values, task this layer is for or ""].
function layersFor(sys) {
    var out = [["scenario", SCENARIO && SCENARIO.PARAMS ? SCENARIO.PARAMS : {}, ""], ["system global.js", sys.global, ""]], i;
    for (i = 0; i < TASKS.length; i++) { if (has(sys.tasks, TASKS[i].ID)) { out.push(["system " + TASKS[i].ID + "\\config.js", sys.tasks[TASKS[i].ID], TASKS[i].ID]); } }
    out.push(["system scenario.js", sys.scenario, ""]);
    out.push([ARGS.tool ? "tool call" : "command line", ARGS.cli, ""]);
    return out;
}

// Effective parameters of one task with their origin.
function resolveParams(task, sys) {
    var layers = layersFor(sys), out = [], i, j, p, value, origin, key, v;
    for (i = 0; i < task.PARAMS.length; i++) {
        p = task.PARAMS[i];
        value = p.DEFAULT;
        origin = "default";
        for (j = 0; j < layers.length; j++) {
            if (layers[j][2] !== "" && layers[j][2] !== task.ID) { continue; }
            key = task.ID + "." + p.NAME;
            if (has(layers[j][1], key)) { v = layers[j][1][key]; } else if (has(layers[j][1], p.NAME)) { v = layers[j][1][p.NAME]; } else { continue; }
            value = v;
            origin = layers[j][0];
        }
        if (p.TYPE === "number") {
            if (isNaN(parseFloat(value))) { PROBLEMS.push(task.ID + "." + p.NAME + " must be a number, got [" + value + "] (" + origin + ")"); } else { value = parseFloat(value); }
        }
        if (String(value) === "CHANGE_ME") { PROBLEMS.push(task.ID + "." + p.NAME + " is still CHANGE_ME (" + origin + "): set it in the system parameters"); }
        out.push({ name: p.NAME, value: value, origin: origin, meaning: p.MEANING });
    }
    return out;
}

function unknownKeys(sys) {
    var layers = layersFor(sys), out = [], i, k, t, q, known;
    for (i = 0; i < layers.length; i++) {
        for (k in layers[i][1]) {
            if (!has(layers[i][1], k)) { continue; }
            known = false;
            for (t = 0; t < TASKS.length && !known; t++) {
                if (layers[i][2] !== "" && layers[i][2] !== TASKS[t].ID) { continue; }
                for (q = 0; q < TASKS[t].PARAMS.length; q++) { if (k === TASKS[t].PARAMS[q].NAME || k === TASKS[t].ID + "." + TASKS[t].PARAMS[q].NAME) { known = true; } }
            }
            if (!known) { out.push(layers[i][0] + ": " + k + " matches no parameter of the tasks in this run"); }
        }
    }
    return out;
}

// ---------- /validate: no SAP ----------
if (ARGS.validate) {
    (function () {
        var sys = loadSystem(""), i, j, t, ps, warn;
        WScript.Echo("Engine " + ENGINE_VERSION + " - validate only, nothing is run and SAP is not touched");
        if (ARGS.tool) {
            if (TOOL_PROBLEMS.length > 0) { WScript.Echo("REJECTED:\n  " + TOOL_PROBLEMS.join("\n  ")); WScript.Quit(2); }
            WScript.Echo("Tool " + TOOL_BLOCK.NAME + ", call " + TOOL_IN.callId + ": the TOOL block and the input file are valid (the values below marked [tool call] come from the caller)");
        }
        WScript.Echo("Scenario: " + (SCENARIO ? SCENARIO.NAME + " - " + SCENARIO.DESCRIPTION : "none (" + (ARGS.names.length > 0 ? "tasks named on the command line" : "every task folder runs") + ")"));
        WScript.Echo("Report: " + (REPORT_ON ? "on (" + REPORT_FILE + ")" : "off"));
        WScript.Echo("System parameters: " + sys.note + (sys.dir !== "" ? " (" + sys.dir + ")" : ""));
        for (i = 0; i < TASKS.length; i++) {
            t = TASKS[i];
            ps = resolveParams(t, sys);
            WScript.Echo("");
            WScript.Echo((i + 1) + ". " + t.ID + " - " + t.TITLE);
            WScript.Echo("    " + t.DESCRIPTION);
            for (j = 0; j < t.FUNCTION_MODULES.length; j++) { WScript.Echo("    function module " + t.FUNCTION_MODULES[j].NAME + " [" + t.FUNCTION_MODULES[j].ACCESS + "] " + t.FUNCTION_MODULES[j].PURPOSE); }
            for (j = 0; j < t.DATASETS.length; j++) { WScript.Echo("    dataset " + t.DATASETS[j].ID + (t.DATASETS[j].PRIMARY ? " (listed in the report)" : " (file only)") + ": " + t.DATASETS[j].TITLE); }
            if (ps.length === 0) { WScript.Echo("    parameters: none"); }
            else { WScript.Echo("    parameters:"); for (j = 0; j < ps.length; j++) { WScript.Echo("        " + ps[j].name + " = " + ps[j].value + "   [" + ps[j].origin + "]"); } }
        }
        warn = unknownKeys(sys);
        for (i = 0; i < warn.length; i++) { WScript.Echo("WARN: " + warn[i]); }
        if (PROBLEMS.length > 0) { WScript.Echo("\nPROBLEMS:\n  " + PROBLEMS.join("\n  ")); WScript.Quit(2); }
        WScript.Echo("\nOK: " + TASKS.length + " task(s) and their parameters are valid.");
        WScript.Quit(0);
    })();
}

// ---------- logon ----------
// Logs on and checks the logon language. Returns "" or why the session cannot be used (it is logged off then).
// English only: texts that SAP returns (titles, messages) depend on the logon language and the tool does not support others.
function logonEnglish() {
    var err = RFC.logon();
    if (err !== "") { return err; }
    say("Logged on: system " + RFC.info.sid + ", client " + RFC.info.client + ", user " + RFC.info.user + ", host " + RFC.info.host + ", language " + (RFC.info.language === "" ? "(not reported)" : RFC.info.language));
    if (RFC.info.language !== "" && RFC.info.language !== "EN" && RFC.info.language !== "E") {
        RFC.logoff();
        return "the logon language is " + RFC.info.language + ", not EN. This tool supports English only: log on again and keep the language EN. Exiting.";
    }
    return "";
}

// A call logs off at its end, except in serve mode, where the session belongs to the worker and ends with it.
function leaveSession() {
    if (!ARGS.serve) { RFC.logoff(); }
}

// A call that ends without running anything, after its run folder exists: a tool call is answered NOT RUN, a normal run ends with exit code 2.
// Returns the exit code.
function callStops(text) {
    say("ERROR: " + text);
    if (typeof TM !== "undefined" && TM.active) { return TM.finish("NOT RUN", { summary: text, problems: [text], system: toolSystem() }); }
    return 2;
}

// ---------- run ----------
// One call = everything from the run folder to the result; it returns the exit code. A normal run or a tool call logs on inside the call, makes it once
// and quits with its exit code. Serve mode (below) logs on once and makes one call per request file, in the same session: nothing a call leaves behind may
// reach the next one, so what the later code of a call reads lives in these globals and is set again at the start of every call.
var RUN_DIR = "", RUN_TASKS = [], COUNTS = {}, WARNINGS = [], REPORT_BUILT = false;

function runCall() {
    var RUN_START = new Date(), RUN_ID = "run_" + fileStamp(RUN_START), lock, problem, SYS_PARAMS, PARAMS_OF, RUN, notConfirmed = false, target;
    (function () {   // two runs started in the same second must not share a folder (a rejected tool call next to a running one)
        var n = 2, base = RUN_ID;
        while (fso.FolderExists(ROOT + "\\out\\" + RUN_ID)) { RUN_ID = base + "_" + n; n++; }
    })();
    RUN_DIR = ROOT + "\\out\\" + RUN_ID;
    PROBLEMS = [];
    RFC.trace = [];
    RFC.latest = {};
    RFC.task = "";
    ensureFolder(RUN_DIR + "\\datasets");
    startConsoleLog(RUN_DIR + "\\console.log");
    shell.CurrentDirectory = RUN_DIR;   // the SAP RFC library writes dev_rfc.log into the current folder
    say("RFC automation, engine " + ENGINE_VERSION + ", run " + RUN_ID + ", " + TASKS.length + " task(s). Output: " + RUN_DIR);

    if (ARGS.tool) {   // every call leaves a result and a ledger line, also a rejected one
        TM.begin({ kind: "rfc", version: "rfc " + ENGINE_VERSION, outDir: ROOT + "\\out", runDir: RUN_DIR, block: TOOL_BLOCK, callId: TOOL_IN.callId, inputPath: ARGS.inFile, requested: TOOL_IN.values, only: TOOL_IN.only });
        if (TOOL_PROBLEMS.length > 0) {
            say("REJECTED: " + TOOL_PROBLEMS.join("; "));
            return TM.finish("REJECTED", { summary: "rejected: " + TOOL_PROBLEMS[0], problems: TOOL_PROBLEMS });
        }
        lock = TM.lock(ROOT + "\\out");
        if (!lock.ok) { say("REJECTED: " + lock.problem); return TM.finish("REJECTED", { summary: lock.problem, problems: [lock.problem] }); }
        if (lock.warning !== "") { TOOL_WARNINGS.push(lock.warning); }
    }

    // /raw: the raw answer of every call is written right after the call (an answer can no longer be read once the same function module is called again).
    function writeRaw(c) {
        var lines, t, s, k, r, smp, row, cell;
        lines = ["call " + c.no + " | task " + (c.task === "" ? "engine" : c.task) + " | " + c.fm + " | inputs: " + c.inputs + " | " + c.result + (c.exception ? " " + c.exception : "") + (c.error ? " " + c.error : "") + " | " + c.ms + " ms"];
        if (c.ok) {
            s = c.scalars();
            for (k = 0; k < s.length; k++) { lines.push("scalar " + s[k]); }
            for (t in c.rowCounts) {
                if (!has(c.rowCounts, t)) { continue; }
                smp = c.sample(t, RAW_MAX_ROWS);
                lines.push("");
                lines.push("table " + t + ": " + c.rowCounts[t] + " row(s)" + (c.rowCounts[t] > RAW_MAX_ROWS ? ", the first " + RAW_MAX_ROWS + " are written" : ""));
                lines.push(smp.names.join("\t"));
                for (r = 0; r < smp.rows.length; r++) {
                    row = [];
                    for (cell = 0; cell < smp.rows[r].length; cell++) { row.push(tsvCell(smp.rows[r][cell])); }
                    lines.push(row.join("\t"));
                }
            }
        }
        writeUtf8(RUN_DIR + "\\raw\\" + two(c.no) + "_" + c.fm.replace(/[\/\\:*?"<>|]/g, "_") + ".txt", lines.join("\r\n") + "\r\n");
    }
    if (ARGS.raw) {
        ensureFolder(RUN_DIR + "\\raw");
        RFC.onCall = function (rec) {
            try { writeRaw(rec); } catch (e) { say("WARN: the raw data of call " + rec.no + " could not be written: " + msg(e)); }
        };
    }

    if (!ARGS.serve) {   // serve mode logged on before its first request and stays logged on
        problem = logonEnglish();
        if (problem !== "") { return callStops(problem); }
    }

    if (ARGS.tool && !TM.systemAllowed(TOOL_BLOCK, RFC.info.sid, RFC.info.client)) {   // a tool made for one system must not run on another
        leaveSession();
        return callStops("system " + RFC.info.sid + ", client " + RFC.info.client + " is not in TOOL.SYSTEMS (" + TOOL_BLOCK.SYSTEMS.join(", ") + "): nothing was run.");
    }
    if (ARGS.tool && TOOL_IN.identify) {   // the person is shown the system before anything is run
        leaveSession();
        return TM.finish("IDENTIFIED", { summary: TM.describeSystem(toolSystem()) + ". Nothing was run.", system: toolSystem() });
    }
    problem = ARGS.tool ? TM.pinProblem(TOOL_IN, toolSystem()) : "";   // a run only on the system the person confirmed
    if (problem !== "") {
        leaveSession();
        return callStops(problem);
    }

    SYS_PARAMS = loadSystem(RFC.info.sid);
    PARAMS_OF = {};
    (function () {
        var i;
        for (i = 0; i < TASKS.length; i++) { PARAMS_OF[TASKS[i].ID] = resolveParams(TASKS[i], SYS_PARAMS); }
    })();
    if (PROBLEMS.length > 0) { leaveSession(); return callStops(PROBLEMS.join("\n       ")); }
    WARNINGS = unknownKeys(SYS_PARAMS);
    if (RFC.info.language === "") { WARNINGS.push("the logon language could not be read from the connection; the tool supports English (EN) only, make sure you logged on in English"); }
    if (SYS_PARAMS.dir === "" && fso.FolderExists(ROOT + "\\system_parameters")) { WARNINGS.push("no system parameters for system " + RFC.info.sid + ": only defaults, scenario and command line values were used"); }
    (function () { var i; for (i = 0; i < WARNINGS.length; i++) { say("WARN: " + WARNINGS[i]); } })();

    if (!ARGS.yes) {
        (function () {
            var names = [], i;
            for (i = 0; i < TASKS.length; i++) { names.push(TASKS[i].ID); }
            if (shell.Popup("Run " + (SCENARIO ? "scenario " + SCENARIO.NAME : "tasks") + " (" + names.join(", ") + ")\non " + RFC.info.sid + ", client " + RFC.info.client + ", user " + RFC.info.user + "?", 300, "RFC automation", 4 + 32) !== 6) {
                notConfirmed = true;
            }
        })();
        if (notConfirmed) {
            leaveSession();
            say("Not confirmed, nothing was run.");
            return 0;
        }
    }

    // run.js of a task is called as run(engine, params). params: { NAME: value } of the task. engine: the functions below, and nothing else
    // is meant to be used by a task (a convention described in the skill, not enforced).
    function paramValues(list) {
        var p = {}, i;
        for (i = 0; i < list.length; i++) { p[list[i].name] = list[i].value; }
        return p;
    }

    // A task may call only the function modules it declares in FUNCTION_MODULES, and only with ACCESS "read" (tasks that change data are not supported yet).
    // Returns "" when the call is allowed, otherwise the reason.
    function callRefusal(task, fm) {
        var i, d;
        for (i = 0; i < task.FUNCTION_MODULES.length; i++) {
            d = task.FUNCTION_MODULES[i];
            if (d.NAME !== fm) { continue; }
            if (d.ACCESS === "read") { return ""; }
            if (d.ACCESS === "write") { return "function module " + fm + " is declared write: tasks that change data are not supported yet"; }
            return "function module " + fm + " has no valid ACCESS in the descriptor of task " + task.ID + " (read or write)";
        }
        return "function module " + fm + " is not declared in FUNCTION_MODULES of task " + task.ID + ": declare it (with ACCESS read) or do not call it";
    }

    function makeEngineApi(T, task) {
        return {
            session: { sid: RFC.info.sid, host: RFC.info.host, client: RFC.info.client, user: RFC.info.user, release: RFC.info.release },
            say: function (s) { say("[" + task.ID + "] " + s); },
            note: function (s) { T.notes.push(s); say("[" + task.ID + "] " + s); },
            call: function (label, fm, inputs, opts) {
                var why = callRefusal(task, fm);
                if (why !== "") { T.refused.push(why); throw fail(why); }
                return RFC.call(label, fm, inputs, opts);
            },
            emit: function (id, rows, meta) { emitDataset(T, task, id, rows, meta || {}); },
            result: function (status, found) {
                if (!has(STATUSES, status)) { T.status = "ERROR"; T.found = "the task set the unknown status [" + status + "]"; return; }
                T.status = status;
                T.found = found;
            }
        };
    }

    function emitDataset(T, task, id, rows, meta) {
        var decl = null, i, d;
        for (i = 0; i < task.DATASETS.length; i++) { if (task.DATASETS[i].ID === id) { decl = task.DATASETS[i]; } }
        if (decl === null) { T.notes.push("dataset " + id + " is not declared in the descriptor"); }
        d = { id: id, title: decl ? decl.TITLE : id, primary: decl ? !!decl.PRIMARY : false, columns: decl && decl.COLUMNS ? decl.COLUMNS : [], titles: meta.titles || {}, rows: rows, count: rows.length, file: "", fileNote: "", expected: undefined, examined: undefined };
        if (meta.source && meta.table) { d.expected = meta.source.count(meta.table); d.examined = rows.length; }
        if (typeof meta.expected === "number") { d.expected = meta.expected; d.examined = meta.examined; }
        T.datasets.push(d);
    }

    function finalizeTask(T) {
        var i, d, c, bad = [];
        for (i = 0; i < T.refused.length; i++) { bad.push("call refused: " + T.refused[i]); }   // also when the task caught the error
        for (i = 0; i < T.datasets.length; i++) {
            d = T.datasets[i];
            if (typeof d.expected === "number") {
                if (d.expected === d.examined) { T.verify.push(d.id + ": " + d.examined + " row(s) examined = " + d.expected + " returned by SAP"); }
                else { bad.push(d.id + ": SAP returned " + d.expected + " row(s), the task examined " + d.examined); }
            }
        }
        for (i = T.callsFrom; i <= T.callsTo; i++) {
            c = RFC.trace[i - 1];
            if (c.result === "ERROR" && (T.status === "OK" || T.status === "FINDINGS")) { bad.push("call " + c.no + " (" + c.fm + ") failed with " + c.error + " but the task reported " + T.status); }
            if (c.warns.length > 0) { T.verify.push("call " + c.no + ": " + c.warns.join("; ")); }
        }
        if (bad.length > 0) { T.status = "ERROR"; T.found = "verification failed: " + bad.join("; ") + (T.found !== "" && (T.refused.length === 0 || T.found.indexOf(T.refused[0]) < 0) ? " (task said: " + T.found + ")" : ""); }
        if (T.status === "") { T.status = "ERROR"; T.found = "the task did not report a result"; }
    }

    RUN_TASKS = [];
    (function () {
        var i, j, task, T, fn, t0;
        for (i = 0; i < TASKS.length; i++) {
            task = TASKS[i];
            T = { id: task.ID, title: task.TITLE, description: task.DESCRIPTION, verdict: task.VERDICT || "", fms: [], assumptions: task.ASSUMPTIONS || [], params: PARAMS_OF[task.ID], datasets: [], notes: [], verify: [], refused: [], status: "", found: "", callsFrom: RFC.trace.length + 1, callsTo: 0, ms: 0 };
            for (j = 0; j < task.FUNCTION_MODULES.length; j++) { T.fms.push({ name: task.FUNCTION_MODULES[j].NAME, access: task.FUNCTION_MODULES[j].ACCESS }); }
            RFC.task = task.ID;
            say("=== " + task.TITLE);
            t0 = new Date().getTime();
            try {
                fn = loadVar(task.DIR + "\\run.js", "run");
                fn(makeEngineApi(T, task), paramValues(PARAMS_OF[task.ID]));
            } catch (e) {
                T.status = "ERROR";
                T.found = "the task code stopped: " + msg(e);
            }
            T.ms = new Date().getTime() - t0;
            T.callsTo = RFC.trace.length;
            RFC.task = "";
            finalizeTask(T);
            say("=== " + task.ID + ": " + T.status + " - " + T.found);
            RUN_TASKS.push(T);
        }
    })();

    leaveSession();

    // ---------- output ----------
    COUNTS = { "OK": 0, "FINDINGS": 0, "NOT CHECKED": 0, "ERROR": 0 };
    (function () { var i; for (i = 0; i < RUN_TASKS.length; i++) { COUNTS[RUN_TASKS[i].status]++; } })();

    (function () {
        var i, j, T, d, lines, names, k, r, row, text = [], c;
        say("writing datasets, trace" + (REPORT_ON ? ", report" : "") + " and run record ...");
        for (i = 0; i < RUN_TASKS.length; i++) {
            T = RUN_TASKS[i];
            for (j = 0; j < T.datasets.length; j++) {
                d = T.datasets[j];
                names = [];
                if (d.rows.length > 0) { for (k in d.rows[0]) { if (has(d.rows[0], k)) { names.push(k); } } }
                else { for (k = 0; k < d.columns.length; k++) { names.push(d.columns[k].NAME); } }
                if (names.length === 0) { continue; }
                lines = [names.join("\t")];
                for (r = 0; r < d.rows.length && r < MAX_FILE_ROWS; r++) {
                    row = [];
                    for (k = 0; k < names.length; k++) { row.push(tsvCell(d.rows[r][names[k]])); }
                    lines.push(row.join("\t"));
                }
                d.file = T.id + "_" + d.id + ".tsv";
                if (d.rows.length > MAX_FILE_ROWS) { d.fileNote = "first " + MAX_FILE_ROWS + " of " + d.rows.length + " rows"; }
                writeUtf8(RUN_DIR + "\\datasets\\" + d.file, lines.join("\r\n") + "\r\n");
            }
        }
        text.push("RFC automation - trace of " + RUN_ID + " (engine " + ENGINE_VERSION + ")");
        text.push("system=" + RFC.info.sid + " client=" + RFC.info.client + " user=" + RFC.info.user + " host=" + RFC.info.host);
        text.push("no | task | label | function module | inputs | result | ms | tables (rows) | warnings");
        for (i = 0; i < RFC.trace.length; i++) {
            c = RFC.trace[i];
            text.push(c.no + " | " + (c.task === "" ? "engine" : c.task) + " | " + c.label + " | " + c.fm + " | " + c.inputs + " | " + c.result + (c.exception ? " " + c.exception : "") + (c.error ? " " + c.error : "") + " | " + c.ms + " | " + callCounts(c) + " | " + c.warns.join("; "));
        }
        writeUtf8(RUN_DIR + "\\trace.log", text.join("\r\n") + "\r\n");
    })();

    // The run record is plain data: the report builder and any later analysis read only this.
    RUN = {
        engine: ENGINE_VERSION,
        id: RUN_ID,
        started: stamp(RUN_START),
        finished: "",
        system: RFC.info,
        scenario: SCENARIO ? { name: SCENARIO.NAME, description: SCENARIO.DESCRIPTION || "" } : null,
        systemParameters: SYS_PARAMS.dir,
        counts: COUNTS,
        warnings: WARNINGS,
        tasks: RUN_TASKS,
        calls: []
    };
    (function () {
        var i, c;
        for (i = 0; i < RFC.trace.length; i++) {
            c = RFC.trace[i];
            RUN.calls.push({ no: c.no, task: c.task, label: c.label, fm: c.fm, inputs: c.inputs, result: c.result, exception: c.exception, error: c.error, ms: c.ms, tables: callCounts(c), warns: c.warns });
        }
    })();

    REPORT_BUILT = false;
    if (REPORT_ON) {
        try {
            writeUtf8(RUN_DIR + "\\report.html", loadVar(REPORT_FILE, "buildReport")(RUN));
            REPORT_BUILT = true;
        } catch (e) {
            WARNINGS.push("the report builder content\\report.js failed: " + msg(e) + " (the result of the run is not affected)");
            say("WARN: " + WARNINGS[WARNINGS.length - 1]);
        }
    }
    RUN.finished = stamp(new Date());

    (function () {
        var rec = { engine: RUN.engine, run: RUN.id, started: RUN.started, finished: RUN.finished, system: RUN.system, scenario: RUN.scenario, systemParameters: RUN.systemParameters, report: REPORT_BUILT ? "report.html" : "", counts: COUNTS, warnings: WARNINGS, tasks: [], calls: [] };
        var i, j, k, T, d, c, tabs, cols;
        for (i = 0; i < RUN_TASKS.length; i++) {
            T = RUN_TASKS[i];
            rec.tasks.push({ id: T.id, title: T.title, status: T.status, found: T.found, description: T.description, resultRule: T.verdict, functionModules: T.fms, assumptions: T.assumptions, notes: T.notes, verification: T.verify, parameters: [], datasets: [], calls: { from: T.callsFrom, to: T.callsTo }, ms: T.ms });
            for (j = 0; j < T.params.length; j++) { rec.tasks[i].parameters.push({ name: T.params[j].name, value: T.params[j].value, origin: T.params[j].origin }); }
            for (j = 0; j < T.datasets.length; j++) {
                d = T.datasets[j];
                cols = [];
                for (k = 0; k < d.columns.length; k++) { cols.push({ name: d.columns[k].NAME, title: d.titles[d.columns[k].NAME] || d.columns[k].TITLE, type: d.columns[k].TYPE || "", meaning: d.columns[k].MEANING || "" }); }
                rec.tasks[i].datasets.push({ id: d.id, title: d.title, rows: d.count, file: d.file === "" ? "" : "datasets/" + d.file, fileNote: d.fileNote, expectedRows: typeof d.expected === "number" ? d.expected : null, examinedRows: typeof d.examined === "number" ? d.examined : null, columns: cols });
            }
        }
        for (i = 0; i < RFC.trace.length; i++) {
            c = RFC.trace[i];
            tabs = {};
            for (j in c.rowCounts) { if (has(c.rowCounts, j)) { tabs[j] = c.rowCounts[j]; } }
            rec.calls.push({ no: c.no, task: c.task, label: c.label, functionModule: c.fm, inputs: c.inputs, result: c.result, exception: c.exception, error: c.error, ms: c.ms, tableRows: tabs, warnings: c.warns });
        }
        writeUtf8(RUN_DIR + "\\run.json", toJson(rec) + "\r\n");
    })();

    target = REPORT_BUILT ? RUN_DIR + "\\report.html" : RUN_DIR;
    say("");
    (function () { var i; for (i = 0; i < RUN_TASKS.length; i++) { say(RUN_TASKS[i].status + "  " + RUN_TASKS[i].title + " - " + RUN_TASKS[i].found); } })();
    say(REPORT_BUILT ? "Report: " + target : "Results folder: " + target);
    if (ARGS.tool) { return toolFinishOk(); }
    if (!ARGS.noopen) {
        if (shell.Popup("Finished on " + RFC.info.sid + ": " + COUNTS.OK + " OK, " + COUNTS.FINDINGS + " with findings, " + COUNTS["NOT CHECKED"] + " not checked, " + COUNTS.ERROR + " errors.\n\n" + (REPORT_BUILT ? "Open the report?" : "Open the results folder?"), 0, "RFC automation", 4 + 32) === 6) {
            shell.Run('"' + target + '"');
        }
    }
    return COUNTS.ERROR > 0 || COUNTS.FINDINGS > 0 ? 1 : 0;
}

// ---------- serve mode (tool mode only; started by the MCP server of a published tool) ----------
// The reason: an RFC logon needs the person at the SAP logon dialog, so a tool that is called many times must not log on again for every call. The worker logs
// on once, then reads call ids from its standard input, one per line. The request itself is the file in\<callId>.txt, which the server has written completely
// before it sends the id; it is answered like a tool call with /in:<file> (result.json, ledger line, RESULT line, a copy of the request as input.txt).
// The end of the standard input (the server ended, or closed it to stop the session) ends the worker, which logs off first. The server finds out about the
// system the worker is logged on to from the answer to identify=true.
function serveLoop() {
    var problem, callId;
    problem = logonEnglish();
    if (problem !== "") { stop(problem); }
    say("Ready: " + TM.describeSystem(toolSystem()) + ". Waiting for call ids on the standard input.");
    while (!WScript.StdIn.AtEndOfStream) {
        callId = WScript.StdIn.ReadLine().replace(/^\s+|\s+$/g, "");
        if (callId === "") { continue; }
        if (!/^[A-Za-z0-9_.\-]{1,64}$/.test(callId)) { say("WARN: ignored a line that is not a call id"); continue; }
        ARGS.inFile = ROOT + "\\in\\" + callId + ".txt";
        toolReadCall();
        runCall();
    }
    RFC.logoff();
    say("The standard input is closed: logged off.");
    return 0;
}
WScript.Quit(ARGS.serve ? serveLoop() : runCall());
