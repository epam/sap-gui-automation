// runner.js - runs SAP GUI scripts and the scenario and collects evidence. Part of the ENGINE (same on every system of the landscape).
//
// Simplest use: double-click runner.js (or run it without arguments). Project layout: engine\, content\, system_parameters\<SID>\, out\ side by side.
// It asks "run the scenario on <system>?", runs the project's one scenario (content\scenario.js) with the system_parameters\<SID> folder of the
// SAP system you are logged on to, and offers to open the report / results folder. Everything below overrides these defaults.
//
// Usage:
//   cscript //nologo <engine>\runner.js [/content:<dir>] [/out:<dir>] [/system:<dir>] [/validate] [/strict] [name ...] [KEY=VALUE ...]
//
//   /content:<dir>  The project's content: scenario.js, report.js (optional) and one folder per step (run.js, config.js, check.js; developed on
//                   dev/sandbox, identical on every system). Default: <engine>\..\content
//   /out:<dir>      Where output\ and log\ are written (evidence contains system data); must not be inside the engine, content or system folder.
//                   Default: <engine>\..\out
//   /system:<dir>   System parameters of ONE system: global.js, scenario.js and, mirroring content\, <step>\config.js. A folder that is given but
//                   does not exist is an error. Default: <engine>\..\system_parameters\<SID> where SID is the system id of the SAP GUI session
//                   (connection 0, session 0) that is logged on. A missing folder is a WARNING (also in the pop-up), not an error: the run goes on
//                   with no system-specific values (only config.js defaults and KEY=VALUE; a check that needs a system value FAILS), and the
//                   warning says how to fix it. The values of another system are never used. With /strict it is an error. Without a SAP GUI
//                   session (/validate offline): the only folder under system_parameters\.
//   /validate       resolve and check all parameters, write the effective configs and the log, execute NOTHING against SAP.
//   /strict         a step parameter that still has its config.js default (not set by scenario or system parameters) is an error;
//                   so is any parameter or {PLACEHOLDER} whose value is still the marker CHANGE_ME.
//                   Exempt: the technical parameters and entries marked "// @fixed" in config.js (same value on every system).
//   name ...        steps whose run.js to run alone (no pre-/post-checks). Without a name: the scenario <content>\scenario.js; if there is none,
//                   every step folder.
//   KEY=VALUE       overrides a parameter for this run (highest priority).
//   /tool /in:<file>  tool mode for an AI caller (reference\tool-mode.md): no pop-ups, the values come from the input file (KEY=VALUE lines) and are
//                   checked against the TOOL block of scenario.js before anything is touched; result.json and a ledger line are written. With /validate
//                   only the input and the parameters are checked.
//
// Footprint: the runner reads and writes NO environment variables and does not depend on the current folder (its defaults are relative to
// the place of runner.js itself). Everything it hands to run.js
// goes on the command line of that one process. It writes only below /out. Windows system programs (cscript, cmd) are started by full path.
//
// For every step (<step>\run.js) the runner:
//   1. merges the parameters (see lib\checks.js for the order) and writes the result, with the origin of every value,
//      to output\...\effective_config.js (run.js gets it as /config:<file>),
//   2. starts run.js in its own hidden cscript process,
//   3. then - also when run.js failed - saves the screen it ended on (screenshot + dump),
//   4. writes everything to the log.
// A scenario step may have a pre-check and a post-check (declared in scenario.js, assertions in <step>\check.js): a pre-check judges the
// screen the previous step left, a post-check the screen this step ended on; the result goes to the log.
//
// Values from one step to a later one (the only thing that carries over besides SAP's own state): run.js of a step can write a list with
// exportValues("NAME", [..]) (template helper): the file export_NAME.txt, one value per line, in that step's output folder. scenario.js
// gives the later step { step: "b", input: { KEY: "a.NAME" } }: before b runs, the engine reads the file of the nearest earlier step a and
// passes the values to b as CONFIG.KEY (an array; b's config.js must declare KEY: []). A missing or empty export stops the scenario;
// KEY=v1,v2 on the command line replaces the input. The engine itself never iterates: a loop over the values is in b's run.js.
//
// Output (under /out):
//   output\run<timestamp>\<step>\screens\<step>_<timestamp>_final.png                         (single steps)
//   output\run<timestamp>\<step>\screen_dumps\<step>_<timestamp>_final.txt
//   output\run<timestamp>\<scenario>\sNN_<kind>_<step>\...                                  (scenario steps, same layout)
//   log\run<timestamp>.log
// Step captures made by run.js (captureScreen calls) are written to the same two folders.
// Screenshot and dump code: lib\screen_capture.js. Parameter and assertion code: lib\checks.js (both next to this file).
//
// No pop-ups, console output only under cscript - except when runner.js is started without any argument by double-click (wscript):
// then it shows one question before it touches SAP, one summary afterwards, and a message when it cannot start.
var ENGINE_VERSION = "2.13";

var fso = new ActiveXObject("Scripting.FileSystemObject");
var shell = new ActiveXObject("WScript.Shell");

var ENGINE_DIR = fso.GetParentFolderName(WScript.ScriptFullName);
var LIB_FILE = ENGINE_DIR + "\\lib\\screen_capture.js";
var CHECKS_LIB_FILE = ENGINE_DIR + "\\lib\\checks.js";

// Under wscript (double-click) WScript.Echo opens a message box, so print only under cscript.
var PRINT_TO_CONSOLE = /cscript\.exe$/i.test(WScript.FullName);

// Started by double-click: wscript without any argument. Only then pop-ups are used (the user has no console).
var INTERACTIVE = !PRINT_TO_CONSOLE && WScript.Arguments.length === 0;
var TITLE = "SAP GUI automation";

// Parameters every script has that are not "values of the system": not reported as "default used".
var TECHNICAL = { CONNECTION_INDEX: 1, SESSION_INDEX: 1, TRANSACTION: 1 };


// ---------- small helpers ----------

function two(n) {
    return (n < 10 ? "0" : "") + n;
}

// 20261104_093253 - used in folder and file names
function fileStamp(d) {
    return d.getFullYear() + two(d.getMonth() + 1) + two(d.getDate()) + "_" + two(d.getHours()) + two(d.getMinutes()) + two(d.getSeconds());
}

// 2026-11-04 09:32:53 - used in log lines
function logStamp(d) {
    return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()) + " " + two(d.getHours()) + ":" + two(d.getMinutes()) + ":" + two(d.getSeconds());
}

function ensureFolder(path) {
    if (fso.FolderExists(path)) { return; }
    var parent = fso.GetParentFolderName(path);
    if (parent !== "") { ensureFolder(parent); }
    fso.CreateFolder(path);
}

function readText(path) {
    var file = fso.OpenTextFile(path, 1);
    var text = file.AtEndOfStream ? "" : file.ReadAll();
    file.Close();
    return text;
}

function writeAscii(path, text) {
    var file = fso.CreateTextFile(path, true, false);
    file.Write(text);
    file.Close();
}


// ---------- command line and folders ----------

var KNOWN_OPTIONS = { content: 1, system: 1, out: 1, validate: 1, strict: 1, tool: 1, "in": 1 };

// KEY=VALUE, plain step names, /options.
function parseArguments() {
    var result = { scenario: "", names: [], cli: {}, cliText: [], validate: false, strict: false, tool: false, inFile: "", badOptions: [], oldScenarioArg: false };
    var unnamed = WScript.Arguments.Unnamed;
    var named = WScript.Arguments.Named;
    var i, arg, m, e;
    for (i = 0; i < unnamed.Length; i++) {
        arg = unnamed.Item(i);
        m = /^([A-Za-z0-9_]+)=(.*)$/.exec(arg);
        if (m) {
            result.cli[m[1]] = m[2];
            result.cliText.push(m[1] + "=" + m[2]);
        } else if (arg.substring(0, 9) === "scenario:") {
            result.oldScenarioArg = true;
        } else {
            result.names.push(arg);
        }
    }
    for (e = new Enumerator(named); !e.atEnd(); e.moveNext()) {
        if (!KNOWN_OPTIONS.hasOwnProperty(e.item())) { result.badOptions.push("/" + e.item()); }
    }
    result.validate = named.Exists("validate");
    result.strict = named.Exists("strict");
    result.tool = named.Exists("tool");
    result.inFile = named.Exists("in") ? fso.GetAbsolutePathName(String(named.Item("in"))) : "";
    if (named.Exists("in") && !result.tool) { result.badOptions.push("/in (needs /tool)"); }
    if (result.tool) {   // strict: the only way to give values is the input file, the folders are the project's own
        if (named.Exists("content") || named.Exists("out") || named.Exists("system") || named.Exists("strict")) { result.badOptions.push("/content /out /system /strict (not accepted in tool mode)"); }
        if (result.names.length > 0) { result.badOptions.push("step names (the tool is the scenario)"); }
        if (result.cliText.length > 0) { result.badOptions.push("KEY=VALUE arguments (put the values into the input file)"); }
    }
    return result;
}

// Folder given as /option:<dir> as an absolute path; "" if the option is missing or empty.
function folderOption(option) {
    var value = WScript.Arguments.Named.Exists(option) ? WScript.Arguments.Named.Item(option) : "";
    if (typeof value !== "string" || value === "") { return ""; }
    return fso.GetAbsolutePathName(value);
}

