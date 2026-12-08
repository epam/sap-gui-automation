// runner.js - engine of the RFC automation tool (sample, engine 0.2). Same on every system; it contains no task, scenario or report.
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

var ENGINE_VERSION = "0.3";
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
    WScript.Quit(2);
}

// ---------- arguments ----------
var ARGS = (function () {
    var a = { system: "", names: [], cli: {}, validate: false, yes: false, noopen: false, raw: false, bad: [] };
    var named = WScript.Arguments.Named, unnamed = WScript.Arguments.Unnamed, i, s, m, e;
    for (i = 0; i < unnamed.length; i++) {
        s = unnamed.Item(i);
        m = /^([A-Za-z0-9_.]+)=(.*)$/.exec(s);
        if (m) { a.cli[m[1]] = m[2]; } else { a.names.push(s); }
    }
    for (e = new Enumerator(named); !e.atEnd(); e.moveNext()) {
        if (!/^(system|validate|yes|noopen|raw)$/.test(e.item())) { a.bad.push("/" + e.item()); }
    }
    a.raw = named.Exists("raw");
    a.system = named.Exists("system") ? String(named.Item("system")) : "";
    a.validate = named.Exists("validate");
    a.yes = named.Exists("yes");
    a.noopen = named.Exists("noopen");
    return a;
})();
if (ARGS.bad.length > 0) { stop("unknown option(s): " + ARGS.bad.join(", ") + " (known: /system /validate /yes /noopen /raw)"); }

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

var REPORT_FILE = CONTENT_DIR + "\\report.js";
var REPORT_ON = fso.FileExists(REPORT_FILE) && !(SCENARIO && SCENARIO.REPORT === false);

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
    out.push(["command line", ARGS.cli, ""]);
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

// ---------- run ----------
var RUN_START = new Date();
var RUN_ID = "run_" + fileStamp(RUN_START);
var RUN_DIR = ROOT + "\\out\\" + RUN_ID;
ensureFolder(RUN_DIR + "\\datasets");
startConsoleLog(RUN_DIR + "\\console.log");
shell.CurrentDirectory = RUN_DIR;   // the SAP RFC library writes dev_rfc.log into the current folder
say("RFC automation, engine " + ENGINE_VERSION + ", run " + RUN_ID + ", " + TASKS.length + " task(s). Output: " + RUN_DIR);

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

var err = RFC.logon();
if (err !== "") { stop(err); }
say("Logged on: system " + RFC.info.sid + ", client " + RFC.info.client + ", user " + RFC.info.user + ", host " + RFC.info.host + ", language " + (RFC.info.language === "" ? "(not reported)" : RFC.info.language));

// English only: texts that SAP returns (titles, messages) depend on the logon language and the tool does not support others.
if (RFC.info.language !== "" && RFC.info.language !== "EN" && RFC.info.language !== "E") {
    RFC.logoff();
    stop("the logon language is " + RFC.info.language + ", not EN. This tool supports English only: log on again and keep the language EN. Exiting.");
}

var SYS_PARAMS = loadSystem(RFC.info.sid);
var PARAMS_OF = {};
(function () {
    var i;
    for (i = 0; i < TASKS.length; i++) { PARAMS_OF[TASKS[i].ID] = resolveParams(TASKS[i], SYS_PARAMS); }
})();
if (PROBLEMS.length > 0) { RFC.logoff(); stop(PROBLEMS.join("\n       ")); }
var WARNINGS = unknownKeys(SYS_PARAMS);
if (RFC.info.language === "") { WARNINGS.push("the logon language could not be read from the connection; the tool supports English (EN) only, make sure you logged on in English"); }
if (SYS_PARAMS.dir === "" && fso.FolderExists(ROOT + "\\system_parameters")) { WARNINGS.push("no system parameters for system " + RFC.info.sid + ": only defaults, scenario and command line values were used"); }
(function () { var i; for (i = 0; i < WARNINGS.length; i++) { say("WARN: " + WARNINGS[i]); } })();

if (!ARGS.yes) {
    (function () {
        var names = [], i;
        for (i = 0; i < TASKS.length; i++) { names.push(TASKS[i].ID); }
        if (shell.Popup("Run " + (SCENARIO ? "scenario " + SCENARIO.NAME : "tasks") + " (" + names.join(", ") + ")\non " + RFC.info.sid + ", client " + RFC.info.client + ", user " + RFC.info.user + "?", 300, "RFC automation", 4 + 32) !== 6) {
            RFC.logoff();
            say("Not confirmed, nothing was run.");
            WScript.Quit(0);
        }
    })();
}

// run.js of a task is called as run(engine, params). params: { NAME: value } of the task. engine: the functions below, and nothing else
// is meant to be used by a task (a convention described in the skill, not enforced).
function paramValues(list) {
    var p = {}, i;
    for (i = 0; i < list.length; i++) { p[list[i].name] = list[i].value; }
    return p;
}

function makeEngineApi(T, task) {
    return {
        session: { sid: RFC.info.sid, host: RFC.info.host, client: RFC.info.client, user: RFC.info.user, release: RFC.info.release },
        say: function (s) { say("[" + task.ID + "] " + s); },
        note: function (s) { T.notes.push(s); say("[" + task.ID + "] " + s); },
        call: function (label, fm, inputs, opts) { return RFC.call(label, fm, inputs, opts); },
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
    if (bad.length > 0) { T.status = "ERROR"; T.found = "verification failed: " + bad.join("; ") + (T.found !== "" ? " (task said: " + T.found + ")" : ""); }
    if (T.status === "") { T.status = "ERROR"; T.found = "the task did not report a result"; }
}

var RUN_TASKS = [];
(function () {
    var i, j, task, T, fn, t0;
    for (i = 0; i < TASKS.length; i++) {
        task = TASKS[i];
        T = { id: task.ID, title: task.TITLE, description: task.DESCRIPTION, verdict: task.VERDICT || "", fms: [], assumptions: task.ASSUMPTIONS || [], params: PARAMS_OF[task.ID], datasets: [], notes: [], verify: [], status: "", found: "", callsFrom: RFC.trace.length + 1, callsTo: 0, ms: 0 };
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

RFC.logoff();

// ---------- output ----------
var COUNTS = { "OK": 0, "FINDINGS": 0, "NOT CHECKED": 0, "ERROR": 0 };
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
var RUN = {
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

var REPORT_BUILT = false;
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

(function () {
    var i, target = REPORT_BUILT ? RUN_DIR + "\\report.html" : RUN_DIR;
    say("");
    for (i = 0; i < RUN_TASKS.length; i++) { say(RUN_TASKS[i].status + "  " + RUN_TASKS[i].title + " - " + RUN_TASKS[i].found); }
    say(REPORT_BUILT ? "Report: " + target : "Results folder: " + target);
    if (!ARGS.noopen) {
        if (shell.Popup("Finished on " + RFC.info.sid + ": " + COUNTS.OK + " OK, " + COUNTS.FINDINGS + " with findings, " + COUNTS["NOT CHECKED"] + " not checked, " + COUNTS.ERROR + " errors.\n\n" + (REPORT_BUILT ? "Open the report?" : "Open the results folder?"), 0, "RFC automation", 4 + 32) === 6) {
            shell.Run('"' + target + '"');
        }
    }
    WScript.Quit(COUNTS.ERROR > 0 || COUNTS.FINDINGS > 0 ? 1 : 0);
})();