function isInside(path, folder) {
    var p = path.toLowerCase() + "\\";
    var f = folder.toLowerCase() + "\\";
    return p.substring(0, f.length) === f;
}

// System id, client and user of SAP GUI connection 0 / session 0; empty strings if no session is logged on.
function systemInfo() {
    var info = { sid: "", client: "", user: "" };
    try {
        var s = GetObject("SAPGUI").GetScriptingEngine.Children(0).Children(0).Info;
        info.sid = String(s.SystemName);
        info.client = String(s.Client);
        info.user = String(s.User);
    } catch (e) { }
    return info;
}

// Every open SAP GUI session: { list: [{ conn, ses, sid, client, user }], error }. error is set when SAP GUI is not running or cannot be read.
function sapSessions() {
    var r = { list: [], error: "" }, app, c, s, con, info;
    try { app = GetObject("SAPGUI").GetScriptingEngine; } catch (e) { r.error = "SAP GUI is not running, or scripting is not enabled"; return r; }
    try {
        for (c = 0; c < app.Children.Count; c++) {
            con = app.Children(c);
            for (s = 0; s < con.Children.Count; s++) {
                info = con.Children(s).Info;
                r.list.push({ conn: c, ses: s, sid: String(info.SystemName), client: String(info.Client), user: String(info.User) });
            }
        }
    } catch (e2) { r.error = "the open SAP GUI sessions cannot be read: " + e2.message; }
    return r;
}

// The safety check before anything is run in SAP: exactly one session must be open, so it is clear which system is driven. The scripts always work in the first
// session of the first connection; with several open they could run on a system the person did not mean. Returns "" when it is fine, otherwise the reason.
function sapGuiProblem() {
    var r = sapSessions(), i, names = [];
    if (r.error !== "") { return "No SAP GUI session found (" + r.error + "). Log on to the system in SAP GUI first, then start this again."; }
    if (r.list.length === 0) { return "No SAP GUI session found. Log on to the system in SAP GUI first, then start this again."; }
    if (r.list.length > 1) {
        for (i = 0; i < r.list.length; i++) { names.push(r.list[i].sid + "/" + r.list[i].client + " " + r.list[i].user + " (connection " + r.list[i].conn + ", session " + r.list[i].ses + ")"); }
        return r.list.length + " SAP GUI sessions are open: " + names.join("; ") + ". The scripts drive the first session of the first connection, so exactly one session must be open to be sure which system is used. Close the others and start this again.";
    }
    return "";
}

// System parameters folder when no /system is given: see the header. Returns { dir, problem, note, warning }.
// No matching folder is a WARNING, not an error: the run goes on without system-specific values (only config.js defaults and KEY=VALUE).
function defaultSystemParameters() {
    var root = ROOT_DIR + "\\system_parameters";
    var folders = [];
    var e, sid;
    if (fso.FolderExists(root)) {
        for (e = new Enumerator(fso.GetFolder(root).SubFolders); !e.atEnd(); e.moveNext()) { folders.push(e.item().Name); }
    }
    if (folders.length === 0) { return { dir: "", problem: "", note: "", warning: "" }; }   // the project does not use system parameters: nothing to warn about
    sid = systemInfo().sid;
    if (sid !== "") {
        if (fso.FolderExists(root + "\\" + sid)) { return { dir: root + "\\" + sid, problem: "", note: " (chosen for the logged-on system " + sid + ")", warning: "" }; }
        return { dir: "", problem: "", note: "", warning: "there is no folder system_parameters\\" + sid + " for the system you are logged on to" +
            (folders.length > 0 ? " (found: " + folders.join(", ") + ")" : "") + ", so there are NO system-specific values: only the defaults recorded in the steps' config.js are used and checks " +
            "that need a system value will FAIL. To fix it: create system_parameters\\" + sid + " (copy system_parameters\\TEMPLATE or another system's folder there and set the values) or pass /system:<dir>" };
    }
    if (folders.length === 1) { return { dir: root + "\\" + folders[0], problem: "", note: " (the only folder under system_parameters\\)", warning: "" }; }
    return { dir: "", problem: "", note: "", warning: "several system_parameters folders (" + folders.join(", ") + ") and no logged-on SAP GUI session to choose by, so no system-specific values are used. Pass /system:<dir> to choose one" };
}

// Name of the scenario for the log and the output folders: SCENARIO.NAME of scenario.js, otherwise "scenario".
function scenarioNameOf(file) {
    try {
        var sc = loadScenario(file);
        if (sc && typeof sc.NAME === "string" && sc.NAME !== "") { return sc.NAME; }
    } catch (e) { }
    return "scenario";
}

var ARGS = parseArguments();
var ROOT_DIR = fso.GetParentFolderName(ENGINE_DIR);   // the project: engine\, content\, system_parameters\, out\ side by side
var CONTENT_DIR = WScript.Arguments.Named.Exists("content") ? folderOption("content") : ROOT_DIR + "\\content";
var OUT_ROOT = WScript.Arguments.Named.Exists("out") ? folderOption("out") : ROOT_DIR + "\\out";
var ENV_CHOICE = WScript.Arguments.Named.Exists("system") ? { dir: folderOption("system"), problem: "", note: "", warning: "" } : defaultSystemParameters();
var ENV_DIR = ENV_CHOICE.dir;
var ENV_EXISTS = (ENV_DIR !== "");
var SCRIPTS_DIR = CONTENT_DIR;   // one folder per step directly under content\
var SCENARIO_FILE = CONTENT_DIR + "\\scenario.js";
var REPORT_FILE = CONTENT_DIR + "\\report.js";
var REPORT_NAME = "";   // set by runScenario from SCENARIO.REPORT
var TOTAL_STEPS = 0;
var PROBLEM_STEPS = 0;

// Without step names: the project's scenario (no scenario.js = every step folder, see below).
if (ARGS.names.length === 0 && fso.FileExists(SCENARIO_FILE)) { ARGS.scenario = scenarioNameOf(SCENARIO_FILE); }

// Usage errors are reported before anything is created (no log file exists yet).
(function () {
    var problems = [];
    if (ARGS.badOptions.length > 0) { problems.push("unknown or not allowed option(s): " + ARGS.badOptions.join(", ") + " (known: /content /out /system /validate /strict /tool /in)"); }
    if (ARGS.oldScenarioArg) { problems.push("scenario:<name> is no longer used: a project has one scenario, content\\scenario.js; run it without a name, or give step names to run steps alone"); }
    if (CONTENT_DIR === "") { problems.push("/content:<dir> needs a folder"); }
    else if (!fso.FolderExists(CONTENT_DIR)) { problems.push("content folder does not exist: " + CONTENT_DIR + " (runner.js looks for content\\ next to engine\\; otherwise pass /content:<dir>)"); }
    if (OUT_ROOT === "") { problems.push("/out:<dir> needs a folder"); }
    if (ENV_CHOICE.problem !== "") { problems.push(ENV_CHOICE.problem); }
    if (ENV_CHOICE.warning !== "" && ARGS.strict) { problems.push("/strict: " + ENV_CHOICE.warning); }
    if (WScript.Arguments.Named.Exists("system") && ENV_DIR === "") { problems.push("/system:<dir> needs a folder"); }
    if (ENV_DIR !== "" && !fso.FolderExists(ENV_DIR)) { problems.push("system parameters folder does not exist: " + ENV_DIR); }
    if (OUT_ROOT !== "") {
        if (isInside(OUT_ROOT, ENGINE_DIR)) { problems.push("/out must not be inside the engine folder: " + OUT_ROOT); }
        if (CONTENT_DIR !== "" && isInside(OUT_ROOT, CONTENT_DIR)) { problems.push("/out must not be inside the content folder: " + OUT_ROOT); }
        if (ENV_DIR !== "" && isInside(OUT_ROOT, ENV_DIR)) { problems.push("/out must not be inside the system parameters folder: " + OUT_ROOT); }
    }
    if (problems.length > 0) {
        if (PRINT_TO_CONSOLE) {
            WScript.Echo("runner.js: " + problems.join("\n           "));
            WScript.Echo("usage: cscript //nologo runner.js [/content:<dir>] [/out:<dir>] [/system:<dir>] [/validate] [/strict] [name ...] [KEY=VALUE ...]");
        } else if (INTERACTIVE) {
            shell.Popup("Cannot start:\n\n" + problems.join("\n\n"), 0, TITLE, 16);
        }
        WScript.Quit(2);
    }
})();

// Double-click: ask before anything is created or touched in SAP, and show which system and values are meant.
if (INTERACTIVE) {
    var who = systemInfo();
    var guiProblem = sapGuiProblem();
    if (guiProblem !== "") {
        shell.Popup(guiProblem, 0, TITLE, 16);
        WScript.Quit(2);
    }
    var question = "Run " + (ARGS.scenario !== "" ? "the scenario (" + ARGS.scenario + ")" : "all steps") + " now?\n\nSAP system: " + who.sid + ", client " + who.client + ", user " + who.user +
        "\nSystem parameters: " + (ENV_EXISTS ? ENV_DIR : "none") + "\nResults: " + OUT_ROOT +
        (ENV_CHOICE.warning !== "" ? "\n\nWARNING: " + ENV_CHOICE.warning : "");
    if (shell.Popup(question, 0, TITLE, 36) !== 6) { WScript.Quit(0); }   // 36 = Yes/No + question mark; 6 = Yes
}


// ---------- run folder and log ----------

var RUN_ID = "run" + fileStamp(new Date());
(function () {   // two runs started in the same second must not share a folder (a rejected tool call next to a running one)
    var n = 2, base = RUN_ID;
    while (fso.FolderExists(OUT_ROOT + "\\output\\" + RUN_ID) || fso.FileExists(OUT_ROOT + "\\log\\" + RUN_ID + ".log")) { RUN_ID = base + "_" + n; n++; }
})();
var OUT_DIR = OUT_ROOT + "\\output\\" + RUN_ID;
var TOOL_NO_SHOTS = false;   // tool mode: no screenshots (see markNoShots)
var STEP_RESULTS = [];       // what runStep returned, in order (the tool result is built from it)
var SCENARIO_ERRORS = [];    // why the scenario was not ready, when it was not
var TOOL_ONLY = [];          // tool mode: the steps the caller selected (empty = the whole scenario)
var LOG_FILE = OUT_ROOT + "\\log\\" + RUN_ID + ".log";

ensureFolder(OUT_DIR);
ensureFolder(OUT_ROOT + "\\log");

// Appends text to the log file. A write that fails (for example blocked for a moment by security software on a client machine) is retried twice after a short pause;
// if it still fails the text is dropped, because a lost log line must not stop a run. Returns true when the text was written.
function appendLog(text) {
    var attempt, file;
    for (attempt = 0; attempt < 3; attempt++) {
        file = null;
        try {
            file = fso.OpenTextFile(LOG_FILE, 8, true);
            file.Write(text);
            file.Close();
            return true;
        } catch (e) {
            try { if (file !== null) { file.Close(); } } catch (e2) { }
            WScript.Sleep(300);
        }
    }
    return false;
}

function log(message) {
    var line = logStamp(new Date()) + "  " + message;
    appendLog(line + "\r\n");
    if (PRINT_TO_CONSOLE) { WScript.Echo(line); }
}

// Several log lines in ONE file operation (open, append, close once). Used for the run summary, which is otherwise a burst of open/append/close cycles on the same file
// within a second. The lines are the same as with log().
function logMany(messages) {
    var stamp = logStamp(new Date());
    var text = [];
    var k;
    for (k = 0; k < messages.length; k++) { text.push(stamp + "  " + messages[k]); }
    appendLog(text.join("\r\n") + "\r\n");
    if (PRINT_TO_CONSOLE) { WScript.Echo(text.join("\n")); }
}


// ---------- libraries (define the globals SC and CK) ----------

if (!fso.FileExists(LIB_FILE)) {
    log("ERROR: " + LIB_FILE + " not found (the engine needs lib\\screen_capture.js next to runner.js)");
    WScript.Quit(2);
}
eval(readText(LIB_FILE));

if (!fso.FileExists(CHECKS_LIB_FILE)) {
    log("ERROR: " + CHECKS_LIB_FILE + " not found (the engine needs lib\\checks.js next to runner.js)");
    WScript.Quit(2);
}
eval(readText(CHECKS_LIB_FILE));


// ---------- parameters ----------

// config.js, scenario.js, check.js and system parameter files define "var CONFIG|SCENARIO|CHECK|PARAMS = {...};" - evaluate inside a function to get the object back.
function loadConfig(path) {
    var CONFIG;
    eval(readText(path));
    return CONFIG;
}

function loadScenario(path) {
    var SCENARIO;
    eval(readText(path));
    return SCENARIO;
}

function loadParams(path) {
    var PARAMS;
    eval(readText(path));
    return PARAMS;
}

var ENV_CACHE = {};

// Parameters of the file <system_parameters>\<SID>\<relative path>; null if the file does not exist. Throws with the file name when it is invalid.
function envParams(relative) {
    if (!ENV_EXISTS) { return null; }
    if (ENV_CACHE.hasOwnProperty(relative)) { return ENV_CACHE[relative]; }
    var file = ENV_DIR + "\\" + relative;
    var values = null;
    if (fso.FileExists(file)) {
        try {
            values = loadParams(file);
            if (values === null || typeof values !== "object") { throw new Error("it must define var PARAMS = {...};"); }
        } catch (e) {
            throw new Error(file + ": " + e.message);
        }
    }
    ENV_CACHE[relative] = values;
    return values;
}

// Layers for CK.mergeParams, lowest priority first. name = step folder; sc = scenario object (PARAMS) or null.
//   content (scenario logic):  scenario PARAMS < step params
//   system parameters:         global.js < <step>\config.js < scenario.js     (the SID folder mirrors content\)
//   then the command line.
function buildLayers(name, sc, stepParams, inputLayers) {
    var layers = [];
    var values, i;
    if (sc && sc.PARAMS) { layers.push({ source: "scenario PARAMS", values: sc.PARAMS }); }
    if (stepParams) { layers.push({ source: "step params", values: stepParams }); }
    values = envParams("global.js");
    if (values) { layers.push({ source: "system global.js", values: values }); }
    values = envParams(name + "\\config.js");
    if (values) { layers.push({ source: "system " + name + "\\config.js", values: values, declaredOnly: true }); }
    if (sc) {
        values = envParams("scenario.js");
        if (values) { layers.push({ source: "system scenario.js", values: values }); }
    }
    if (inputLayers) { for (i = 0; i < inputLayers.length; i++) { layers.push(inputLayers[i]); } }
    layers.push({ source: ARGS.tool ? "tool call" : "command line", values: ARGS.tool ? toolValuesOf(name) : ARGS.cli });
    return layers;
}

// ---------- values passed from one step to a later one ----------

var EXPORT_NAME_RE = /^[A-Za-z][A-Za-z0-9_]*$/;

// "<step>.<NAME>" -> { step, name } or null.
function parseInputRef(ref) {
    var m = /^(.+)\.([A-Za-z][A-Za-z0-9_]*)$/.exec(String(ref));
    return m ? { step: m[1], name: m[2] } : null;
}

// Index of the nearest step before index whose folder is stepName, or -1.
function producerIndex(sc, index, stepName) {
    var j;
    for (j = index - 1; j >= 0; j--) { if (sc.STEPS[j].script === stepName) { return j; } }
    return -1;
}

// Values of an export file: one per line, trimmed, empty lines dropped.
function readExport(path) {
    var lines = readText(path).split(/\r?\n/);
    var list = [];
    var i, v;
    for (i = 0; i < lines.length; i++) {
        v = CK.trim(lines[i]);
        if (v !== "") { list.push(v); }
    }
    return list;
}

// The parameter layers of step number index (0-based) that come from its scenario "input". resolve false (preflight) = the values are
// not known yet, the layer holds an empty list; true = the export files of the earlier steps are read now.
// A key given on the command line is not read (the command line wins). Returns { layers, errors }.
function inputLayersOf(sc, index, resolve) {
    var step = sc.STEPS[index];
    var result = { layers: [], errors: [] };
    var key, ref, p, j, file, list, values;
    if (!step.input) { return result; }
    for (key in step.input) {
        if (!CK.has(step.input, key)) { continue; }
        ref = step.input[key];
        p = parseInputRef(ref);
        values = {};
        if (CK.has(ARGS.cli, key) || !resolve) {
            values[key] = [];
        } else {
            j = producerIndex(sc, index, p.step);
            file = scriptDirOf(sc, j + 1, p.step) + "\\export_" + p.name + ".txt";
            if (!fso.FileExists(file)) {
                result.errors.push("input " + key + ": " + ref + " was not exported (" + file + " does not exist): step " + p.step + " did not run, was skipped, or did not call exportValues(\"" + p.name + "\", ...)");
                continue;
            }
            list = readExport(file);
            if (list.length === 0) {
                result.errors.push("input " + key + ": the export " + ref + " is empty, so there is nothing to process (check the filter of step " + p.step + ")");
                continue;
            }
            values[key] = list;
        }
        if (CK.has(ARGS.cli, key)) { continue; }
        result.layers.push({ source: "scenario input " + ref + (resolve ? "" : " (filled at run time)"), values: values });
    }
    return result;
}

// Logs the lists a step exported (files export_<NAME>.txt in its output folder).
function logExports(label, dir) {
    var files, name, list;
    if (!fso.FolderExists(dir)) { return; }
    files = new Enumerator(fso.GetFolder(dir).Files);
    for (; !files.atEnd(); files.moveNext()) {
        name = files.item().Name;
        if (/^export_[A-Za-z][A-Za-z0-9_]*\.txt$/.test(name)) {
            list = readExport(files.item().Path);
            log(label + "export " + name.substring(7, name.length - 4) + ": " + list.length + " value(s): " + list.join(", "));
        }
    }
}

// Merges config.js of <content>\<name> with the layers and writes <outDir>\effective_config.js.
// Returns the CK.mergeParams result plus { file }.
function prepareConfig(name, outDir, layers) {
    var base = loadConfig(CONTENT_DIR + "\\" + name + "\\config.js");
    var merged = CK.mergeParams(base, layers);
    ensureFolder(outDir);
    merged.file = outDir + "\\effective_config.js";
    writeAscii(merged.file, CK.effectiveConfigText(name, merged));
    return merged;
}

// Names of the config.js entries marked with "@fixed" in the comment line(s) directly above them: values that are the same
// on every system (a wildcard, a constant of the procedure), so /strict does not ask the environment for them.
function fixedKeys(path) {
    var fixed = {};
    var lines = readText(path).split("\n");
    var pending = false;
    var i, m;
    for (i = 0; i < lines.length; i++) {
        if (/^\s*\/\//.test(lines[i])) {
            if (/@fixed(\s|$)/.test(lines[i])) { pending = true; }
            continue;
        }
        m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*:/.exec(lines[i]);
        if (m && pending) { fixed[m[1]] = 1; }
        pending = false;
    }
    return fixed;
}

// Logs warnings about the parameters of one script/check (and all values in /validate mode).
// Returns an array of problems (non-empty only with /strict).
function reportParams(label, name, merged) {
    var problems = [];
    var defaulted = [];
    var fixed = fixedKeys(CONTENT_DIR + "\\" + name + "\\config.js");
    var i, key;
    for (i = 0; i < merged.unknown.length; i++) {
        log(label + "WARN: " + merged.unknown[i] + " is not declared in " + name + "\\config.js (not used by the script)");
    }
    if (ENV_EXISTS) {
        for (i = 0; i < merged.order.length; i++) {
            key = merged.order[i];
            if (merged.sources[key] === "config.js" && !TECHNICAL.hasOwnProperty(key) && !fixed.hasOwnProperty(key)) { defaulted.push(key); }
        }
        if (defaulted.length > 0) {
            log(label + (ARGS.strict ? "ERROR" : "WARN") + ": " + name + " uses the config.js default (from the dev recording), not a value of this system, for: " + defaulted.join(", "));
            if (ARGS.strict) { problems.push(name + ": no system parameter value for " + defaulted.join(", ")); }
        }
    }
    for (i = 0; i < merged.order.length; i++) {
        key = merged.order[i];
        if (String(merged.config[key]) === "CHANGE_ME") {
            log(label + (ARGS.strict ? "ERROR" : "WARN") + ": " + name + ": " + key + " is still the marker CHANGE_ME (set the real value in the system parameters)");
            if (ARGS.strict) { problems.push(name + ": " + key + " is still CHANGE_ME"); }
        }
    }
    if (ARGS.validate) {
        for (i = 0; i < merged.order.length; i++) {
            key = merged.order[i];
            log(label + "  " + key + " = " + CK.jsValue(merged.config[key]) + "   [" + merged.sources[key] + "]");
        }
    }
    return problems;
}


// ---------- helpers that work on scripts and SAP ----------

// Names of the scripts to run: the plain command-line arguments, or every folder under <content>\scripts.
function listScripts() {
    var names = ARGS.names;
    if (names.length > 0) { return names; }
    names = [];
    if (fso.FolderExists(SCRIPTS_DIR)) {
        var folders = new Enumerator(fso.GetFolder(SCRIPTS_DIR).SubFolders);
        for (; !folders.atEnd(); folders.moveNext()) {
            if (fso.FileExists(folders.item().Path + "\\run.js")) { names.push(folders.item().Name); }
        }
    }
    names.sort();
    return names;
}

function connectToSession(config) {
    var application = GetObject("SAPGUI").GetScriptingEngine;
    return application.Children(config.CONNECTION_INDEX).Children(config.SESSION_INDEX);
}

// Number of step captures run.js has written so far (dump files that are not the final one).
function countStepCaptures(dumpsDir) {
    var count = 0;
    var files = new Enumerator(fso.GetFolder(dumpsDir).Files);
    for (; !files.atEnd(); files.moveNext()) {
        var fileName = files.item().Name;
        var isDump = fileName.substring(fileName.length - 4) === ".txt";
        var isFinal = fileName.substring(fileName.length - 10) === "_final.txt";
        if (isDump && !isFinal) { count++; }
    }
    return count;
}


// ---------- one script or check ----------

// Starts run.js hidden and waits for it. label = prefix of the log lines. Returns true if it ran without a script error.
function executeScript(label, runJs, outDir, configFile) {
    // Everything run.js needs goes on its own command line (no environment variables): the effective parameters,
    // the engine lib folder (for captureScreen) and the folder for step captures.
    // run.js output (errors) is redirected to a file in the run folder (kept as evidence) so it can be put in the log.
    ensureFolder(outDir);
    var outFile = outDir + "\\run_js_output.txt";
    var systemDir = fso.GetSpecialFolder(1).Path;
    var command = '"' + systemDir + '\\cmd.exe" /c ""' + systemDir + '\\cscript.exe" //nologo "' + runJs + '" "/config:' + configFile + '" "/lib:' + ENGINE_DIR + '\\lib" "/capture:' + outDir + '" > "' + outFile + '" 2>&1"';

    log(label + "executing " + runJs);
    var started = new Date().getTime();
    var exitCode = shell.Run(command, 0, true);   // 0 = hidden window, true = wait
    var seconds = Math.round((new Date().getTime() - started) / 100) / 10;
    log(label + "run.js finished in " + seconds + "s, exit code " + exitCode);

    var ok = (exitCode === 0);
    if (fso.FileExists(outFile)) {
        var output = readText(outFile).replace(/[\r\n]+/g, " | ");
        if (output !== "") { log(label + "run.js output: " + output); }
        // cscript returns exit code 0 for an unhandled script error, so the message itself is checked too
        if (/(runtime|compilation) error/i.test(output)) {
            ok = false;
            log(label + "run.js FAILED (script error, see output above)");
        }
    }
    return ok;
}

// Optional report: a scenario with REPORT: true runs <content>\report.js once the run is over, with /out and /run.
// The script reads the log and the evidence of this run and writes its report into the run folder. A failing report
// is only logged: it never changes the result of the run.
function buildReport(name) {
    var script = REPORT_FILE;
    var outFile = OUT_DIR + "\\report_output.txt";
    var systemDir = fso.GetSpecialFolder(1).Path;
    var command = '"' + systemDir + '\\cmd.exe" /c ""' + systemDir + '\\cscript.exe" //nologo "' + script + '" "/out:' + OUT_ROOT + '" "/run:' + RUN_ID + '" > "' + outFile + '" 2>&1"';
    var exitCode = shell.Run(command, 0, true);
    var output = fso.FileExists(outFile) ? readText(outFile).replace(/[\r\n]+/g, " | ") : "";
    if (exitCode === 0 && !/(runtime|compilation) error/i.test(output)) {
        log("[report " + name + "] " + output);
    } else {
        log("[report " + name + "] WARN: the report script failed (exit code " + exitCode + "): " + output + " - the result of the run is not affected");
    }
}

// Double-click mode: one summary pop-up; Yes opens the report (or, without one, the results folder) in the default program.
function showResult(ok) {
    var report = OUT_DIR + "\\report.html";
    var hasReport = fso.FileExists(report);
    var text = (ARGS.scenario !== "" ? "The scenario (" + ARGS.scenario + ")" : "The steps") + " finished: " +
        (ok ? "everything passed." : PROBLEM_STEPS + " of " + TOTAL_STEPS + " steps need attention (details in the log).") +
        "\n\n" + (hasReport ? "Open the report?" : "Open the results folder?");
    if (shell.Popup(text, 0, TITLE, 4 + (ok ? 64 : 48)) === 6) { shell.Run('"' + (hasReport ? report : OUT_DIR) + '"'); }
}

// Tool mode without screenshots: a flag file in the capture folder; lib\screen_capture.js (also used by run.js in its own process) then saves no screenshot there.
function markNoShots(dir) {
    if (!TOOL_NO_SHOTS) { return; }
    ensureFolder(dir);
    writeAscii(dir + "\\no_screenshots.flag", "tool mode: no screenshots\r\n");
}

// Screenshot + dump of the screen the script ended on.
// Returns { ok: both saved, text: dump text ("" if none), dumpFile }.
function saveFinalCapture(label, name, config, outDir) {
    var result = { ok: true, text: "", dumpFile: "" };
    var session;
    try {
        session = connectToSession(config);
    } catch (e) {
        log(label + "ERROR: cannot connect to SAP GUI session: " + e.message);
        result.ok = false;
        return result;
    }

    var baseName = name + "_" + fileStamp(new Date()) + "_final";
    var screenshotFile = outDir + "\\screens\\" + baseName + ".png";
    var dumpFile = outDir + "\\screen_dumps\\" + baseName + ".txt";

    ensureFolder(outDir + "\\screens");
    ensureFolder(outDir + "\\screen_dumps");
    markNoShots(outDir);

    try {
        var shot = SC.screenshot(session, screenshotFile);
        if (shot.warn !== "") { log(label + "WARN: " + shot.warn); }
        log(label + (shot.file === "" ? "final screenshot skipped (tool mode: screenshots are off)" : "final screenshot saved: " + shot.file));
    } catch (e1) {
        log(label + "ERROR: final screenshot failed: " + e1.message);
        result.ok = false;
    }
    try {
        var text = SC.dumpText(session, baseName, null);
        SC.writeUtf8(dumpFile, text);
        result.text = text;
        result.dumpFile = dumpFile;
        log(label + "final screen dump saved: " + dumpFile + " (" + (text.split("\r\n").length - 1) + " lines)");
        if (/^WINDOW\t[^\t]*\/wnd\[1\]/m.test(text)) {
            log(label + "WARN: a popup (wnd[1]) is still open on the final screen; the next script may be blocked by it - close it in this script if it is read-only");
        }
    } catch (e2) {
        log(label + "ERROR: final screen dump failed: " + e2.message);
        result.ok = false;
    }
    return result;
}

// Runs the step folder <content>\<name> alone and collects its evidence (plain mode). Returns true if everything went well.
function runScript(name) {
    var label = "[" + name + "] ";
    var runJs = SCRIPTS_DIR + "\\" + name + "\\run.js";
    var configJs = SCRIPTS_DIR + "\\" + name + "\\config.js";
    if (!fso.FileExists(runJs) || !fso.FileExists(configJs)) {
        log(label + "ERROR: run.js or config.js not found in " + SCRIPTS_DIR + "\\" + name);
        return false;
    }

    var outDir = OUT_DIR + "\\" + name;
    var prep;
    try {
        prep = prepareConfig(name, outDir, buildLayers(name, null, null));
    } catch (e) {
        log(label + "ERROR: parameters: " + e.message);
        return false;
    }
    var problems = reportParams(label, name, prep);
    if (problems.length > 0) { return false; }
    if (ARGS.validate) { return true; }

    ensureFolder(outDir + "\\screens");
    ensureFolder(outDir + "\\screen_dumps");

    var scriptOk = executeScript(label, runJs, outDir, prep.file);
    logExports(label, outDir);

    var steps = countStepCaptures(outDir + "\\screen_dumps");
    if (steps > 0) { log(label + "step captures saved in " + outDir + " (" + steps + ")"); }

    var capture = saveFinalCapture(label, name, prep.config, outDir);
    return scriptOk && capture.ok;
}


// ---------- scenario ----------

function folderHasScript(name) {
    return fso.FileExists(CONTENT_DIR + "\\" + name + "\\run.js") && fso.FileExists(CONTENT_DIR + "\\" + name + "\\config.js");
}

function actionAllowed(kind, action) {
    if (action === "continue" || action === "stop") { return true; }
    return kind === "pre" && action === "skip";
}

function scriptDirOf(sc, no, script) {
    return OUT_DIR + "\\" + sc.NAME + "\\s" + two(no) + "_script_" + script;
}

function itemDirOf(sc, no, kind, n) {
    return OUT_DIR + "\\" + sc.NAME + "\\s" + two(no) + "_" + kind + n + "_screen";
}

// <step>\check.js defines var CHECK = { PRE: { label, expect: [...] }, POST: { label, expect: [...] } }; either part may be missing.
function loadCheck(path) {
    var CHECK;
    eval(readText(path));
    return CHECK;
}

// scenario.js lists the steps as { step: "<folder>", pre: "skip|stop|continue", post: "stop|continue", params, onError, input } (or just "<folder>").
// This turns every step into the internal form { script, params, onError, input, pre: [item], post: [item] }: the assertions come from
// <step>\check.js, the action on pass/fail from the scenario. Returns an array of messages (empty = ok).
function normalizeScenario(sc) {
    var errors = [];
    var steps = [];
    var parts = [["pre", "PRE"], ["post", "POST"]];
    var i, p, raw, out, chk, cfile, action, part, item, where;
    for (i = 0; i < sc.STEPS.length; i++) {
        raw = sc.STEPS[i];
        where = "step " + (i + 1);
        if (typeof raw === "string") { raw = { step: raw }; }
        if (raw === null || typeof raw !== "object" || typeof raw.step !== "string" || raw.step === "") {
            errors.push(where + ": the step folder name is missing (write { step: \"<folder>\" })");
            continue;
        }
        where += " (" + raw.step + ")";
        out = { script: raw.step, params: raw.params, onError: raw.onError, input: raw.input, pre: [], post: [] };
        chk = null;
        cfile = CONTENT_DIR + "\\" + raw.step + "\\check.js";
        if (fso.FileExists(cfile)) {
            try {
                chk = loadCheck(cfile);
            } catch (e) {
                errors.push(where + ": " + cfile + ": " + e.message);
                continue;
            }
            if (chk === null || typeof chk !== "object") { errors.push(where + ": check.js must define var CHECK = { PRE: {...}, POST: {...} };"); continue; }
        }
        for (p = 0; p < parts.length; p++) {
            action = raw[parts[p][0]];
            part = chk ? chk[parts[p][1]] : null;
            if (typeof action === "undefined") {
                if (part) { log("[scenario] WARN: " + where + ": check.js has a " + parts[p][1] + " part that scenario.js does not use (add " + parts[p][0] + ": \"...\" to the step)"); }
                continue;
            }
            if (typeof action !== "string" || !actionAllowed(parts[p][0], action)) {
                errors.push(where + ": " + parts[p][0] + " \"" + action + "\" is not allowed (" + (parts[p][0] === "pre" ? "skip, stop, continue" : "stop, continue") + ")");
                continue;
            }
            if (!part || typeof part !== "object") { errors.push(where + ": " + parts[p][0] + " is given but " + raw.step + "\\check.js has no " + parts[p][1] + " part"); continue; }
            item = { label: part.label || (raw.step + " " + parts[p][0] + "-check"), expect: part.expect };
            if (parts[p][0] === "pre") {
                if (action === "skip") { item.onPass = "skip"; }
                if (action === "stop") { item.onFail = "stop"; }
            } else {
                item.onFail = action;
            }
            out[parts[p][0]].push(item);
        }
        steps.push(out);
    }
    sc.STEPS = steps;
    return errors;
}

// input: { KEY: "<earlier step>.<NAME>" } - the earlier step must exist before this one and must call exportValues("NAME", ...).
function validateInput(errors, sc, index, where) {
    var input = sc.STEPS[index].input;
    var key, p, j, runJs;
    if (input === null || typeof input !== "object" || CK.isArray(input)) {
        errors.push(where + ": input must be an object { KEY: \"<step>.<NAME>\" }");
        return;
    }
    for (key in input) {
        if (!CK.has(input, key)) { continue; }
        p = parseInputRef(input[key]);
        if (!EXPORT_NAME_RE.test(key) || p === null) {
            errors.push(where + ": input " + key + ": write { KEY: \"<step>.<NAME>\" } (KEY and NAME start with a letter: letters, digits, _)");
            continue;
        }
        j = producerIndex(sc, index, p.step);
        if (j < 0) {
            errors.push(where + ": input " + key + ": step " + p.step + " must be an earlier step of this scenario");
            continue;
        }
        runJs = CONTENT_DIR + "\\" + p.step + "\\run.js";
        if (fso.FileExists(runJs) && !new RegExp("exportValues\\(\\s*[\"']" + p.name + "[\"']").test(readText(runJs))) {
            errors.push(where + ": input " + key + ": " + p.step + "\\run.js does not call exportValues(\"" + p.name + "\", ...)");
        }
    }
}

// Structure of the scenario file after normalizing, without touching SAP. Returns an array of messages (empty = valid).
function validateScenario(sc) {
    var errors = [];
    var kinds = ["pre", "post"];
    var i, j, k, step, list, item, where, problem, a;
    if (typeof sc.REPORT !== "undefined" && (sc.REPORT !== true || !fso.FileExists(REPORT_FILE))) {
        errors.push("REPORT must be true and the report builder content\\report.js must exist in " + CONTENT_DIR);
    }
    for (i = 0; i < sc.STEPS.length; i++) {
        step = sc.STEPS[i];
        where = "step " + (i + 1);
        if (!folderHasScript(step.script)) {
            errors.push(where + ": step folder " + step.script + " (run.js + config.js) not found in " + CONTENT_DIR);
        }
        if (typeof step.input !== "undefined") { validateInput(errors, sc, i, where + " " + step.script); }
        for (k = 0; k < kinds.length; k++) {
            list = step[kinds[k]];
            for (j = 0; j < list.length; j++) {
                item = list[j];
                problem = where + " " + step.script + " " + kinds[k] + "-check: ";
                a = CK.validateExpect(item.expect);
                if (a !== "") { errors.push(problem + a); }
            }
        }
    }
    return errors;
}

// Resolves the parameters of every step of the scenario before anything is executed:
// writes the effective configs, reports defaults/unknown keys, and verifies that every {PLACEHOLDER} used in an
// expectation has a value. Returns an array of messages (empty = ready to run).
function preflightScenario(sc) {
    var errors = [];
    var kinds = ["pre", "post"];
    var s, k, j, step, list, item, no, tag, sp, lookup, names, i, miss, label, problems, base, key;
    for (s = 0; s < sc.STEPS.length; s++) {
        step = sc.STEPS[s];
        no = s + 1;
        tag = "[" + sc.NAME + " #" + no + " " + step.script + "] ";
        try {
            if (step.input) {
                base = loadConfig(CONTENT_DIR + "\\" + step.script + "\\config.js");
                for (key in step.input) {
                    if (CK.has(step.input, key) && !CK.isArray(base[key])) {
                        errors.push("step " + no + ": input " + key + ": declare " + key + ": [] (a list) in " + step.script + "\\config.js");
                    }
                }
            }
            sp = prepareConfig(step.script, scriptDirOf(sc, no, step.script), buildLayers(step.script, sc, step.params, inputLayersOf(sc, s, false).layers));
        } catch (e) {
            errors.push("step " + no + ": parameters of " + step.script + ": " + e.message);
            continue;
        }
        problems = reportParams(tag, step.script, sp);
        for (i = 0; i < problems.length; i++) { errors.push("step " + no + ": " + problems[i]); }
        lookup = sp.lookup;

        for (k = 0; k < kinds.length; k++) {
            list = step[kinds[k]];
            for (j = 0; j < list.length; j++) {
                item = list[j];
                label = "step " + no + " " + step.script + " " + kinds[k] + "-check" + (item.label ? " \"" + item.label + "\"" : "");
                names = CK.expectPlaceholders(item.expect);
                miss = [];
                for (i = 0; i < names.length; i++) {
                    if (!lookup.hasOwnProperty(names[i]) && !SESSION_PLACEHOLDERS.hasOwnProperty(names[i])) { miss.push("{" + names[i] + "}"); }
                    else if (String(lookup[names[i]]) === "CHANGE_ME") {
                        log(tag + "  " + (ARGS.strict ? "ERROR" : "WARN") + ": {" + names[i] + "} is still the marker CHANGE_ME: the expectation proves nothing until the system parameters have the real value");
                        if (ARGS.strict) { errors.push(label + ": {" + names[i] + "} is still CHANGE_ME"); }
                    }
                }
                if (miss.length > 0) {
                    if (ENV_EXISTS || ENV_CHOICE.warning === "") {
                        errors.push(label + ": expectation uses " + miss.join(", ") + " but no value is defined (declare it, with its default, in the step's config.js; or give it in the system parameters)");
                    } else {
                        log(tag + "  WARN: " + label + ": expectation uses " + miss.join(", ") + " but there are no system parameters, so this check will FAIL");
                    }
                }
            }
        }
    }
    return errors;
}

// Placeholders that come from the live session: they are read from the SESSION INFO section of the dump being judged, so a check can
// use {SYSTEM_ID}, {CLIENT}, {USER}, {LANGUAGE}, {SERVER} without any parameter. A value of the same name in config.js, the scenario or the
// system parameters wins.
var SESSION_PLACEHOLDERS = { SYSTEM_ID: "SystemName", CLIENT: "Client", USER: "User", LANGUAGE: "Language", SERVER: "ApplicationServer" };

function sessionValues(dumpText) {
    var values = {};
    var lines = dumpText.split(/\r?\n/);
    var inSection = false;
    var i, parts, key;
    for (i = 0; i < lines.length; i++) {
        if (lines[i].substring(0, 4) === "=== ") { inSection = (lines[i].indexOf("=== SESSION INFO") === 0); continue; }
        if (!inSection) { continue; }
        parts = lines[i].split("\t");
        if (parts.length < 2) { continue; }
        for (key in SESSION_PLACEHOLDERS) {
            if (SESSION_PLACEHOLDERS.hasOwnProperty(key) && SESSION_PLACEHOLDERS[key] === parts[0]) { values[key] = parts[1]; }
        }
    }
    return values;
}

// Evaluates the assertions of one check and logs every assertion. Returns { pass, values }.
function evaluateAndLog(tag, item, dumpText, lookup, evidence) {
    var ev = CK.evaluate(dumpText, item.expect, CK.overlay(sessionValues(dumpText), lookup));
    var i, r;
    for (i = 0; i < ev.results.length; i++) {
        r = ev.results[i];
        log(tag + "      " + (r.ok ? "PASS" : "FAIL") + "  " + r.desc + ": " + r.detail);
    }
    log(tag + "      evidence: " + evidence);
    var values = [];
    var fails = [];
    for (i = 0; i < ev.results.length; i++) {
        if (ev.results[i].value) { values.push(ev.results[i].value); }
        if (!ev.results[i].ok) { fails.push(ev.results[i].desc + ": " + ev.results[i].detail); }
    }
    return { pass: ev.pass, values: values, fails: fails };
}

// Runs one pre-check or post-check. A post-check judges the screen the step ended on; a pre-check the screen the previous step left
// (dumped now, before the step runs). Returns { pass, action, label, values }.
//   kind "pre" | "post"; stepInfo = { no, script, params, prep, finalText, finalFile }
function runCheckItem(kind, n, item, sc, stepInfo) {
    var label = item.label;
    var tag = "[" + sc.NAME + " #" + stepInfo.no + " " + stepInfo.script + "] " + (kind === "pre" ? "PRE " : "POST") + " \"" + label + "\" ";
    var lookup = stepInfo.prep.lookup;
    var dumpText = "";
    var evidence = "";
    var pass = false;
    var values = [];
    var fails = [];
    var failAction = item.onFail || (kind === "pre" ? "continue" : "stop");

    if (kind === "post") {
        dumpText = stepInfo.finalText;
        evidence = stepInfo.finalFile;
    } else {
        var now = saveFinalCapture(tag, "screen", stepInfo.prep.config, itemDirOf(sc, stepInfo.no, kind, n));
        dumpText = now.text;
        evidence = now.dumpFile;
    }

    if (dumpText === "") {
        log(tag + "FAIL (no screen dump available)");
        fails.push("no screen dump available");
    } else {
        var ev = evaluateAndLog(tag, item, dumpText, lookup, evidence);
        pass = ev.pass;
        values = ev.values;
        fails = ev.fails;
        log(tag + (pass ? "PASS" : "FAIL") + (values.length ? " (" + values.join(", ") + ")" : ""));
    }

    var action = pass ? (item.onPass || "continue") : failAction;
    if (action !== "continue") { log(tag + "action: " + action); }
    return { pass: pass, action: action, label: label, values: values, fails: fails };
}

// Runs one step of the scenario. Returns { ok, stop, row } (row = summary text).
function runStep(sc, step, index) {
    var no = index + 1;
    var tag = "[" + sc.NAME + " #" + no + " " + step.script + "] ";
    var scriptDir = scriptDirOf(sc, no, step.script);
    var preText = [];
    var postText = [];
    var ok = true;
    var stop = false;
    var skip = false;
    var prep;
    var i, res, list;
    var status = "OK";      // for the tool result: OK, FINDINGS, ERROR or EVIDENCE (no check)
    var text = "";
    var postFail = [];
    var postPass = [];

    try {
        var inputs = inputLayersOf(sc, index, true);
        if (inputs.errors.length > 0) {
            for (i = 0; i < inputs.errors.length; i++) { log(tag + "ERROR: " + inputs.errors[i]); }
            return { ok: false, stop: true, row: "step " + no + " " + step.script + " | input: ERROR", no: no, script: step.script, status: "ERROR", text: "input: " + inputs.errors.join("; ") };
        }
        prep = prepareConfig(step.script, scriptDir, buildLayers(step.script, sc, step.params, inputs.layers));
    } catch (e) {
        log(tag + "ERROR: parameters: " + e.message);
        return { ok: false, stop: true, row: "step " + no + " " + step.script + " | parameters: ERROR", no: no, script: step.script, status: "ERROR", text: "parameters: " + e.message };
    }
    var stepInfo = { no: no, script: step.script, params: step.params, prep: prep, finalText: "", finalFile: "" };

    list = step.pre || [];
    for (i = 0; i < list.length && !skip && !stop; i++) {
        res = runCheckItem("pre", i + 1, list[i], sc, stepInfo);
        preText.push((res.pass ? "PASS" : "FAIL") + (res.action !== "continue" ? "->" + res.action : ""));
        if (res.action === "skip") { skip = true; }
        if (res.action === "stop") {
            stop = true;
            ok = false;
            status = "FINDINGS";
            text = "a pre-check failed, the step was not run: " + res.label + (res.fails.length > 0 ? " (" + res.fails.join("; ") + ")" : "");
        }
    }

    var runText = "not run";
    if (skip) {
        runText = "SKIPPED";
        text = "skipped by a pre-check: nothing to do";
        log(tag + "step skipped by a pre-check (script and post-checks not run)");
    } else if (!stop) {
        ensureFolder(scriptDir + "\\screens");
        ensureFolder(scriptDir + "\\screen_dumps");
        markNoShots(scriptDir);
        var scriptOk = executeScript(tag, SCRIPTS_DIR + "\\" + step.script + "\\run.js", scriptDir, prep.file);
        logExports(tag, scriptDir);
        var steps = countStepCaptures(scriptDir + "\\screen_dumps");
        if (steps > 0) { log(tag + "step captures saved in " + scriptDir + " (" + steps + ")"); }
        var capture = saveFinalCapture(tag, step.script, prep.config, scriptDir);
        stepInfo.finalText = capture.text;
        stepInfo.finalFile = capture.dumpFile;

        if (!scriptOk) {
            runText = "FAILED";
            ok = false;
            status = "ERROR";
            text = "the script failed (see run_js_output.txt in the step folder and the log)";
            if (step.onError !== "continue") { stop = true; }
            log(tag + "script failed; post-checks not run" + (stop ? "; scenario stops" : ""));
        } else {
            runText = "OK";
            list = step.post || [];
            for (i = 0; i < list.length && !stop; i++) {
                res = runCheckItem("post", i + 1, list[i], sc, stepInfo);
                postText.push("\"" + res.label + "\" " + (res.pass ? "PASS" : "FAIL") + (res.values.length ? " (" + res.values.join(", ") + ")" : ""));
                if (!res.pass) { ok = false; postFail.push(res.label + ": " + (res.fails.length > 0 ? res.fails.join("; ") : "failed")); }
                else { postPass.push(res.label + (res.values.length ? " (" + res.values.join(", ") + ")" : "")); }
                if (res.action === "stop") { stop = true; ok = false; }
            }
            if (postFail.length > 0) { status = "FINDINGS"; text = "check failed - " + postFail.join(" | "); }
            else if (postPass.length > 0) { text = "check passed - " + postPass.join(" | "); }
            else { status = "EVIDENCE"; text = "no check: the screen dump is the evidence"; }
        }
    }

    return {
        ok: ok,
        stop: stop,
        row: "step " + no + " " + step.script + " | pre: " + (preText.length ? preText.join(" ") : "-") + " | run: " + runText + " | post: " + (postText.length ? postText.join(" ") : "-"),
        no: no,
        script: step.script,
        status: status,
        text: text
    };
}

// Runs <content>\scenario.js. Returns true if no step failed and no post-check failed.
function runScenario() {
    var scenarioName = ARGS.scenario;
    var label = "[" + scenarioName + "] ";
    var i;
    var sc;
    var errors;
    try {
        sc = loadScenario(SCENARIO_FILE);
    } catch (e) {
        log(label + "ERROR: cannot read " + SCENARIO_FILE + ": " + e.message);
        return false;
    }
    if (sc === null || typeof sc !== "object") {
        errors = ["the file must define var SCENARIO = {...};"];
    } else if (!CK.isArray(sc.STEPS) || sc.STEPS.length === 0) {
        errors = ["STEPS must be a non-empty array"];
    } else {
        errors = normalizeScenario(sc);
        if (errors.length === 0 && TOOL_ONLY.length > 0) { selectSteps(sc); }   // tool mode: only the steps the caller selected
        if (errors.length === 0) { errors = validateScenario(sc); }
        if (errors.length === 0) {
            sc.NAME = scenarioName;
            try {
                errors = preflightScenario(sc);
            } catch (e3) {
                errors = ["parameters: " + e3.message];
            }
        }
    }
    if (errors.length > 0) {
        log(label + "ERROR: scenario is not ready, nothing was executed:");
        for (i = 0; i < errors.length; i++) { log(label + "  - " + errors[i]); }
        SCENARIO_ERRORS = errors;
        return false;
    }
    if (ARGS.validate) {
        log(label + "VALIDATE: scenario structure and parameters are OK (" + sc.STEPS.length + " steps); nothing was executed");
        return true;
    }

    if (sc.REPORT === true) { REPORT_NAME = "report"; }
    TOTAL_STEPS = sc.STEPS.length;
    log(label + "scenario started" + (sc.DESCRIPTION ? ": " + sc.DESCRIPTION : "") + " (" + sc.STEPS.length + " steps)");
    var summary = [];
    var allOk = true;
    var s, r;
    for (s = 0; s < sc.STEPS.length; s++) {
        r = runStep(sc, sc.STEPS[s], s);
        STEP_RESULTS.push(r);
        summary.push(r.row);
        if (!r.ok) { allOk = false; PROBLEM_STEPS++; }
        if (r.stop) {
            if (s < sc.STEPS.length - 1) { log(label + "scenario stopped after step " + (s + 1) + "; remaining steps not run"); }
            allOk = false;
            break;
        }
    }

    var endLines = [label + "summary:"];
    for (s = 0; s < summary.length; s++) { endLines.push(label + "  " + summary[s]); }
    endLines.push(label + "scenario " + (allOk ? "OK" : "FAILED"));
    logMany(endLines);
    return allOk;
}

// ---------- tool mode: contract 1 (lib\tool.js, reference\tool-mode.md) ----------
// The caller's values come from the input file, are checked against TOOL.EXPOSE before anything is touched, and become the top parameter layer ("tool call").

var TOOL_BLOCK = null, TOOL_IN = null, TOOL_ENV = null, TOOL_PROBLEMS = [], TOOL_WARNINGS = [], TOOL_STEP_NAMES = [], TOOL_STEP_DEFS = [];
var TOOL_SYSTEM = { sid: "", client: "", user: "", host: "" };

// A step can be run alone only when nothing ties it to its neighbours. Returns "" or the reason.
//   input: it takes a list that an earlier step exported;  pre: a pre-check judges the screen the PREVIOUS step left;
//   an empty TRANSACTION: it continues on the screen the previous step left.
function toolSelectable(name) {
    var i, def, base;
    for (i = 0; i < TOOL_STEP_DEFS.length; i++) {
        def = TOOL_STEP_DEFS[i];
        if (def.name !== name) { continue; }
        if (def.input) { return "it takes a list that an earlier step exported (input)"; }
        if (def.pre) { return "it has a pre-check, which judges the screen the previous step left"; }
        try { base = loadConfig(CONTENT_DIR + "\\" + name + "\\config.js"); } catch (e) { return "its config.js cannot be read"; }
        if (CK.has(base, "TRANSACTION") && String(base.TRANSACTION) === "") { return "it continues on the screen the previous step left (empty TRANSACTION)"; }
    }
    return "";
}

// The caller asked for some steps only (input line only=a,b): the others are dropped; the order, the checks and the parameters of the scenario stay.
function selectSteps(sc) {
    var keep = [], i, j;
    for (i = 0; i < sc.STEPS.length; i++) {
        for (j = 0; j < TOOL_ONLY.length; j++) { if (sc.STEPS[i].script === TOOL_ONLY[j]) { keep.push(sc.STEPS[i]); break; } }
    }
    sc.STEPS = keep;
}

function addAll(to, from) {
    var i;
    for (i = 0; i < from.length; i++) { to.push(from[i]); }
}

// A key that the system parameters set belongs to the system: the caller may not set it.
function toolSystemKey(step, key) {
    var files = ["global.js", step + "\\config.js", "scenario.js"], i, v;
    for (i = 0; i < files.length; i++) {
        try { v = envParams(files[i]); } catch (e) { v = null; }
        if (v && CK.has(v, key)) { return true; }
    }
    return false;
}

// What the engine knows about a key of the caller: a parameter of the config.js of the steps of the scenario.
// NAME reaches every step that has it; <step>.NAME reaches that step only.
function toolParamInfo(key) {
    var r = { found: false, ambiguous: false, type: "", systemSpecific: false }, i, base, sample, type, dot = key.lastIndexOf("."), only = dot < 0 ? "" : key.substring(0, dot), name = key.substring(dot + 1);
    for (i = 0; i < TOOL_STEP_NAMES.length; i++) {
        if (only !== "" && TOOL_STEP_NAMES[i] !== only) { continue; }
        try { base = loadConfig(CONTENT_DIR + "\\" + TOOL_STEP_NAMES[i] + "\\config.js"); } catch (e) { continue; }
        if (!CK.has(base, name)) { continue; }
        sample = base[name];
        type = CK.isArray(sample) ? "list" : (typeof sample === "number" ? "number" : "text");
        if (r.found && r.type !== type) { r.ambiguous = true; }
        r.found = true;
        r.type = type;
        if (String(sample) === "CHANGE_ME" || toolSystemKey(TOOL_STEP_NAMES[i], name)) { r.systemSpecific = true; }
    }
    return r;
}

// The caller's values for one step: NAME for every step, <step>.NAME for that step only (written to the step as NAME).
function toolValuesOf(step) {
    var values = {}, key, dot;
    for (key in ARGS.cli) {
        if (!CK.has(ARGS.cli, key)) { continue; }
        dot = key.lastIndexOf(".");
        if (dot < 0) { values[key] = ARGS.cli[key]; }
        else if (key.substring(0, dot) === step) { values[key.substring(dot + 1)] = ARGS.cli[key]; }
    }
    return values;
}

function toolReject(status, problems) {
    log("[tool] " + status + ": " + problems.join("; "));
    WScript.Quit(TM.finish(status, { summary: status === "REJECTED" ? "rejected: " + problems[0] : problems[0], problems: problems, system: TOOL_SYSTEM }));
}

// Validation of the call, the lock and the system check. Quits with the result when the call is not accepted.
function toolStart() {
    var sc = null, i, list, who, lock, shown = [], k, guiProblem, pinProblem;
    if (fso.FileExists(SCENARIO_FILE)) {
        try { sc = loadScenario(SCENARIO_FILE); } catch (e) { TOOL_PROBLEMS.push("content\\scenario.js: " + e.message); }
    } else {
        TOOL_PROBLEMS.push("tool mode needs content\\scenario.js with a TOOL block");
    }
    if (sc && typeof sc === "object") {
        TOOL_BLOCK = sc.TOOL ? sc.TOOL : null;
        if (CK.isArray(sc.STEPS)) {
            for (i = 0; i < sc.STEPS.length; i++) {
                TOOL_STEP_NAMES.push(typeof sc.STEPS[i] === "string" ? sc.STEPS[i] : (sc.STEPS[i] && typeof sc.STEPS[i].step === "string" ? sc.STEPS[i].step : ""));
                TOOL_STEP_DEFS.push({ name: TOOL_STEP_NAMES[i], input: typeof sc.STEPS[i] === "object" && sc.STEPS[i] !== null && typeof sc.STEPS[i].input !== "undefined", pre: typeof sc.STEPS[i] === "object" && sc.STEPS[i] !== null && typeof sc.STEPS[i].pre !== "undefined" });
            }
        }
    }
    TOOL_ENV = { kind: "gui", locked: ["CONNECTION_INDEX", "SESSION_INDEX", "TRANSACTION"], paramInfo: toolParamInfo, names: TOOL_STEP_NAMES, selectable: toolSelectable };
    TOOL_IN = TM.readInput(ARGS.inFile);
    addAll(TOOL_PROBLEMS, TOOL_IN.problems);
    list = TM.checkBlock(TOOL_BLOCK, TOOL_ENV);
    addAll(TOOL_PROBLEMS, list);
    if (list.length === 0) {
        addAll(TOOL_PROBLEMS, TM.checkValues(TOOL_BLOCK, TOOL_IN.values, TOOL_ENV));
        addAll(TOOL_PROBLEMS, TM.checkOnly(TOOL_BLOCK, TOOL_IN.only, TOOL_ENV));
    }
    if (TOOL_PROBLEMS.length === 0) { ARGS.cli = TOOL_IN.values; TOOL_ONLY = TOOL_IN.only; }

    if (ARGS.validate) {   // a dry check: no result, no ledger line, no lock, no SAP
        if (TOOL_PROBLEMS.length > 0) { log("[tool] REJECTED: " + TOOL_PROBLEMS.join("; ")); WScript.Quit(2); }
        log("[tool] " + TOOL_BLOCK.NAME + ", call " + TOOL_IN.callId + ": the TOOL block and the input file are valid (the values marked [tool call] below come from the caller)");
        return;
    }
    TM.begin({ kind: "gui", version: "gui " + ENGINE_VERSION, outDir: OUT_ROOT, runDir: OUT_DIR, block: TOOL_BLOCK, callId: TOOL_IN.callId, inputPath: ARGS.inFile, requested: TOOL_IN.values, only: TOOL_IN.only });
    if (TOOL_PROBLEMS.length > 0) { toolReject("REJECTED", TOOL_PROBLEMS); }
    lock = TM.lock(OUT_ROOT);
    if (!lock.ok) { toolReject("REJECTED", [lock.problem]); }
    if (lock.warning !== "") { TOOL_WARNINGS.push(lock.warning); }
    guiProblem = sapGuiProblem();
    if (guiProblem !== "") { toolReject("NOT RUN", [guiProblem]); }
    who = systemInfo();
    TOOL_SYSTEM = { sid: who.sid, client: who.client, user: who.user, host: "" };
    if (!TM.systemAllowed(TOOL_BLOCK, who.sid, who.client)) {
        toolReject("NOT RUN", ["system " + who.sid + ", client " + who.client + " is not in TOOL.SYSTEMS (" + TOOL_BLOCK.SYSTEMS.join(", ") + "): nothing was run."]);
    }
    if (TOOL_IN.identify) { WScript.Quit(TM.finish("IDENTIFIED", { summary: TM.describeSystem(TOOL_SYSTEM) + ". Nothing was run.", system: TOOL_SYSTEM })); }
    pinProblem = TM.pinProblem(TOOL_IN, TOOL_SYSTEM);   // a run only on the system the person confirmed
    if (pinProblem !== "") { toolReject("NOT RUN", [pinProblem]); }
    TOOL_NO_SHOTS = TOOL_BLOCK.SCREENSHOTS !== true;
    for (k in TOOL_IN.values) { if (CK.has(TOOL_IN.values, k)) { shown.push(k + "=" + TOOL_IN.values[k]); } }
    log("[tool] " + TOOL_BLOCK.NAME + ", call " + TOOL_IN.callId + " on " + who.sid + "/" + who.client + " as " + who.user + "; values from the caller: " + (shown.length > 0 ? shown.join(", ") : "none") + "; screenshots " + (TOOL_NO_SHOTS ? "off" : "on"));
}

// The files of one step folder that matter, with their kind.
function toolFiles(dir, out) {
    var e, name, path, kind;
    if (!fso.FolderExists(dir)) { return; }
    for (e = new Enumerator(fso.GetFolder(dir).Files); !e.atEnd(); e.moveNext()) {
        name = e.item().Name;
        path = e.item().Path;
        kind = "";
        if (/\.(png|bmp)$/i.test(name)) { kind = "screenshot"; }
        else if (/\.txt$/i.test(name) && /\\screen_dumps\\/i.test(path)) { kind = "dump"; }
        else if (/^export_.*\.txt$/i.test(name)) { kind = "dataset"; }
        else if (name === "effective_config.js") { kind = "record"; }
        else if (name === "run_js_output.txt") { kind = "log"; }
        if (kind !== "") { out.push({ path: path, kind: kind }); }
    }
    for (e = new Enumerator(fso.GetFolder(dir).SubFolders); !e.atEnd(); e.moveNext()) { toolFiles(e.item().Path, out); }
}

// The result of a finished run: one item per step that ran, with its files.
function toolFinish() {
    var items = [], st = [], files = [], warnings = [], i, r, list, e, prefix, scDir, text, count = { OK: 0, FINDINGS: 0, ERROR: 0, EVIDENCE: 0 }, problems;
    if (STEP_RESULTS.length === 0) {
        problems = SCENARIO_ERRORS.length > 0 ? SCENARIO_ERRORS : ["no step ran"];
        return TM.finish("NOT RUN", { summary: problems[0], problems: problems, system: TOOL_SYSTEM });
    }
    scDir = OUT_DIR + "\\" + ARGS.scenario;
    for (i = 0; i < STEP_RESULTS.length; i++) {
        r = STEP_RESULTS[i];
        prefix = "s" + two(r.no) + "_";
        list = [];
        if (fso.FolderExists(scDir)) {
            for (e = new Enumerator(fso.GetFolder(scDir).SubFolders); !e.atEnd(); e.moveNext()) {
                if (e.item().Name.substring(0, prefix.length) === prefix) { toolFiles(e.item().Path, list); }
            }
        }
        items.push({ id: r.script, title: "step " + r.no + " " + r.script, status: r.status, text: r.text, files: list });
        st.push(r.status);
        count[r.status]++;
    }
    if (STEP_RESULTS.length < TOTAL_STEPS) { warnings.push("the scenario stopped: " + (TOTAL_STEPS - STEP_RESULTS.length) + " of " + TOTAL_STEPS + " step(s) were not run"); }
    addAll(warnings, TOOL_WARNINGS);
    files.push({ path: LOG_FILE, kind: "log" });
    if (fso.FileExists(OUT_DIR + "\\report.html")) { files.push({ path: OUT_DIR + "\\report.html", kind: "report" }); }
    text = count.OK + " OK, " + count.FINDINGS + " with findings, " + count.ERROR + " errors, " + count.EVIDENCE + " evidence only in " + STEP_RESULTS.length + " step(s)" + (TOOL_ONLY.length > 0 ? " (selected: " + TOOL_ONLY.join(", ") + "; " + TOOL_STEP_NAMES.length + " in the scenario)" : "");
    return TM.finish(TM.runStatus(st), { summary: text, system: TOOL_SYSTEM, items: items, files: files, warnings: warnings });
}

if (ARGS.tool) { eval(readText(ENGINE_DIR + "\\lib\\tool.js")); }


// ---------- main ----------

var allOk = true;
var i;

log("Run " + RUN_ID + " started" + (ARGS.validate ? " (VALIDATE only, nothing is executed)" : "") + "; engine " + ENGINE_VERSION + "; " + (ARGS.scenario !== "" ? "scenario: " + ARGS.scenario : "scripts: " + listScripts().join(", ")));
log("Content: " + CONTENT_DIR);
log("System parameters: " + (ENV_EXISTS ? ENV_DIR + ENV_CHOICE.note : (ENV_CHOICE.warning !== "" ? "none for this system (see the warning below)" : "none (the project has no system_parameters folder)") + " - only config.js values and command-line parameters are used"));
log("Output folder: " + OUT_DIR);
if (ENV_CHOICE.warning !== "") { log("WARN: " + ENV_CHOICE.warning); }
if (ARGS.cliText.length > 0) { log("Command-line parameters: " + ARGS.cliText.join(", ")); }
if (ARGS.tool) { toolStart(); }
if (!ARGS.tool && !ARGS.validate && !INTERACTIVE) {   // command line run: the same safety check as the pop-up of the double-click mode (tool mode does it in toolStart)
    (function () {
        var guiProblem = sapGuiProblem();
        if (guiProblem !== "") { log("ERROR: " + guiProblem); WScript.Quit(2); }
    })();
}

if (ARGS.scenario !== "") {
    allOk = runScenario();
} else {
    var names = listScripts();
    TOTAL_STEPS = names.length;
    for (i = 0; i < names.length; i++) {
        if (!runScript(names[i])) { allOk = false; PROBLEM_STEPS++; }
    }
}

log("Run " + RUN_ID + " finished, exit code " + (allOk ? 0 : 1));
if (REPORT_NAME !== "") { buildReport(REPORT_NAME); }
if (ARGS.tool && !ARGS.validate) { WScript.Quit(toolFinish()); }
if (INTERACTIVE) { showResult(allOk); }
WScript.Quit(allOk ? 0 : 1);
